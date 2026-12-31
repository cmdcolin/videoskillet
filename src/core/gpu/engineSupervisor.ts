import {
  AdapterGoneError,
  GpuPausedError,
  SoftwareAdapterError,
  WebGpuUnavailableError,
} from './context'
import { isVisible, isWebKit } from './env'
import { Engine, EngineBuildError } from './pipeline'
import { RebuildPolicy } from './rebuildPolicy'
import { trace } from './trace'

import type { ControlRanges } from '../controls'
import type { AudioState } from '../signal/audiostate'
import type { FrozenKind } from './renderloop'

// Tries per rebuild, and the first wait between them. Each later wait is twice
// the one before, so the tries span about ten seconds. requestAdapter can fail
// outright while the GPU stack is coming back from a driver reset.
export const CREATE_TRIES = 5
export const CREATE_RETRY_MS = 700

// Safari 27.3 gives a page no adapter again once its GPU process has exited, and
// a reload does (https://bugs.webkit.org/show_bug.cgi?id=331190). One more try
// covers a release with the fix, and then the page asks for the reload.
const needsReload = (e: unknown): e is AdapterGoneError =>
  e instanceof AdapterGoneError && isWebKit()

// The try after which a rebuild stops asking, counting down from CREATE_TRIES.
// Chrome refuses a paused site for longer than the tries span.
const lastTry = (e: unknown) =>
  e instanceof GpuPausedError
    ? CREATE_TRIES
    : needsReload(e)
      ? CREATE_TRIES - 1
      : 1

// Well past the 17 s cold compile a Chrome visitor waited (docs/OPTIMIZATIONS.md).
export const REBUILD_DEADLINE_MS = 45_000

// The two ways the GPU half of a session ends. `lost` is a device that said so:
// a driver reset, sleep/wake, a compositor that took it back. `hung` is a device
// that said nothing and stopped completing submitted work.
//
// - On Linux the common hang is a discrete card that runtime-suspended under a
//   hidden tab. The device is stale, nothing is wedged, and a replacement works.
// - The two look identical at the moment of the fault, so a hang gets a fresh
//   device like a loss does. It becomes fatal only once `RebuildPolicy` has
//   spent its devices on ones that never completed any work: a wedged GPU
//   process.
export type GpuFault = 'lost' | 'hung'

export interface EngineFatal {
  title: string
  body: string
  // What the browser said, in its own words.
  detail?: string
  kind: 'unavailable' | 'software' | 'lost' | 'hung' | 'build'
  // Only the browser's own reload helps, so the screen offers no button.
  browserReload?: true
}

export interface Supervision {
  // Readies an engine before it goes live: the boot's, with `dead` null, and
  // each replacement, with the engine it replaces. Defaults to `carryOver`.
  adopt?: (created: Engine, dead: Engine | null) => void
  onRebuilding?: (fault: GpuFault | null) => void
  onFrozen?: (frozen: FrozenKind | null) => void
  onFatal?: (fatal: EngineFatal) => void
  report?: (kind: EngineFatal['kind'], message: string, fatal: boolean) => void
  // Slider ranges for the default `create`, which clamps writes to them.
  ranges?: ControlRanges
  // Returns true to refuse a new device for a rebuild (`fault`) or the boot
  // (null). `spend` buys it anyway.
  declines?: (fault: GpuFault | null, spend: () => void) => boolean
  create?: (canvas: HTMLCanvasElement, audio?: AudioState) => Promise<Engine>
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e))

// Hiding the page starts the count again.
const visibleDeadline = (ms: number, fire: () => void) => {
  const stop = new AbortController()
  let id: ReturnType<typeof setTimeout> | undefined
  const restart = () => {
    clearTimeout(id)
    id = isVisible()
      ? setTimeout(() => {
          stop.abort()
          fire()
        }, ms)
      : undefined
  }
  stop.signal.addEventListener('abort', () => clearTimeout(id))
  document.addEventListener('visibilitychange', restart, {
    signal: stop.signal,
  })
  restart()
  return () => stop.abort()
}

const softwareFatal = (e: SoftwareAdapterError): EngineFatal => ({
  title: 'WebGPU is running on the CPU',
  body: e.message,
  kind: 'software',
})

const reloadFatal = (e: AdapterGoneError): EngineFatal => ({
  title: 'The browser stopped its GPU process',
  body: 'This page cannot use the GPU again until it is reloaded.',
  detail: e.message,
  kind: 'lost',
})

const pausedFatal = (e: GpuPausedError): EngineFatal => ({
  title: 'The browser has paused the GPU for this site',
  body: 'Its GPU process stopped twice within two minutes, so it has turned WebGPU off here. Reload the page from the browser’s own toolbar or menu to turn it back on.',
  detail: e.message,
  kind: 'lost',
  browserReload: true,
})

