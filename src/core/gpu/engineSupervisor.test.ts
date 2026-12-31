import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { worthMailing } from '../../../functions/digest.js'
import {
  AdapterGoneError,
  GpuPausedError,
  SoftwareAdapterError,
  WebGpuUnavailableError,
} from './context'
import {
  CREATE_RETRY_MS,
  CREATE_TRIES,
  REBUILD_DEADLINE_MS,
  superviseEngine,
} from './engineSupervisor'
import { EngineBuildError } from './pipeline'
import { MAX_REBUILDS } from './rebuildPolicy'

import type { Supervision } from './engineSupervisor'
import type { Engine } from './pipeline'

vi.mock('./pipeline', () => ({
  Engine: { create: vi.fn() },
  EngineBuildError: class extends Error {},
}))
vi.mock('firebase-admin/firestore', () => ({ Timestamp: {} }))
vi.mock('./trace', () => ({
  trace: { add: () => {}, flush: () => {} },
}))

interface Fake {
  onDeviceLost: (m: string) => void
  onHang: () => void
  onFrozen: (f: unknown) => void
  gpuConfirmed: boolean
  stopFault: { kind: 'lost' | 'hung'; message: string } | null
  feedFault: string | null
  audioState: { close: ReturnType<typeof vi.fn> }
  destroy: ReturnType<typeof vi.fn>
}

const fake = (gpuConfirmed = true): Fake => ({
  onDeviceLost: () => {},
  onHang: () => {},
  onFrozen: () => {},
  gpuConfirmed,
  stopFault: null,
  feedFault: null,
  audioState: { close: vi.fn() },
  destroy: vi.fn(),
})

// Every wait between tries, each twice the one before.
const ALL_TRIES_MS = CREATE_RETRY_MS * (2 ** (CREATE_TRIES - 1) - 1)

const flush = () => new Promise(r => setTimeout(r, 0))

function harness(made: (Fake | Error | Promise<Fake>)[]) {
  const live: Fake[] = []
  const s = {
    adopt: vi.fn((created: Engine) => live.push(created as unknown as Fake)),
    onRebuilding: vi.fn(),
    onFrozen: vi.fn(),
    onFatal: vi.fn(),
    report: vi.fn<NonNullable<Supervision['report']>>(),
    create: vi.fn(() => {
      const next = made.shift() ?? fake()
      return next instanceof Error
        ? Promise.reject(next)
        : Promise.resolve(next as unknown as Engine)
    }),
  } satisfies Supervision
  const stop = superviseEngine({} as HTMLCanvasElement, s)
  return { s, live, stop }
}