// Hands a replacement engine the state its dead predecessor held on the engine
// itself. Sources, relays and pull openers belong to the host and stay its job.
export function carryOver(created: Engine, dead: Engine | null): void {
  if (dead !== null) {
    created.applyControls(dead.getControls())
    created.setDbgView(dead.getDbgView())
    created.setCaption(dead.getCaption())
    created.setTvDisplay(dead.getTvDisplay())
    created.setSourceBEnabled(dead.sourceBOn)
    created.setSoundOut(dead.soundOutOn)
  }
}

// Boots an engine on `canvas` and replaces it in place each time its device is
// lost or hangs. It never destroys a device (docs/adr/0004): `pagehide` lets go
// of it, and the returned teardown hands it on alive to the next engine, which
// is what a remount or a hot update wants. Returns that teardown.
export function superviseEngine(
  canvas: HTMLCanvasElement,
  s: Supervision,
): () => void {
  const create =
    s.create ??
    ((c: HTMLCanvasElement, audio?: AudioState) =>
      Engine.create(c, { audio, ranges: s.ranges, refuseSoftware: true }))
  const adopt = s.adopt ?? carryOver
  const onRebuilding = s.onRebuilding ?? (() => {})
  const onFrozen = s.onFrozen ?? (() => {})
  const onFatal =
    s.onFatal ??
    ((f: EngineFatal) =>
      console.error(
        [`${f.title}: ${f.body}`, f.detail].filter(Boolean).join(' '),
      ))
  const report = s.report ?? (() => {})
  let live: Engine | null = null
  // Latched by pagehide too, which can land while a create is in flight.
  let disposed = false
  // Set by the teardown, which hands the device on to the successor. An engine
  // created after the teardown hands its device on the same way.
  let handOn = false
  // Separate counts, so a run of losses is not forgiven by a hang that proved
  // a device had worked, and a run of hangs does not inherit a count of losses.
  const losses = new RebuildPolicy()
  const hangs = new RebuildPolicy()
  let busy = false
  // Set once the fatal screen is up. A hung engine left behind it usually loses
  // its device later, and a rebuild there would spend a device on a session the
  // user has been told is over, adopting an audio graph already closed.
  let gaveUp = false
  let retryId: ReturnType<typeof setTimeout> | undefined
  let deadline: (() => void) | null = null
  const endDeadline = () => {
    deadline?.()
    deadline = null
  }
  const waiting = new AbortController()

  // While a rebuild is pending, `live` is the dead engine, already destroyed
  // with its audio graph kept for the replacement. Nothing owns that graph until
  // a replacement goes live, so ending the session closes it here, or a live
  // microphone outlasts the page that opened it.
  const fatal = (f: EngineFatal) => {
    report(
      f.kind,
      [`${f.title}: ${f.body}`, f.detail].filter(Boolean).join(' '),
      true,
    )
    onFatal(f)
  }

  const closePendingAudio = () => {
    if (busy) live?.audioState.close()
  }

  const onPageHide = () => {
    disposed = true
    clearTimeout(retryId)
    waiting.abort()
    endDeadline()
    live?.destroy()
    closePendingAudio()
  }
  window.addEventListener('pagehide', onPageHide)

  const goLive = (created: Engine, dead: Engine | null) => {
    live = created
    // Bound to this engine, so a late `lost` from it cannot tear down the
    // successor that replaced it.
    created.onDeviceLost = m => rebuild(created, 'lost', m)
    created.onHang = () =>
      rebuild(created, 'hung', created.stopFault?.message ?? '')
    created.onFrozen = onFrozen
    adopt(created, dead)
    if (created.feedFault !== null) report('build', created.feedFault, false)
    // A stall latched against the old loop never clears itself: the new loop
    // only reports edges.
    onFrozen(null)
    // A device lost while the engine was still being built stopped its loop
    // before anything here was listening.
    if (created.stopFault !== null)
      rebuild(created, created.stopFault.kind, created.stopFault.message)
  }

  const rebuild = (dead: Engine, fault: GpuFault, message: string): void => {
    trace.add(
      fault === 'hung' ? 'deviceHung' : 'deviceLost',
      message.slice(0, 120),
    )
    trace.flush(true)
    if (disposed || gaveUp || busy || live !== dead) return
    report(fault, message === '' ? 'no reason given' : message, false)
    const policy = fault === 'hung' ? hangs : losses
    // A device that completed work before it hung was worth replacing, and the
    // gap between two such hangs is time spent in another tab. Only a device
    // that never completed anything counts toward giving up.
    if (fault === 'hung' && dead.gpuConfirmed) policy.reset()
    if (policy.record(performance.now()) === 'give-up') {
      // Nothing will adopt the graph after the fatal screen.
      gaveUp = true
      dead.audioState.close()
      fatal(
        fault === 'hung'
          ? {
              title: 'The GPU stopped responding',
              body: `Submitted work stopped completing, and ${policy.limit} fresh devices never completed any, so the fault is behind them rather than in this session.`,
              kind: 'hung',
            }
          : {
              title: 'WebGPU device lost',
              body: `The GPU device was replaced ${policy.limit} times and kept going away, so the session stopped trying.`,
              ...(message !== '' && { detail: message }),
              kind: 'lost',
            },
      )
      return
    }
    busy = true
    onRebuilding(fault)
    console.warn(
      fault === 'hung'
        ? `GPU work stopped completing (${message}); replacing the device (${policy.attempt}/${policy.limit})`
        : `WebGPU device lost (${message || 'no reason given'}); rebuilding on a fresh device (${policy.attempt}/${policy.limit})`,
    )
    // The replacement adopts the audio graph: a <video> binds to one
    // AudioContext for life.
    dead.destroy({ keepAudio: true })
    // `busy` stays set while declined, so nothing tries again behind the screen.
    if (s.declines?.(fault, () => replace(dead, fault, CREATE_TRIES))) {
      onRebuilding(null)
      return
    }
    replace(dead, fault, CREATE_TRIES)
  }

  // A browser short of GPU memory can refuse every device while the tab is in
  // the background and grant one once the tab is back on screen.
  const replaceWhenVisible = (dead: Engine, fault: GpuFault) => {
    const onVisibility = () => {
      if (isVisible()) {
        document.removeEventListener('visibilitychange', onVisibility)
        replace(dead, fault, CREATE_TRIES)
      }
    }
    document.addEventListener('visibilitychange', onVisibility, {
      signal: waiting.signal,
    })
  }

  const replace = (dead: Engine, fault: GpuFault, tries: number): void => {
    deadline ??= visibleDeadline(REBUILD_DEADLINE_MS, () =>
      report(
        fault,
        `The GPU rebuild did not finish in ${REBUILD_DEADLINE_MS / 1000} seconds.`,
        true,
      ),
    )
    create(canvas, dead.audioState).then(
      created => {
        endDeadline()
        busy = false
        onRebuilding(null)
        if (disposed) {
          created.destroy({ keepDevice: handOn })
          return
        }
        goLive(created, dead)
        trace.add(
          'rebuilt',
          `attempt ${fault === 'hung' ? hangs.attempt : losses.attempt}`,
        )
        trace.flush(true)
        console.warn('engine rebuilt on a fresh device')
      },
      (e: unknown) => {
        if (disposed) return
        trace.add('rebuildFailed', reason(e).slice(0, 120))
        trace.flush(true)
        if (tries > lastTry(e)) {
          const wait = CREATE_RETRY_MS * 2 ** (CREATE_TRIES - tries)
          console.warn(`rebuild failed (${reason(e)}); retrying in ${wait}ms`)
          retryId = setTimeout(() => replace(dead, fault, tries - 1), wait)
        } else if (!isVisible()) {
          console.warn(
            `rebuild failed (${reason(e)}); retrying when the tab is visible`,
          )
          trace.add('rebuildDeferred', reason(e).slice(0, 120))
          trace.flush(true)
          endDeadline()
          replaceWhenVisible(dead, fault)
        } else {
          endDeadline()
          busy = false
          gaveUp = true
          onRebuilding(null)
          dead.audioState.close()
          fatal(
            e instanceof SoftwareAdapterError
              ? softwareFatal(e)
              : e instanceof GpuPausedError
                ? pausedFatal(e)
                : needsReload(e)
                  ? reloadFatal(e)
                  : {
                      title:
                        fault === 'hung'
                          ? 'The GPU stopped responding'
                          : 'WebGPU device lost',
                      body: `${fault === 'hung' ? 'Submitted work stopped completing' : 'The GPU device went away'} and could not be replaced.`,
                      detail: reason(e),
                      kind: fault,
                    },
          )
        }
      },
    )
  }

  const boot = () => {
    create(canvas).then(
      created => {
        if (disposed) created.destroy({ keepDevice: handOn })
        else goLive(created, null)
      },
      (e: unknown) => {
        const f: EngineFatal =
          e instanceof EngineBuildError
            ? {
                title: 'The signal path failed to build',
                body: e.message,
                kind: 'build',
              }
            : e instanceof SoftwareAdapterError
              ? softwareFatal(e)
              : e instanceof GpuPausedError
                ? pausedFatal(e)
                : e instanceof AdapterGoneError
                  ? reloadFatal(e)
                  : {
                      title: 'WebGPU unavailable',
                      body: reason(e),
                      kind: 'unavailable',
                    }
        if (e instanceof WebGpuUnavailableError) onFatal(f)
        else fatal(f)
      },
    )
  }

  if (!s.declines?.(null, boot)) boot()

  return () => {
    disposed = true
    handOn = true
    clearTimeout(retryId)
    waiting.abort()
    endDeadline()
    window.removeEventListener('pagehide', onPageHide)
    live?.destroy({ keepDevice: true })
    closePendingAudio()
    live = null
  }
}