const page = () =>
  Object.assign(new EventTarget(), {
    visibilityState: 'visible',
  })

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', page())
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe('superviseEngine', () => {
  it('replaces an engine whose device was lost before it was adopted', async () => {
    const { s, live } = harness([
      { ...fake(), stopFault: { kind: 'lost', message: 'reset' } },
    ])
    await flush()
    expect(live[0]!.destroy).toHaveBeenCalledWith({ keepAudio: true })
    await flush()
    expect(s.adopt).toHaveBeenLastCalledWith(live[1], live[0])
    expect(s.create).toHaveBeenCalledTimes(2)
  })

  it('replaces a lost engine and clears a stale freeze', async () => {
    const { s, live } = harness([])
    await flush()
    live[0]!.onDeviceLost('reset')
    expect(live[0]!.destroy).toHaveBeenCalledWith({ keepAudio: true })
    expect(s.onRebuilding).toHaveBeenLastCalledWith('lost')
    await flush()
    expect(s.adopt).toHaveBeenLastCalledWith(live[1], live[0])
    expect(s.onRebuilding).toHaveBeenLastCalledWith(null)
    expect(s.onFrozen).toHaveBeenLastCalledWith(null)
    expect(live[0]!.audioState.close).not.toHaveBeenCalled()
  })

  it('ignores a late fault from an engine already replaced', async () => {
    const { s, live } = harness([])
    await flush()
    live[0]!.onDeviceLost('reset')
    await flush()
    live[0]!.onHang()
    expect(s.onRebuilding).toHaveBeenCalledTimes(2)
  })

  it('keeps forgiving hangs on devices that had worked', async () => {
    const { s, live } = harness([])
    await flush()
    for (let i = 0; i <= MAX_REBUILDS + 1; i++) {
      live.at(-1)!.onHang()
      await flush()
    }
    expect(s.onFatal).not.toHaveBeenCalled()
  })

  it('gives up on hangs from devices that never completed work', async () => {
    const made = Array.from({ length: MAX_REBUILDS + 2 }, () => fake(false))
    const { s, live } = harness(made)
    await flush()
    for (let i = 0; i <= MAX_REBUILDS; i++) {
      live.at(-1)!.onHang()
      await flush()
    }
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'hung' }),
    )
    expect(live.at(-1)!.audioState.close).toHaveBeenCalled()
  })

  it('starts no rebuild behind the fatal screen', async () => {
    const made = Array.from({ length: MAX_REBUILDS + 2 }, () => fake(false))
    const { s, live } = harness(made)
    await flush()
    for (let i = 0; i <= MAX_REBUILDS; i++) {
      live.at(-1)!.onHang()
      await flush()
    }
    const builds = s.create.mock.calls.length
    live.at(-1)!.onDeviceLost('gone')
    await flush()
    expect(s.create).toHaveBeenCalledTimes(builds)
    expect(live.at(-1)!.destroy).not.toHaveBeenCalled()
  })

  it('retries a failed create before giving up', async () => {
    vi.useFakeTimers()
    const fails = Array.from(
      { length: CREATE_TRIES },
      () => new Error('no adapter'),
    )
    const { s, live } = harness([fake(), ...fails])
    await vi.advanceTimersByTimeAsync(0)
    live[0]!.onDeviceLost('')
    await vi.advanceTimersByTimeAsync(ALL_TRIES_MS)
    expect(s.create).toHaveBeenCalledTimes(1 + CREATE_TRIES)
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'lost' }),
    )
    expect(s.report).toHaveBeenLastCalledWith(
      'lost',
      'WebGPU device lost: The GPU device went away and could not be replaced. no adapter',
      true,
    )
    expect(live[0]!.audioState.close).toHaveBeenCalled()
  })

  it('keeps asking for ten seconds, waiting longer each time', async () => {
    vi.useFakeTimers()
    const fails = Array.from(
      { length: CREATE_TRIES - 1 },
      () => new Error('no adapter'),
    )
    const { s, live } = harness([fake(), ...fails])
    await vi.advanceTimersByTimeAsync(0)
    live[0]!.onHang()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(live).toHaveLength(1)
    expect(s.onFatal).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(ALL_TRIES_MS - 10_000)
    expect(live).toHaveLength(2)
    expect(s.onFatal).not.toHaveBeenCalled()
  })

  const loseTheAdapter = async (vendor: string) => {
    vi.useFakeTimers()
    vi.stubGlobal('navigator', { vendor })
    const gone = Array.from(
      { length: CREATE_TRIES },
      () => new AdapterGoneError('null adapter'),
    )
    const h = harness([fake(), ...gone])
    await vi.advanceTimersByTimeAsync(0)
    h.live[0]!.onHang()
    await vi.advanceTimersByTimeAsync(CREATE_RETRY_MS)
    return h
  }

  it('asks for a reload after one retry when Safari has no adapter left', async () => {
    const { s } = await loseTheAdapter('Apple Computer, Inc.')
    expect(s.create).toHaveBeenCalledTimes(3)
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'lost',
        body: expect.stringContaining('reloaded') as string,
      }),
    )
  })

  it('keeps asking for an adapter in other browsers', async () => {
    const { s } = await loseTheAdapter('')
    expect(s.onFatal).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(ALL_TRIES_MS)
    expect(s.create).toHaveBeenCalledTimes(1 + CREATE_TRIES)
  })

  it('stops asking at once when Chrome has paused the site', async () => {
    const { s, live } = harness([fake(), new GpuPausedError('null adapter')])
    await flush()
    live[0]!.onDeviceLost('gone')
    await flush()
    expect(s.create).toHaveBeenCalledTimes(2)
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'lost',
        browserReload: true,
      }),
    )
  })

  it('says the site is paused when a reload lands inside the pause', async () => {
    const { s } = harness([new GpuPausedError('null adapter')])
    await flush()
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'lost',
        browserReload: true,
      }),
    )
  })

  const loseWhileHidden = async () => {
    vi.useFakeTimers()
    const tab = Object.assign(page(), { visibilityState: 'hidden' })
    vi.stubGlobal('document', tab)
    const fails = Array.from(
      { length: CREATE_TRIES },
      () => new Error('Not enough memory left'),
    )
    const h = harness([fake(), ...fails])
    await vi.advanceTimersByTimeAsync(0)
    h.live[0]!.onDeviceLost('Out of memory')
    await vi.advanceTimersByTimeAsync(ALL_TRIES_MS)
    const show = async () => {
      tab.visibilityState = 'visible'
      tab.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(0)
    }
    return { ...h, show }
  }

  it('waits for a hidden tab to be shown before giving up', async () => {
    const { s, live, show } = await loseWhileHidden()
    expect(s.onFatal).not.toHaveBeenCalled()
    expect(live[0]!.audioState.close).not.toHaveBeenCalled()
    await show()
    expect(s.adopt).toHaveBeenLastCalledWith(live[1], live[0])
    expect(s.onRebuilding).toHaveBeenLastCalledWith(null)
  })

  it('stops waiting for the tab once torn down', async () => {
    const { s, live, stop, show } = await loseWhileHidden()
    stop()
    await show()
    expect(s.create).toHaveBeenCalledTimes(1 + CREATE_TRIES)
    expect(live[0]!.audioState.close).toHaveBeenCalled()
  })

  it('closes the kept audio graph when torn down mid-rebuild', async () => {
    vi.useFakeTimers()
    const { s, live, stop } = harness([fake(), new Error('no adapter')])
    await vi.advanceTimersByTimeAsync(0)
    live[0]!.onDeviceLost('')
    await vi.advanceTimersByTimeAsync(0)
    expect(live[0]!.audioState.close).not.toHaveBeenCalled()
    stop()
    expect(live[0]!.audioState.close).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(ALL_TRIES_MS)
    expect(s.create).toHaveBeenCalledTimes(2)
  })

  it('asks for no device once the page has gone between tries', async () => {
    vi.useFakeTimers()
    const { s, live } = harness([fake(), new Error('no adapter')])
    await vi.advanceTimersByTimeAsync(0)
    live[0]!.onHang()
    await vi.advanceTimersByTimeAsync(0)
    window.dispatchEvent(new Event('pagehide'))
    await vi.advanceTimersByTimeAsync(ALL_TRIES_MS)
    expect(s.create).toHaveBeenCalledTimes(2)
  })

  const later = () => {
    let resolve: (engine: Fake) => void = () => {}
    const promise = new Promise<Fake>(r => {
      resolve = r
    })
    return { promise, resolve }
  }

  const rebuildOnto = async (next: Promise<Fake>) => {
    vi.useFakeTimers()
    const tab = page()
    vi.stubGlobal('document', tab)
    const h = harness([fake(), next])
    await vi.advanceTimersByTimeAsync(0)
    h.live[0]!.onDeviceLost('reset')
    const fatalReports = () =>
      h.s.report.mock.calls.filter(([, , fatal]) => fatal)
    const setVisible = (visibilityState: 'visible' | 'hidden') => {
      tab.visibilityState = visibilityState
      tab.dispatchEvent(new Event('visibilitychange'))
    }
    return { ...h, fatalReports, setVisible }
  }

  it('reports a rebuild that never finishes on a visible tab, once', async () => {
    const { s, fatalReports } = await rebuildOnto(new Promise(() => {}))
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS - 1)
    expect(fatalReports()).toEqual([])
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS * 4)
    expect(fatalReports()).toEqual([
      [
        'lost',
        `The GPU rebuild did not finish in ${REBUILD_DEADLINE_MS / 1000} seconds.`,
        true,
      ],
    ])
    const [kind, , fatal] = fatalReports()[0]!
    expect(worthMailing({ kind, fatal })).toBe(true)
    expect(s.onFatal).not.toHaveBeenCalled()
    expect(s.onRebuilding).toHaveBeenLastCalledWith('lost')
  })

  it('sends no fatal report for a rebuild that finishes in time', async () => {
    const { promise, resolve } = later()
    const { s, live, fatalReports } = await rebuildOnto(promise)
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS / 2)
    resolve(fake())
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS * 2)
    expect(s.adopt).toHaveBeenLastCalledWith(live[1], live[0])
    expect(fatalReports()).toEqual([])
  })

  it('counts the rebuild deadline only while the tab is visible', async () => {
    const { fatalReports, setVisible } = await rebuildOnto(
      new Promise(() => {}),
    )
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS - 1000)
    setVisible('hidden')
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS * 4)
    expect(fatalReports()).toEqual([])
    setVisible('visible')
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS - 1)
    expect(fatalReports()).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(fatalReports()).toHaveLength(1)
  })

  it('adopts a replacement that arrives after the deadline', async () => {
    const { promise, resolve } = later()
    const { s, live, fatalReports } = await rebuildOnto(promise)
    await vi.advanceTimersByTimeAsync(REBUILD_DEADLINE_MS * 2)
    expect(fatalReports()).toHaveLength(1)
    resolve(fake())
    await vi.advanceTimersByTimeAsync(0)
    expect(s.adopt).toHaveBeenLastCalledWith(live[1], live[0])
    expect(s.onRebuilding).toHaveBeenLastCalledWith(null)
    expect(fatalReports()).toHaveLength(1)
  })

  it('names a pipeline the browser rejects', async () => {
    const { s } = harness([new EngineBuildError('bad shader')])
    await flush()
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'build' }),
    )
  })

  it('runs an engine that started without feed, and reports why', async () => {
    const { s, live } = harness([{ ...fake(), feedFault: 'feed: no' }])
    await flush()
    expect(live).toHaveLength(1)
    expect(s.onFatal).not.toHaveBeenCalled()
    expect(s.report).toHaveBeenCalledExactlyOnceWith('build', 'feed: no', false)
  })

  it('says which setting to change when WebGPU runs on the CPU', async () => {
    const { s } = harness([new SoftwareAdapterError('turn acceleration on')])
    await flush()
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'software',
        body: 'turn acceleration on',
      }),
    )
  })

  it('shows a browser without WebGPU its screen and sends no report', async () => {
    const { s } = harness([new WebGpuUnavailableError('no adapter')])
    await flush()
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'unavailable' }),
    )
    expect(s.report).not.toHaveBeenCalled()
  })

  it('asks for a reload when a later boot finds the GPU gone', async () => {
    const { s } = harness([new AdapterGoneError('null adapter')])
    await flush()
    expect(s.onFatal).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'lost', detail: 'null adapter' }),
    )
  })

  it('reports a boot that failed for any other reason', async () => {
    const { s } = harness([new Error('requestDevice failed')])
    await flush()
    expect(s.report).toHaveBeenCalledWith(
      'unavailable',
      'WebGPU unavailable: requestDevice failed',
      true,
    )
  })

  it('hands the device on at teardown and lets it go on pagehide', async () => {
    const a = harness([])
    await flush()
    a.stop()
    expect(a.live[0]!.destroy).toHaveBeenCalledWith({ keepDevice: true })

    const b = harness([])
    await flush()
    window.dispatchEvent(new Event('pagehide'))
    expect(b.live[0]!.destroy).toHaveBeenCalledWith()
  })

  it('hands on the device of an engine created after the teardown', async () => {
    const late = fake()
    const { stop } = harness([late])
    stop()
    await flush()
    expect(late.destroy).toHaveBeenCalledWith({ keepDevice: true })
  })

  it('hands on the device of a rebuild that lands after the teardown', async () => {
    const late = fake()
    const { live, stop } = harness([fake(), late])
    await flush()
    live[0]!.onDeviceLost('reset')
    stop()
    await flush()
    expect(late.destroy).toHaveBeenCalledWith({ keepDevice: true })
  })

  it('lets go of the device of an engine created after pagehide', async () => {
    const late = fake()
    harness([late])
    window.dispatchEvent(new Event('pagehide'))
    await flush()
    expect(late.destroy).toHaveBeenCalledWith({ keepDevice: false })
  })

  it('carries the look over to a replacement when the host adopts nothing', async () => {
    const dead = {
      ...fake(),
      getControls: () => ({ noiseIre: 4 }),
      getDbgView: () => 2,
      getCaption: () => 'hi',
      getTvDisplay: () => ({ corner: '7', line: '' }),
      sourceBOn: true,
      soundOutOn: false,
    }
    const next = {
      ...fake(),
      applyControls: vi.fn(),
      setDbgView: vi.fn(),
      setCaption: vi.fn(),
      setTvDisplay: vi.fn(),
      setSourceBEnabled: vi.fn(),
      setSoundOut: vi.fn(),
    }
    const s = {
      create: vi.fn().mockResolvedValueOnce(dead).mockResolvedValueOnce(next),
    } satisfies Supervision
    superviseEngine({} as HTMLCanvasElement, s)
    await flush()
    dead.onDeviceLost('reset')
    await flush()
    expect(next.applyControls).toHaveBeenCalledWith({ noiseIre: 4 })
    expect(next.setDbgView).toHaveBeenCalledWith(2)
    expect(next.setCaption).toHaveBeenCalledWith('hi')
    expect(next.setTvDisplay).toHaveBeenCalledWith({ corner: '7', line: '' })
    expect(next.setSourceBEnabled).toHaveBeenCalledWith(true)
    expect(next.setSoundOut).toHaveBeenCalledWith(false)
  })
})
