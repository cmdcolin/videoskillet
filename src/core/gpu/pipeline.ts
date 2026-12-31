import {
  checkControls,
  CONTROL_KEYS,
  DEFAULT_CONTROLS,
  STOCK_HOLD,
} from '../controls'
import { Listeners } from '../listeners'
import { wrap } from '../math'
import { rngFor } from '../rng'
import { AudioState } from '../signal/audiostate'
import { Capstan } from '../signal/capstan'
import { CaptionState } from '../signal/captionstate'
import { ClipContact, clipPointAt } from '../signal/clip'
import {
  ACTIVE_HEIGHT,
  ACTIVE_WIDTH,
  LINES,
  SAMPLES_PER_LINE,
  SAMPLE_RATE,
  TAP_STRIDE,
} from '../signal/constants'
import { ECHO_LEN } from '../signal/desk'
import { Fault } from '../signal/fault'
import { FILTER_STRIDE, NUM_SECTIONS } from '../signal/filters'
import { Glide } from '../signal/glide'
import { LINE_CELLS } from '../signal/lineloop'
import { LineState } from '../signal/linestate'
import {
  heard,
  LAP_FRAMES,
  pulled,
  recorded,
  RunClock,
  SlipClock,
  TAPE_TRACKS,
  trips,
} from '../signal/loosetape'
import { MASK_H, MASK_W, MaskField } from '../signal/magnet'
import { MixState } from '../signal/mixstate'
import { driveAt, driveSlots, ModState, swungTo } from '../signal/modstate'
import { valueNoise } from '../signal/noise'
import { OSD_IDLE, OsdState } from '../signal/osdstate'
import { MIX_POT_HAND_REACH, POT_OHMS, PotHand } from '../signal/pot'
import { RfState } from '../signal/rfstate'
import { glassClock } from '../signal/roomclock'
import { seriesCapHold } from '../signal/seriescap'
import { TrackingServo } from '../signal/servo'
import { Shot } from '../signal/shot'
import { StabGate } from '../signal/stab'
import { StrobeGate } from '../signal/strobe'
import { SynthState } from '../signal/synthstate'
import { BuzzRead } from './buzzread'
import { CameraRead, type CameraSink } from './cameraread'
import {
  buildCaptionRom,
  buildFullPage,
  buildPage,
  buildTvPage,
  CC_BUF_LEN,
  CC_CURSOR,
  CC_PAGE,
  CG_BUF_LEN,
  CG_CELLS,
  TV_CORNER,
  TV_DARK,
} from './captionrom'
import { ColourBurst } from './colourburst'
import { compileAll } from './compileorder'
import {
  gpuPowerFromSearch,
  initGpu,
  releaseGpu,
  underErrorScopes,
  watchLoss,
} from './context'
import { debugOn, directVideoPath, pageSearch, userAgent } from './env'
import {
  aFeedOn,
  bChainOn,
  bFeedOn,
  bOn,
  bWaveOn,
  FEEDS,
  busShuttle,
  feedDeck,
  feedShuttle,
} from './feedgates'
import { designFilterBank, FILTER_KEYS } from './filterbank'
import { AutoLock } from './framelock'
import { FrameRead } from './frameread'
import { FrameRing } from './framering'
import { FrameStore } from './framestore'
import { buildOsdRom } from './osdfont'
import {
  GEN_OFFSET,
  PARAM_BYTES,
  PRELUDE,
  TILE_WG,
  packParams,
  patchParams,
  wgslLine,
} from './prelude'
import { RenderLoop } from './renderloop'
import { Overlay } from './savedBoard'
import blitExtSrc from './shaders/blit_ext.wgsl?raw'
import buzzTapSrc from './shaders/buzz_tap.wgsl?raw'
import cableSrc from './shaders/cable.wgsl?raw'
import captionSrc from './shaders/caption.wgsl?raw'
import channelSrc from './shaders/channel.wgsl?raw'
import chromaExtractSrc from './shaders/chroma_extract.wgsl?raw'
import chyronSrc from './shaders/chyron.wgsl?raw'
import composeSrc from './shaders/compose.wgsl?raw'
import composeBSrc from './shaders/compose_b.wgsl?raw'
import crtFaceSrc from './shaders/crt_face.wgsl?raw'
import decodeSrc from './shaders/decode.wgsl?raw'
import deskSrc from './shaders/desk.wgsl?raw'
import deskSlowSrc from './shaders/desk_slow.wgsl?raw'
import dishSrc from './shaders/dish.wgsl?raw'
import encodeChromaBSrc from './shaders/encode_chroma_b.wgsl?raw'
import encodeCompositeSrc from './shaders/encode_composite.wgsl?raw'
import encodeCompositeBSrc from './shaders/encode_composite_b.wgsl?raw'
import enhancerSrc from './shaders/enhancer.wgsl?raw'
import fbCompositeSrc from './shaders/fb_composite.wgsl?raw'
import feedCableSrc from './shaders/feed_cable.wgsl?raw'
import feedDeckSrc from './shaders/feed_deck.wgsl?raw'
import grainBakeSrc from './shaders/grain_bake.wgsl?raw'
import keepLapSrc from './shaders/keep_lap.wgsl?raw'
import keepTrackSrc from './shaders/keep_track.wgsl?raw'
import lineAnalyzeSrc from './shaders/line_analyze.wgsl?raw'
import lineLoopSrc from './shaders/line_loop.wgsl?raw'
import lineLoopInSrc from './shaders/line_loop_in.wgsl?raw'
import lineLoopOutSrc from './shaders/line_loop_out.wgsl?raw'
import looseOldSrc from './shaders/loose_old.wgsl?raw'
import loosePullSrc from './shaders/loose_pull.wgsl?raw'
import misfireSrc from './shaders/misfire.wgsl?raw'
import mixBSrc from './shaders/mix_b.wgsl?raw'
import osdSrc from './shaders/osd.wgsl?raw'
import osdSyncSrc from './shaders/osd_sync.wgsl?raw'
import presentSrc from './shaders/present.wgsl?raw'
import relockSrc from './shaders/relock.wgsl?raw'
import storePrevSrc from './shaders/store_prev.wgsl?raw'
import syncSrc from './shaders/sync.wgsl?raw'
import syncMeasureSrc from './shaders/sync_measure.wgsl?raw'
import timebaseSrc from './shaders/timebase.wgsl?raw'
import tripSrc from './shaders/trip.wgsl?raw'
import underDownSrc from './shaders/under_down.wgsl?raw'
import virSrc from './shaders/vir.wgsl?raw'
import { Sources } from './sources'
import { SubjectKey } from './subjectkey'
import { trace } from './trace'
import {
  dubGenerations,
  loRadPerSample,
  MAX_GENS,
  uniformValues,
} from './uniforms'
import { VideoPump } from './videopump'

import type {
  ControlKey,
  ControlRanges,
  Controls,
  ControlWrite,
  FrameStats,
  ModLive,
  ModSlot,
} from '../controls'
import type { Rand } from '../rng'
import type { FaultPlan, FaultStep } from '../signal/fault'
import type { GlidePlan } from '../signal/glide'
import type { LineStateControls } from '../signal/linestate'
import type { DeckPause } from '../signal/mixstate'
import type { OsdStep } from '../signal/osdstate'
import type { ShotPlan } from '../signal/shot'
import type { StabPlan } from '../signal/stab'
import type { TvDisplay } from './captionrom'
import type { Gpu, RenderTarget } from './context'
import type { DestroyOptions, EngineApi } from './engineapi'
import type { FeedSource } from './feedgates'
import type { FrameSink } from './frameread'
import type { Rewind } from './framering'
import type { StoreFrame } from './framestore'
import type { ParamName } from './prelude'
import type { FrozenKind, RenderHealth } from './renderloop'
import type { PullOpener, Relay, WrapHealth } from './videopump'

const N = SAMPLES_PER_LINE * LINES
const driftPhase = (phase: number, detuneKHz: number) =>
  (phase + loRadPerSample(detuneKHz) * N) % (2 * Math.PI)
const LINE_PARAM_BYTES = LINES * 32
// How hard one pulse of slow motion unseats the tracking servo, against the 1
// a full change of transport speed gives it. At a quarter of play speed the
// pulses come 7.5 times a second. A kick of 0.35 held a servo at 0.85 hunt at
// full severity on 97% of frames. This one leaves it there on 67%, against 48%
// at play speed, so the band still grows and shrinks between steps.
const STEP_KICK = 0.08

// frameLock's last choice: pick the divisor from the loop's own cadence —
// the state machine that does the picking lives in framelock.ts.
const LOCK_AUTO = 4

// A NaN or infinite control reaches the shaders as a NaN uniform, and on
// frameLock it stops every frame from rendering, so checkControls drops it.
const warnDropped = (
  patch: Readonly<Record<string, unknown>>,
  write: ControlWrite,
) => {
  if (write.rejected.length > 0 || write.unknown.length > 0)
    console.warn('engine: dropped control writes', {
      rejected: Object.fromEntries(write.rejected.map(k => [k, patch[k]])),
      unknown: write.unknown,
    })
}

// How often React is told where a morph has got to, in milliseconds of wall
// clock. Deliberately a duration and not a frame count: `advanceGlide` runs
// after the frame lock's early return in `render`, so a count of frames is a
// count of *rendered* frames, and a 1/2 lock halved the panel's update rate
// while a 1/4 lock quartered it. Measured on a production build before this
// changed: 8.5Hz at 1/1 and 4.75Hz at 1/2, against the 10Hz the six-frame count
// was meant to buy. scripts/morphcheck.mjs is that measurement.
const GLIDE_NOTIFY_MS = 100

const FILTER_SET: ReadonlySet<ControlKey> = new Set(FILTER_KEYS)

// One compute dispatch in the signal chain. `when` gates the dispatch on the
// current controls; omitted means always. Bind groups are fixed except
// compose's, which is rebuilt when the source raster resizes.
interface Pass {
  label: string
  pl: GPUComputePipeline
  bg: GPUBindGroup
  x: number
  y: number
  when?: () => boolean
}

const NOOP = () => {}

// One frame of composite as the tapes keep it, a byte a sample.
const TAPE_FRAME_BYTES = Math.ceil(N / 4) * 4

const bindTo = (
  d: GPUDevice,
  pl: GPUComputePipeline,
  resources: GPUBindingResource[],
): GPUBindGroup =>
  d.createBindGroup({
    label: pl.label,
    layout: pl.getBindGroupLayout(0),
    entries: resources.map((resource, binding) => ({ binding, resource })),
  })

const live = (p: Pass) => p.when === undefined || p.when()

// Look a pass up in an array by its label. The graph test parses the pass
// arrays as literals, so a pass that needs its bind group swapped at render
// time still has to be constructed inline and found again afterwards.
const byLabel = (passes: Pass[], label: string): Pass => {
  const p = passes.find(q => q.label === label)
  if (p === undefined) throw new Error(`missing pass ${label}`)
  return p
}

const texDesc = (
  usage: number,
  viewFormats: GPUTextureFormat[] = [],
): GPUTextureDescriptor => ({
  size: [ACTIVE_WIDTH, ACTIVE_HEIGHT],
  format: 'rgba8unorm',
  usage,
  viewFormats,
})

// The view a pass samples a light-carrying texture through: the sampler
// decodes the sRGB byte to linear light on the way in. Narrowed to
// TEXTURE_BINDING, which is what lets wgpu accept an sRGB view over a storage
// texture.
const lightView = (tex: GPUTexture): GPUTextureView =>
  tex.createView({
    format: 'rgba8unorm-srgb',
    usage: GPUTextureUsage.TEXTURE_BINDING,
  })

interface EngineOptions {
  // An audio graph to adopt rather than build. A media element binds to one
  // AudioContext for life, so an engine rebuilt under playing clips has to
  // inherit the graph they are already bound to — a fresh AudioContext could
  // never re-adopt them, and createMediaElementSource would throw on the first
  // routeMedia. See the device-loss rebuild in useEngine.
  audio?: AudioState
  // Turn away a CPU adapter (`isSoftwareAdapter`). The live app sets it; an
  // offline render has no frame deadline to miss.
  refuseSoftware?: boolean
  // Each control's slider range, which writes are clamped to. The ranges live
  // in ui/controls.ts, which core does not import. Without them a write is
  // checked for finiteness only.
  ranges?: ControlRanges
}

const COMPUTE_SHADERS = [
  ['compose', composeSrc],
  ['compose_b', composeBSrc],
  ['encode_chroma_b', encodeChromaBSrc],
  ['encode_composite', encodeCompositeSrc],
  ['encode_composite_b', encodeCompositeBSrc],
  ['feed_deck', feedDeckSrc],
  ['feed_cable', feedCableSrc],
  ['mix_b', mixBSrc],
  ['fb_composite', fbCompositeSrc],
  ['store_prev', storePrevSrc],
  ['chroma_extract', chromaExtractSrc],
  ['under_down', underDownSrc],
  ['channel', channelSrc],
  ['timebase', timebaseSrc],
  ['cable', cableSrc],
  ['keep_track', keepTrackSrc],
  ['loose_pull', loosePullSrc],
  ['loose_old', looseOldSrc],
  ['keep_lap', keepLapSrc],
  ['relock', relockSrc],
  ['misfire', misfireSrc],
  ['line_loop_in', lineLoopInSrc],
  ['line_loop', lineLoopSrc],
  ['line_loop_out', lineLoopOutSrc],
  ['desk_slow', deskSlowSrc],
  ['desk', deskSrc],
  ['trip', tripSrc],
  ['dish', dishSrc],
  ['enhancer', enhancerSrc],
  ['sync_measure', syncMeasureSrc],
  ['buzz_tap', buzzTapSrc],
  ['sync', syncSrc],
  ['line_analyze', lineAnalyzeSrc],
  ['vir', virSrc],
  ['decode', decodeSrc],
  ['caption', captionSrc],
  ['chyron', chyronSrc],
  ['osd_sync', osdSyncSrc],
  ['osd', osdSrc],
  ['crt_face', crtFaceSrc],
  ['grain_bake', grainBakeSrc],
] as const

type ComputeLabel = (typeof COMPUTE_SHADERS)[number][0]

const shaderModule = (d: GPUDevice, label: string, src: string) => {
  const m = d.createShaderModule({ label, code: PRELUDE + src })
  void m
    .getCompilationInfo()
    .then(info => {
      for (const msg of info.messages) {
        if (msg.type === 'error')
          console.error(`${wgslLine(label, msg)} ${msg.message}`)
      }
    })
    .catch(NOOP)
  return m
}

const compileCompute = async (d: GPUDevice, label: string, src: string) => {
  const desc: GPUComputePipelineDescriptor = {
    label,
    layout: 'auto',
    compute: { module: shaderModule(d, label, src), entryPoint: 'main' },
  }
  try {
    return { built: await d.createComputePipelineAsync(desc), dropped: false }
  } catch {
    // wgpu, under Firefox's WebGPU, rejects the async call on a lost device.
    // The synchronous call raises nothing there, and the device-lost handler
    // rebuilds the engine.
    const { built, error, dropped } = await underErrorScopes(d, () =>
      d.createComputePipeline(desc),
    )
    if (error !== null) {
      const info = await desc.compute.module.getCompilationInfo()
      const first = info.messages.find(m => m.type === 'error')
      throw new EngineBuildError(
        first === undefined
          ? `${label}: ${error.message}`
          : `${wgslLine(label, first)} ${first.message}`,
      )
    }
    return { built, dropped: dropped !== null }
  }
}

// Some Adreno drivers refused the two halves of the feed as one shader, with
// VK_ERROR_UNKNOWN. They draw nothing until a fault is put on one source alone,
// so a failure in either is kept in the map and the engine runs without the
// feeds. Any other failure rejects.
const isFeed = (label: ComputeLabel) =>
  label === 'feed_deck' || label === 'feed_cable'

const compileComputePipelines = (d: GPUDevice) =>
  compileAll<ComputeLabel, GPUComputePipeline | EngineBuildError>(
    d.lost,
    COMPUTE_SHADERS,
    (label, src) =>
      compileCompute(d, label, src).catch((e: unknown) => {
        if (isFeed(label) && e instanceof EngineBuildError)
          return { built: e, dropped: false }
        throw e
      }),
  )

type ComputePipelines = Awaited<ReturnType<typeof compileComputePipelines>>

const unbuilt = (label: string) => {
  throw new EngineBuildError(`no ${label} pipeline was compiled`)
}

// How long a control write waits for an animation frame before a timer tells
// the panel instead.
const NOTIFY_BACKUP_MS = 100

// A shader or pipeline this browser's WebGPU rejects. The device works, so the
// error screen reports an app bug.
export class EngineBuildError extends Error {}

export class Engine implements EngineApi {
  readonly controls: Controls = { ...DEFAULT_CONTROLS }
  // React reads this immutable snapshot via useSyncExternalStore; it's refreshed
  // from `controls` on every write so the UI and the render loop never drift.
  private snapshot: Controls = { ...DEFAULT_CONTROLS }
  private readonly controlListeners = new Listeners()
  // Kept apart from the above — see subscribeGlide for why the two cadences
  // cannot share a notify.
  private readonly glideListeners = new Listeners()
  // The board at rest, for readers that want the look rather than the flight.
  // See `subscribeSettledControls`.
  private readonly settledListeners = new Listeners()
  private readonly statsListeners = new Listeners()
  // Its own snapshot, deliberately not `this.snapshot`. A useSyncExternalStore
  // getter has to return the same object until it notifies, and the live one is
  // replaced on every frame of a morph.
  private settledSnapshot: Controls = { ...this.controls }
  // The last window the loop reported. Held as one object that is replaced
  // rather than mutated, because it is a useSyncExternalStore snapshot: React
  // compares by identity, so a mutated object would look like no change.
  private statsSnapshot: FrameStats = { fps: 0, lock: 1 }
  // The pending trailing notify (a rAF handle; 0 is none), and whether anything
  // was written after this frame's leading one. See emitControls.
  private notifyFrame = 0
  private notifyMissed = false
  // The same window on a timer, for when animation frames stop while the
  // fallback pump keeps rendering: a write then still reaches the panel.
  private notifyBackup: ReturnType<typeof setTimeout> | undefined
  // Two different failures, deliberately kept apart because they call for
  // opposite advice: the device told us it was lost (driver reset, sleep/wake —
  // a reload usually recovers), versus submitted work that never completes
  // (the GPU process is wedged, and it outlives this page).
  onDeviceLost: (message: string) => void = () => {}
  onHang: () => void = () => {}
  // The fault that stopped this engine's loop, kept for an owner that takes
  // the engine on after the callbacks above have fired.
  stopFault: { kind: 'lost' | 'hung'; message: string } | null = null
  // A third, milder failure: the app and the GPU are both fine, the browser has
  // simply stopped painting this tab, so rendered frames go nowhere. Recoverable
  // on its own — hence a banner rather than the fatal screen.
  onFrozen: (frozen: FrozenKind | null) => void = () => {}
  // Non-fatal GPU faults (uncaptured validation/oom, e.g. an over-large source
  // texture): surfaced to the panel banner instead of only the console, so a
  // wedged render loop shows a reason rather than looking frozen.
  onGpuError: (message: string) => void = () => {}
  // Why a half of the feed did not build, or null when both did. Without them
  // the faults on A or B alone do nothing.
  readonly feedFault: string | null
  // The device-level listener that feeds `onGpuError`, held so teardown can take
  // it back off a device this engine may not be the last to use.
  private onUncaptured = (e: Event) => {
    if (e instanceof GPUUncapturedErrorEvent) this.onGpuError(e.error.message)
  }

  // Whether the sound detector is allowed to reach the speakers at all. Off
  // until someone asks for it: `buzzLevel` is a control, so a preset or a
  // `?set=` in a link can raise it, and a page that starts making noise on its
  // own is a page people close. See `buzzDrive`.
  private soundOut = false

  // Whether source A is read right to left (`srcMirror` in the prelude).
  private mirrorA = false
  private turned = false
  private zoomA = 1
  private sliceW = 1

  // Initialized from ?dbg=; also switchable live via setDbgView (panel, Advanced).
  private dbgView = Number(new URLSearchParams(pageSearch()).get('dbg') ?? 0)
  // ?debug: dev-only per-frame logging and the first-frame readback.
  private readonly debug = debugOn()

  private gpu: Gpu
  private canvas: RenderTarget
  private frame = 0
  // The rate the clock below counts at, or null for the wall clock. The first
  // of the three things `startTake` holds still.
  //
  // Everything in the signal path that has a *rate* rather than a per-frame
  // step reads `now()`, and off the wall clock those are the five places where
  // "frame N is a function of N" stops being true: render the same take twice
  // and the strobe lands on different frames, because it landed on different
  // milliseconds. Under a take they are functions of the frame counter instead
  // (docs/EDITOR.md › _Fixed-framerate export_).
  private virtualFps: number | null = null
  // Frames of a take that slow motion held the picture on. The virtual clock
  // counts them with the frames simulated, so it keeps the file's time.
  private heldFrames = 0
  // Where the counter was when the take started, or null outside one. A take
  // counts from zero — the virtual clock and `impulseStorm(frame / 60)` are
  // both functions of the counter, so "frame N" has to mean the take's Nth —
  // and `endTake` puts it back, which is the same "left as it was found" rule
  // `pauseLoop` already follows for the loop.
  private takeFrom: number | null = null
  // The dice every per-frame modulator draws from: the tape and capstan wow,
  // the stick-slip patches, the per-line grain, the bay's random walk and
  // sample-hold. `Math.random` live, and a seeded generator for the length of a
  // take — `rng.ts`'s convention, and docs/EDITOR.md › _Seeding_'s rule.
  //
  // Handed out as the bound `rand` below rather than directly, so the state
  // objects can be built once against a source switched underneath them.
  private dice: Rand = Math.random
  private readonly rand: Rand = () => this.dice()
  private filtersDirty = true
  private lineState = new LineState(this.rand)
  private mask = new MaskField()
  // Not built here: an engine replacing a lost one inherits its predecessor's
  // graph, so ownership arrives through the constructor. See EngineOptions.
  readonly audioState: AudioState
  private mixState = new MixState(this.rand)
  private potHands = this.newPotHands()
  private captionState = new CaptionState()
  private modState = new ModState()
  private glide = new Glide(FILTER_SET)
  // When React is next due to hear where a morph has got to. A morph writes
  // every frame; telling React every frame would buy a full panel render per
  // frame (19ms with every row mounted), which is the morph paying for its own
  // stutter. A tenth of a second lets the sliders visibly travel, which is half
  // the point of watching a morph.
  //
  // A deadline that carries its own remainder rather than one measured from the
  // last notify. `now >= last + 100` against a 16.7ms frame alternates between
  // six frames and seven — 100ms, then 117ms — and that beat is what a morph
  // looks chunky *as*: the measured jitter was p95/p50 = 1.55 before this.
  private glideNotifyAt = 0
  private rfState = new RfState()
  private synthState = new SynthState()
  // The blanking gate. Unlike the stab gate beside it this is a plain control
  // pair rather than part of the modulation bay, because it damages the picture
  // — a cut gun is a thing the set does — so it takes a row on the Beam stage
  // and travels in presets and links like every other fault.
  private strobeGate = new StrobeGate()
  private gun = 1
  private frameStore = new FrameStore()
  private store: StoreFrame = {
    records: false,
    fill: 0,
    flip: false,
    loopFlip: false,
    cgBus: 0,
    cgFlip: false,
  }
  private osd = new OsdState()
  private osdStep: OsdStep = OSD_IDLE
  // The tracking control before the modulation bay, and whether a hand turned
  // it (setControl) since the display last looked. The deck's display answers
  // the knob; a routing on the band position stands for the tape stretching
  // under it, and a glide or a preset is not a hand.
  private trackKnob = DEFAULT_CONTROLS.trackPos
  private trackTurned = false
  private modSlots: ModSlot[] = []
  // Last frame's wire-on-wire drive, keyed `slot * 2 + (depth ? 0 : 1)`. A Map
  // rather than an array so the engine needs no constant for how many slots the
  // panel is offering, and cleared rather than rebuilt so a patched bay costs
  // no allocation a frame.
  private bayDrive = new Map<number, number>()
  private modLive: ModLive = { slots: [], values: [] }
  // The bay's layer over the board (savedBoard.ts › Overlay) — reused frame to
  // frame, because a patched bay runs on *every* frame, where the stab below
  // only lands on the clean ones.
  private readonly modLayer = new Overlay(this.controls, FILTER_SET, () => {
    this.filtersDirty = true
  })
  // The stab gate: the whole look poked into a clean picture for a few tens of
  // milliseconds at a time. Off until something sets a rate, so a session that
  // has never touched it pays one wall-clock read a frame.
  private stabGate = new StabGate()
  private stab: StabPlan = { hz: 0, ms: 0 }
  // The board at the far end of that gate. Stock until a look is held there,
  // which is what turns the stab into a hard flip between two looks — see
  // `setStabBoard`, and signal/stab.ts for why a flip belongs to the gate rather
  // than to the bay. Held as our own copy: React never mutates the object it
  // hands over, and this is read on every gated frame for the life of the patch.
  private stabBoard: Controls = DEFAULT_CONTROLS
  // The stab's layer, so it can be handed back at the end of the frame. A clean
  // frame lays two hundred keys and this runs at frame rate on the thread that
  // is also feeding the GPU, which is the whole reason the record is reused
  // rather than rebuilt.
  //
  // It marks nothing, and that is the one place the three layers disagree:
  // `applyStab` marks the bank on the two edges of a cycle and on no frame in
  // between, because a layer that swaps the whole board and marked every filter
  // key in it would be a FIR redesign at the frame rate.
  private readonly stabLayer = new Overlay(this.controls, FILTER_SET, NOOP)
  // The transition in flight, or nothing — a few controls driven away from where
  // they rest and back, with one frame in the middle marked as the one to swap
  // the source on (signal/fault.ts). Written to and never read from, like the
  // bay and the stab beside it, and for the same reason: it is applied and
  // undone inside one frame, so it never reaches what React renders from.
  private readonly fault = new Fault()
  // The paperclip: a hand shorting a point inside the set, several times a
  // second, for as long as the metal is down (signal/clip.ts). Same shape as
  // the fault above and the same reason for living on the engine — it is
  // applied and undone inside one frame, so React never sees it.
  private clip = new ClipContact()
  private readonly clipLayer = new Overlay(this.controls, FILTER_SET, () => {
    this.filtersDirty = true
  })
  private readonly faultLayer = new Overlay(this.controls, FILTER_SET, () => {
    this.filtersDirty = true
  })
  private shot = new Shot()
  private readonly shotLayer = new Overlay(this.controls, FILTER_SET, () => {
    this.filtersDirty = true
  })
  // bent-crystal demod LO phase error, accumulated per frame (radians)
  private scPhase = 0
  // the loop ring modulator's own oscillator, the same way (radians)
  private cfbCarrierPhase = 0
  // Each deck's capstan, and the track crossings it made this frame
  // (signal/capstan.ts). A is the program deck.
  private capstans = { a: new Capstan(), b: new Capstan() }
  private crossings = {
    a: { bars: 0, phase: 0, stepped: false },
    b: { bars: 0, phase: 0, stepped: false },
  }
  // The auto-tracking servo (signal/servo.ts), and what it settled on this
  // frame: both the line-state tear and the channel's noise band read the
  // servo's position rather than the slider's, so the two stay one band.
  private servo = new TrackingServo(this.rand)
  private track = { pos: 0.85, amt: 0, flagUs: 0 }
  private lastShuttleX = 1
  // The kick's envelope on the last frame, for the servo.
  private lastHit = 0
  // The tracking control as the last frame drew it, modulation included. What
  // it has moved since slides the program deck's crossing pattern.
  private lastTrackPos = DEFAULT_CONTROLS.trackPos
  // Tape time per deck: everything recorded on a deck's own medium crawls on
  // these instead of the frame counter, so a paused deck freezes it — the crawl
  // was on the tape, and a held frame re-reads one track. A's drives its snow
  // generator (compose) and both drive their feed's dropouts.
  private tapeFrame = { a: 0, b: 0 }
  // ignition train: sample offset of the next event, and the current period
  private impulseTrainPos = 0
  private impulseTrainStep = 0
  // slow motion: sim-time owed, in frames; a step fires when it reaches 1
  private simAcc = 0
  // When the last frame was drawn, in the render loop's milliseconds.
  private drawnAt: number | null = null
  // Which refresh of the frame lock's cycle this is; renders happen at 0.
  private lockPhase = 0
  private readonly glass = glassClock()
  // frameLock 'auto': the cadence judge (framelock.ts), plus the divisor the
  // last render actually ran under, for the stats readout. Engine-internal —
  // auto never writes the control, the same way wipeRate drives wipePos
  // without moving the slider.
  private autoLock = new AutoLock()
  private lockDivLive = 1
  private paramScratch = new ArrayBuffer(PARAM_BYTES)
  private loop: RenderLoop
  private destroyed = false

  // The pass graph's gates, bound to this engine's live controls. The
  // predicates themselves are pure and live in feedgates.ts, where the
  // containment between them (bFeedOn ⊆ bWaveOn ⊆ bChainOn) is under test; these
  // are the closures the pass `when()` callbacks, the bind-group swap and the
  // uniform packing all share, so the routing cannot drift from the gating.
  private readonly aFeedOn = (): boolean =>
    this.feedFault === null && aFeedOn(this.controls, this.sources.bEnabled)
  private readonly bWaveOn = (): boolean =>
    bWaveOn(this.controls, this.sources.bEnabled)
  private readonly bFeedOn = (): boolean =>
    this.feedFault === null && bFeedOn(this.controls, this.sources.bEnabled)

  private paramsBuf: GPUBuffer
  private genParamsBuf: GPUBuffer
  private genLineParamsBuf: GPUBuffer
  // The two feeds' uniforms: the same Params struct as paramsBuf, but with the
  // per-source feed controls packed into the standard damage fields — so
  // the feed's shaders state each mechanism once and reads whichever source's values
  // its instance was bound to.
  private feedParamsA: GPUBuffer
  private feedParamsB: GPUBuffer
  private feedScratch = new ArrayBuffer(PARAM_BYTES)
  private filterBuf: GPUBuffer
  private uvfBBuf: GPUBuffer
  private compA: GPUBuffer
  private progSnap: GPUBuffer
  private compB: GPUBuffer
  // One feed's deck half on its way to its cable half. A's feed is through with
  // it before B's starts, so the two share it.
  private feedDeckBuf: GPUBuffer
  // B materialized as a composite on its own raster (post-feed); mix_b's dirty
  // path resamples this rather than synthesizing B analytically.
  private bCompBuf: GPUBuffer
  private compPrev: GPUBuffer
  // The store as it stood before this frame's write, for the trail keyer's
  // neighbour reads. storePrev writes compPrev in place, so a lane reading its
  // neighbours straight off compPrev would see some of them already rewritten,
  // depending on dispatch order. Copied only on the frames the trail is on.
  private prevSnap: GPUBuffer
  private chromaBuf: GPUBuffer
  private underBuf: GPUBuffer
  private lineInfoBuf: GPUBuffer
  private lineParamsBuf: GPUBuffer
  private timingBuf: GPUBuffer
  private syncMeasureBuf: GPUBuffer
  private audioBuf: GPUBuffer
  private synthLineBuf: GPUBuffer
  private maskBuf: GPUBuffer
  private ccBuf: GPUBuffer
  private tvDisplay = TV_DARK
  private cgBuf: GPUBuffer
  private cgKeyBuf: GPUBuffer
  private osdRomBuf: GPUBuffer
  private osdEdgeBuf: GPUBuffer
  // The one-line colour loop: a frame of it, and the line still in the glass.
  private lineCellsBuf: GPUBuffer
  private lineGlassBuf: GPUBuffer
  // The audio mixer's capacitors, and the delay pedal's memory of the last
  // frame and this one.
  private deskSlowBuf: GPUBuffer
  private deskEchoBufs: [GPUBuffer, GPUBuffer]
  // What the pulled tape holds, which is 31 MB and so a stub until the tape is
  // patched in, and what the unwiped tape and the tripped switch last put out.
  private tapeBuf: GPUBuffer
  private looseLapBuf: GPUBuffer
  private tripLapBuf: GPUBuffer
  private buzzBuf: GPUBuffer
  private buzzRead: BuzzRead
  // A live take's readback, while one is recording.
  private frameRead: FrameRead | null = null
  private cameraRead: CameraRead | null = null
  // A second canvas that shows the presented picture through a GPU copy, such
  // as a projector window (`setCopyCanvas`).
  private copyCanvas: {
    canvas: HTMLCanvasElement
    context: GPUCanvasContext
  } | null = null
  // Phosphor state, ping-ponged: decode reads the light the screen is holding
  // out of one and writes the new state into the other, so its lateral scatter
  // sees settled neighbours rather than a buffer mid-overwrite.
  private persistBufs: [GPUBuffer, GPUBuffer]
  // Which of `decodeBgs` the next decode runs, turned over at each submitted
  // decode. Kept apart from `frame`, which a take rewinds on the way out.
  private phosphorSide: 0 | 1 = 0
  private tubeCharged = false
  private targetBuf: GPUBuffer
  // The two encoders carry a bind-group pair like decode's: the second targets
  // the compB scratch so an engaged feed pass can damage the waveform into its
  // real destination. renderFrame swaps them off the same predicates that gate
  // the feed passes, so the routing and the gating cannot disagree.
  private fbCompositePass: Pass
  private storePrevPass: Pass
  private cablePass: Pass
  private readsCopy: Set<Pass>
  private deskSlowPass: Pass
  private dishPass: Pass
  private keepTrackPass: Pass
  private loosePullPass: Pass
  private looseRun = new RunClock()
  private tripRun = new RunClock()
  private looseRan = 0
  private slipClock = new SlipClock()
  private looseSlip = this.slipClock.step(false, 0)
  private tripRan = 0
  private deskPass: Pass
  private deskBgs: [GPUBindGroup, GPUBindGroup]
  private deskPatched = false
  private encodeCompositePass: Pass
  private encodeCompositeBgs: [GPUBindGroup, GPUBindGroup]
  private encodeCompositeBPass: Pass
  private encodeCompositeBBgs: [GPUBindGroup, GPUBindGroup]
  private decodePass: Pass
  private decodeBgs: [GPUBindGroup, GPUBindGroup]

  // The two input slots: staging, capping, aspect and the noise generators all
  // live in there, so the chain below only sees two texture views.
  // Owns the <video> elements and turns them into bitmaps. Main-thread only by
  // nature, which is exactly why it is not part of Sources.
  private pump: VideoPump
  // The direct video path's two blits (A fit, B cover-crop), or null where
  // `directVideoPath` turns it down, in which case the pump stays on its bitmap
  // path and none of this exists. Guarded because a browser can have
  // importExternalTexture and still reject `texture_external` in a shader
  // module: Firefox Nightly on Linux does, with its pref on.
  private blitFitPl: GPUComputePipeline | null = null
  // Slot A's recent frames, made by the first `armRewind` or `rewind`, and
  // whether compose is reading one of them.
  private ring: FrameRing | null = null
  private boxShown = false
  // The boxes on input A that work on the picture ahead of the encoder, each
  // made the first time it is turned up, and what some of them read the picture
  // with.
  private subject: SubjectKey | null = null
  private burst: ColourBurst | null = null
  private blitCropPl: GPUComputePipeline | null = null
  private sources: Sources
  private inputTex: GPUTexture
  private outTex: GPUTexture
  // The decoded frame rendered as a glowing CRT face (bloom/halation/glow).
  // Both the display and the feedback camera sample this, not the raw signal.
  private faceTex: GPUTexture
  private grainTex: GPUTexture
  private linearSamp: GPUSampler

  // The signal chain, as data: pre-chain (source assembly, dirty mix, loop
  // entry), the channel block that repeats per dub generation, and the
  // receiver side.
  private prePasses: Pass[]
  private loopPasses: Pass[]
  private postPasses: Pass[]
  private composePass: Pass
  private composePl: GPUComputePipeline
  private presentPl: GPURenderPipeline
  private presentBg: GPUBindGroup

  static async create(
    canvas: RenderTarget,
    opts: EngineOptions = {},
  ): Promise<Engine> {
    const gpu = await initGpu(
      canvas,
      gpuPowerFromSearch(pageSearch()),
      opts.refuseSoftware,
    )
    const pipelines = await compileComputePipelines(gpu.device)
    const {
      built: engine,
      error,
      dropped,
    } = await underErrorScopes(
      gpu.device,
      () =>
        new Engine(
          gpu,
          canvas,
          opts.audio ?? new AudioState(),
          opts.ranges ?? new Map(),
          pipelines,
        ),
    )
    if (error !== null) {
      // An adopted graph goes back to the caller, which retries with it.
      engine.destroy({ keepDevice: true, keepAudio: opts.audio !== undefined })
      throw new EngineBuildError(error.message)
    }
    if (dropped !== null && engine.stopFault === null) {
      trace.add('scopesDropped', dropped.slice(0, 120))
      engine.stopFault = { kind: 'lost', message: dropped }
    }
    // A loop started before the error scopes settle runs while Chrome's GPU
    // process is still compiling, and scores that wait as a hang.
    if (engine.stopFault === null) engine.resumeLoop()
    return engine
  }

  private constructor(
    gpu: Gpu,
    canvas: RenderTarget,
    audio: AudioState,
    private readonly ranges: ControlRanges,
    pipelines: ComputePipelines,
  ) {
    this.gpu = gpu
    this.canvas = canvas
    this.audioState = audio
    const d = gpu.device
    const feedDeckPl = pipelines.get('feed_deck') ?? unbuilt('feed_deck')
    const feedCablePl = pipelines.get('feed_cable') ?? unbuilt('feed_cable')
    this.feedFault =
      [feedDeckPl, feedCablePl].find(pl => pl instanceof EngineBuildError)
        ?.message ?? null
    this.paramsBuf = d.createBuffer({
      size: PARAM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    // per-generation param/line-param blocks, copied over the live buffers
    // between dub generations inside the frame's command stream
    this.genParamsBuf = d.createBuffer({
      size: MAX_GENS * PARAM_BYTES,
      usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    })
    this.genLineParamsBuf = d.createBuffer({
      size: MAX_GENS * LINE_PARAM_BYTES,
      usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    })
    const feedParams = (): GPUBuffer =>
      d.createBuffer({
        size: PARAM_BYTES,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })
    this.feedParamsA = feedParams()
    this.feedParamsB = feedParams()
    // Every storage buffer is COPY_DST as well, whether or not the host ever
    // writes it, so `resetSignal` can clear the whole set back to what
    // `createBuffer` handed over. That is the only definition of "a known
    // signal state" that nobody has to invent — a WebGPU buffer is
    // zero-initialized, so zeroing one *is* putting a fresh engine's state
    // back. Clearing them by name instead would mean keeping a list of which
    // buffers carry state across a frame boundary, and being wrong about it
    // once (the tape ring, the two phosphor halves, the frame store, the PLL's
    // scalars, and the stale audio line nothing rewrites while the mic is off)
    // is a take that does not reproduce and no way to see why.
    const storage = (size: number, extra = 0): GPUBuffer =>
      d.createBuffer({
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | extra,
      })
    this.filterBuf = storage(NUM_SECTIONS * FILTER_STRIDE * 4)
    // B's encoder-filtered chroma, one vec2f per sample (encode_chroma_b)
    this.uvfBBuf = storage(N * 8)
    this.compA = storage(N * 4, GPUBufferUsage.COPY_SRC)
    this.compB = storage(N * 4)
    this.feedDeckBuf = storage(N * 4)
    this.bCompBuf = storage(N * 4)
    this.compPrev = storage(N * 4, GPUBufferUsage.COPY_SRC)
    this.prevSnap = storage(N * 4)
    // Program as it stood before the loop's crossfade touched it, for the
    // loop keyer's external key input. fbComposite writes compA in place, so
    // a keyer reading its 4-sample aperture straight off compA would read
    // some taps pre-crossfade and some post, depending on where the
    // workgroup boundary fell. Copied rather than recomputed, and only on
    // the frames the external key is patched in.
    this.progSnap = storage(N * 4)
    this.chromaBuf = storage(N * 4)
    this.underBuf = storage(N * 4)
    this.lineInfoBuf = storage(LINES * 16)
    this.lineParamsBuf = storage(LINE_PARAM_BYTES)
    // per-line hoff + 8 persistent scalars (v-osc, PLL, AGC, the two
    // second-order gain servos — beam limiter and camera iris, gain + velocity
    // each — and the sync separator's lock age) + a per-raster-line sag + the
    // VIR corrector's two integrators
    // Readable back through window.vf, so a harness can watch the receiver's
    // sync and restorer state settle instead of inferring it from the picture.
    this.timingBuf = storage((LINES * 2 + 17) * 4, GPUBufferUsage.COPY_SRC)
    this.syncMeasureBuf = storage(LINES * 32, GPUBufferUsage.COPY_SRC)
    // one audio sample per line, uploaded each frame
    this.audioBuf = storage(LINES * 4)
    // that audio integrated into osc A's phase, two floats per line
    this.synthLineBuf = storage(LINES * 8)
    this.maskBuf = storage(MASK_W * MASK_H * 8)
    // The caption decoder's font ROM and page RAM in one buffer, the ROM half
    // written once here (see captionrom.ts for why they share a binding).
    this.ccBuf = storage(CC_BUF_LEN * 4, GPUBufferUsage.COPY_DST)
    const rom = buildCaptionRom()
    d.queue.writeBuffer(this.ccBuf, 0, rom)
    // The switcher's character generator has a chip of its own: same ROM, its
    // own page, and its own pin to hold. Two boxes, so bending one says nothing
    // about the other.
    this.cgBuf = storage(CG_BUF_LEN * 4, GPUBufferUsage.COPY_DST)
    d.queue.writeBuffer(this.cgBuf, 0, rom.subarray(0, CC_PAGE))
    this.cgKeyBuf = storage(ACTIVE_WIDTH * ACTIVE_HEIGHT * 4)
    const osdRom = buildOsdRom()
    this.osdRomBuf = storage(osdRom.byteLength, GPUBufferUsage.COPY_DST)
    d.queue.writeBuffer(this.osdRomBuf, 0, osdRom)
    this.osdEdgeBuf = storage(LINES * 4)
    this.lineCellsBuf = storage(LINES * LINE_CELLS * 8)
    this.lineGlassBuf = storage(LINE_CELLS * 8)
    this.deskSlowBuf = storage((LINES + 5) * 8)
    this.deskEchoBufs = [storage(ECHO_LEN * 4), storage(ECHO_LEN * 4)]
    this.tapeBuf = storage(4)
    this.looseLapBuf = storage(TAPE_FRAME_BYTES * LAP_FRAMES)
    this.tripLapBuf = storage(TAPE_FRAME_BYTES * LAP_FRAMES)
    // and the traffic in the other direction: one (mean, deviation, impulse
    // load) measurement per line, read back to the sound detector
    // (buzz_tap.wgsl, signal/buzz.ts)
    this.buzzBuf = storage(LINES * TAP_STRIDE * 4, GPUBufferUsage.COPY_SRC)
    this.buzzRead = new BuzzRead(d, LINES * TAP_STRIDE * 4)
    // Phosphor persistence state: the light still on the glass, as linear-light
    // half floats — two u32 per pixel, RG then B. Not the rgba8 this used to be;
    // see the store's note in decode.wgsl for why an 8-bit encoded tail freezes
    // partway down instead of fading out.
    const persistBuf = (): GPUBuffer =>
      storage(ACTIVE_WIDTH * ACTIVE_HEIGHT * 8)
    this.persistBufs = [persistBuf(), persistBuf()]
    // The feedback camera's pickup-tube target, same packing (compose.wgsl).
    this.targetBuf = persistBuf()

    // Resizing A's texture invalidates the view compose's bind group holds, so
    // rebuild it. Only reachable after construction, via a set*Source*.
    this.sources = new Sources({
      device: d,
      onResizeA: () => {
        this.composePass.bg = this.makeComposeBg()
      },
    })
    // RENDER_ATTACHMENT on all three for the same reason the buffers are all
    // COPY_DST: it is what lets `resetSignal` clear them, through a render pass
    // whose `loadOp` is the clear. `faceTex` is the one that genuinely carries
    // state — the feedback camera photographs last frame's glass — and the
    // other two are cleared with it rather than reasoned about.
    const stateTex = (viewFormats?: GPUTextureFormat[]): GPUTexture =>
      d.createTexture(
        texDesc(
          GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.STORAGE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
          viewFormats,
        ),
      )
    this.inputTex = stateTex()
    // The screen is linear light from decode's store on, held as sRGB bytes
    // (docs/adr/0014). Each pass that samples one of these binds `lightView`,
    // so the sampler decodes the byte and the gathers pay no pow per tap.
    this.outTex = stateTex(['rgba8unorm-srgb'])
    // `COPY_SRC` on this one alone, because this is the finished tube face —
    // what `present` samples, and so the only texture here that is the picture
    // rather than a stage on the way to it. It is what `readFrame` copies out,
    // and a usage flag costs nothing to carry.
    this.faceTex = d.createTexture(
      texDesc(
        GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.STORAGE_BINDING |
          GPUTextureUsage.RENDER_ATTACHMENT |
          GPUTextureUsage.COPY_SRC,
        ['rgba8unorm-srgb'],
      ),
    )
    this.linearSamp = d.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    })

    const module = (label: string, src: string) => shaderModule(d, label, src)
    const compute = (label: ComputeLabel) => {
      const pl = pipelines.get(label)
      return pl === undefined || pl instanceof EngineBuildError
        ? unbuilt(label)
        : pl
    }
    this.composePl = compute('compose')
    const composeBPl = compute('compose_b')
    const encodeChromaBPl = compute('encode_chroma_b')
    const encodeCompositePl = compute('encode_composite')
    const encodeCompositeBPl = compute('encode_composite_b')
    const mixBPl = compute('mix_b')
    const fbCompositePl = compute('fb_composite')
    const storePrevPl = compute('store_prev')
    const chromaExtractPl = compute('chroma_extract')
    const underDownPl = compute('under_down')
    const channelPl = compute('channel')
    const timebasePl = compute('timebase')
    const cablePl = compute('cable')
    const keepTrackPl = compute('keep_track')
    const loosePullPl = compute('loose_pull')
    const looseOldPl = compute('loose_old')
    const keepLapPl = compute('keep_lap')
    const tripPl = compute('trip')
    const relockPl = compute('relock')
    const misfirePl = compute('misfire')
    const lineLoopInPl = compute('line_loop_in')
    const lineLoopPl = compute('line_loop')
    const lineLoopOutPl = compute('line_loop_out')
    const deskSlowPl = compute('desk_slow')
    const deskPl = compute('desk')
    const dishPl = compute('dish')
    const enhancerPl = compute('enhancer')
    const syncMeasurePl = compute('sync_measure')
    const buzzTapPl = compute('buzz_tap')
    const syncPl = compute('sync')
    const lineAnalyzePl = compute('line_analyze')
    const virPl = compute('vir')
    const decodePl = compute('decode')
    const captionPl = compute('caption')
    const chyronPl = compute('chyron')
    const osdSyncPl = compute('osd_sync')
    const osdPl = compute('osd')
    const crtFacePl = compute('crt_face')

    // Zero-copy video: where the device can import the decoder's own frame,
    // the pump skips createImageBitmap entirely and blit_ext samples the frame
    // straight into the slot texture. `directVideoPath` keeps Firefox off it
    // and reads the ?vidbitmap and ?vidext overrides.
    const directVideo = directVideoPath(
      typeof d.importExternalTexture === 'function',
      userAgent(),
      pageSearch(),
    )
    if (directVideo) {
      const blitModule = module('blit_ext', blitExtSrc)
      const blit = (entryPoint: string) =>
        d.createComputePipeline({
          label: entryPoint,
          layout: 'auto',
          compute: { module: blitModule, entryPoint },
        })
      this.blitFitPl = blit('blit_fit')
      this.blitCropPl = blit('blit_crop43')
    }
    this.pump = new VideoPump(directVideo)

    const presentModule = module('present', presentSrc)
    this.presentPl = d.createRenderPipeline({
      label: 'present',
      layout: 'auto',
      vertex: { module: presentModule, entryPoint: 'vs' },
      fragment: {
        module: presentModule,
        entryPoint: 'fs',
        targets: [{ format: gpu.format }],
      },
      primitive: { topology: 'triangle-list' },
    })

    const bindGroup = (
      pl: GPUComputePipeline,
      resources: GPUBindingResource[],
    ) => bindTo(d, pl, resources)
    const pass = (
      label: string,
      pl: GPUComputePipeline,
      resources: GPUBindingResource[],
      [x, y]: readonly [number, number],
      when?: () => boolean,
    ): Pass => ({
      label,
      pl,
      bg: bindGroup(pl, resources),
      x,
      y,
      when,
    })
    const passIfBuilt = (
      label: string,
      pl: GPUComputePipeline | EngineBuildError,
      ...rest: [
        resources: GPUBindingResource[],
        size: readonly [number, number],
        when: () => boolean,
      ]
    ) => (pl instanceof EngineBuildError ? null : pass(label, pl, ...rest))
    const perLine = [Math.ceil(SAMPLES_PER_LINE / 64), LINES] as const
    // the tiled-FIR passes run TILE_WG-wide workgroups (see prelude)
    const perLineT = [Math.ceil(SAMPLES_PER_LINE / TILE_WG), LINES] as const
    const perPixelT = [
      Math.ceil(ACTIVE_WIDTH / TILE_WG),
      ACTIVE_HEIGHT,
    ] as const
    // 8x8 workgroups for the 2D spatial passes (compose, crtFace)
    const perTile = [
      Math.ceil(ACTIVE_WIDTH / 8),
      Math.ceil(ACTIVE_HEIGHT / 8),
    ] as const
    const perRow = [Math.ceil(LINES / 64), 1] as const
    // The phosphor grain is fixed to the glass, so it is baked once here and
    // read as a texel from then on (grain_bake.wgsl). Outside the pass arrays
    // like the video blit: it is not part of a frame.
    this.grainTex = d.createTexture({
      size: [ACTIVE_WIDTH, ACTIVE_HEIGHT],
      format: 'r32float',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
    })
    {
      const grainBakePl = compute('grain_bake')
      const enc = d.createCommandEncoder()
      const cp = enc.beginComputePass()
      cp.setPipeline(grainBakePl)
      cp.setBindGroup(0, bindGroup(grainBakePl, [this.grainTex.createView()]))
      cp.dispatchWorkgroups(perTile[0], perTile[1])
      cp.end()
      d.queue.submit([enc.finish()])
    }
    const c = this.controls
    // When the source-B chain ahead of the mixer is dispatched, and when the
    // mixer is; see feedgates.ts, which holds both alongside the two narrower
    // gates the first has to contain.
    const bChain = () => bChainOn(c, this.sources.bEnabled)
    const bMixOn = () => bOn(c, this.sources.bEnabled)

    this.composePass = {
      label: 'compose',
      pl: this.composePl,
      bg: this.makeComposeBg(),
      x: perTile[0],
      y: perTile[1],
    }
    this.prePasses = [
      this.composePass,
      pass(
        'encodeComposite',
        encodeCompositePl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.filterBuf },
          this.inputTex.createView(),
          { buffer: this.compA },
        ],
        perLineT,
      ),
      // A's feed: when engaged, renderFrame points encodeComposite at the
      // compB scratch and this pass damages it into compA, so everything
      // downstream sees a fault on A's cable alone.
      passIfBuilt(
        'deckA',
        feedDeckPl,
        [
          { buffer: this.feedParamsA },
          { buffer: this.compB },
          { buffer: this.feedDeckBuf },
          { buffer: this.synthLineBuf },
          { buffer: this.bCompBuf },
        ],
        perLineT,
        this.aFeedOn,
      ),
      passIfBuilt(
        'feedA',
        feedCablePl,
        [
          { buffer: this.feedParamsA },
          { buffer: this.feedDeckBuf },
          { buffer: this.compA },
          { buffer: this.filterBuf },
        ],
        perLineT,
        this.aFeedOn,
      ),
      pass(
        'composeB',
        composeBPl,
        [
          { buffer: this.paramsBuf },
          this.sources.viewB(),
          { buffer: this.synthLineBuf },
        ],
        perTile,
        // a paused B deck holds its frame, so the snow generator freezes too —
        // the crawl was on the tape, and the tape has stopped
        () => bChain() && this.sources.srcNoiseB > 0 && c.bPause === 0,
      ),
      pass(
        'encodeChromaB',
        encodeChromaBPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.filterBuf },
          this.sources.viewB(),
          { buffer: this.uvfBBuf },
        ],
        perPixelT,
        bChain,
      ),
      // B as a real waveform on its own raster — the thing feedB damages and
      // the dirty sum resamples. Like encodeComposite above, renderFrame
      // retargets it at the compB scratch while B's feed is engaged.
      pass(
        'encodeCompositeB',
        encodeCompositeBPl,
        [
          { buffer: this.paramsBuf },
          this.sources.viewB(),
          { buffer: this.uvfBBuf },
          { buffer: this.bCompBuf },
        ],
        perLine,
        this.bWaveOn,
      ),
      passIfBuilt(
        'deckB',
        feedDeckPl,
        [
          { buffer: this.feedParamsB },
          { buffer: this.compB },
          { buffer: this.feedDeckBuf },
          { buffer: this.synthLineBuf },
          { buffer: this.compA },
        ],
        perLineT,
        this.bFeedOn,
      ),
      passIfBuilt(
        'feedB',
        feedCablePl,
        [
          { buffer: this.feedParamsB },
          { buffer: this.feedDeckBuf },
          { buffer: this.bCompBuf },
          { buffer: this.filterBuf },
        ],
        perLineT,
        this.bFeedOn,
      ),
      pass(
        'mixB',
        mixBPl,
        [
          { buffer: this.paramsBuf },
          this.sources.viewB(),
          { buffer: this.uvfBBuf },
          { buffer: this.compA },
          { buffer: this.bCompBuf },
          // the mixer loop's bus, for the keyer's fill input — the same buffer
          // fbComposite crossfades from a few passes later
          { buffer: this.compPrev },
          // the sound, for the A/B switch's select line
          { buffer: this.audioBuf },
        ],
        perLine,
        bMixOn,
      ),
      // The switcher's character generator, keyed onto the program bus. After
      // the mixer and before the loop, which is where a head-end box stands: what
      // it keys in goes round the feedback loop and onto the tape with the
      // picture, rather than being laid over the finished frame.
      pass(
        'chyron',
        chyronPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.cgBuf },
          // the mixer loop's bus, for the fill input
          { buffer: this.compPrev },
          { buffer: this.cgKeyBuf },
        ],
        perLine,
        () => c.cgMix > 0,
      ),
      pass(
        'fbComposite',
        fbCompositePl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compPrev },
          { buffer: this.compA },
          { buffer: this.progSnap },
        ],
        perLine,
        () => c.cfbMix !== 0,
      ),
    ].filter(p => p !== null)
    // The two encoders keep their in-array bind groups (straight to their real
    // destination) as slot 0; slot 1 targets the compB scratch for the frames
    // where the feed pass sits in between. renderFrame swaps by the same
    // predicates that gate the feeds.
    this.fbCompositePass = byLabel(this.prePasses, 'fbComposite')
    this.encodeCompositePass = byLabel(this.prePasses, 'encodeComposite')
    this.encodeCompositeBgs = [
      this.encodeCompositePass.bg,
      bindGroup(encodeCompositePl, [
        { buffer: this.paramsBuf },
        { buffer: this.filterBuf },
        this.inputTex.createView(),
        { buffer: this.compB },
      ]),
    ]
    this.encodeCompositeBPass = byLabel(this.prePasses, 'encodeCompositeB')
    this.encodeCompositeBBgs = [
      this.encodeCompositeBPass.bg,
      bindGroup(encodeCompositeBPl, [
        { buffer: this.paramsBuf },
        this.sources.viewB(),
        { buffer: this.uvfBBuf },
        { buffer: this.compB },
      ]),
    ]
    this.loopPasses = [
      pass(
        'chromaExtract',
        chromaExtractPl,
        [
          { buffer: this.filterBuf },
          { buffer: this.compA },
          { buffer: this.chromaBuf },
        ],
        perLineT,
      ),
      pass(
        'underDown',
        underDownPl,
        [
          { buffer: this.filterBuf },
          { buffer: this.chromaBuf },
          { buffer: this.lineParamsBuf },
          { buffer: this.underBuf },
        ],
        perLineT,
        () => c.colorUnderMix > 0,
      ),
      pass(
        'channel',
        channelPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.filterBuf },
          { buffer: this.compA },
          { buffer: this.chromaBuf },
          { buffer: this.underBuf },
          { buffer: this.lineParamsBuf },
          { buffer: this.compB },
          { buffer: this.audioBuf },
          // B as a second transmitter on our channel, summed with ours ahead
          // of the detector
          { buffer: this.bCompBuf },
        ],
        perLineT,
      ),
      pass(
        'timebase',
        timebasePl,
        [
          { buffer: this.lineParamsBuf },
          { buffer: this.compB },
          { buffer: this.compA },
        ],
        perLine,
      ),
    ]
    // Decode's two bind groups differ only in which phosphor buffer it reads and
    // which it writes; `renderFrame` swaps them by frame parity.
    const decodeRes = (
      read: GPUBuffer,
      write: GPUBuffer,
    ): GPUBindingResource[] => [
      { buffer: this.paramsBuf },
      { buffer: this.filterBuf },
      { buffer: this.compA },
      { buffer: this.lineInfoBuf },
      { buffer: this.timingBuf },
      this.outTex.createView(),
      { buffer: read },
      { buffer: write },
      { buffer: this.audioBuf },
      { buffer: this.ccBuf },
    ]
    const [pA, pB] = this.persistBufs
    this.decodeBgs = [
      bindGroup(decodePl, decodeRes(pA, pB)),
      bindGroup(decodePl, decodeRes(pB, pA)),
    ]
    this.decodePass = {
      label: 'decode',
      pl: decodePl,
      bg: this.decodeBgs[0],
      x: perPixelT[0],
      y: perPixelT[1],
    }
    const deskOn = () => c.deskOn !== 0
    // The pedal reads what it was sent last frame and writes this frame's, so
    // its two buffers change places every frame.
    const deskResources = (side: 0 | 1) => [
      { buffer: this.paramsBuf },
      { buffer: this.compB },
      { buffer: this.compA },
      { buffer: this.deskSlowBuf },
      { buffer: this.deskEchoBufs[side] },
      { buffer: this.deskEchoBufs[side === 0 ? 1 : 0] },
    ]
    const lineLoopOn = () => c.lineLoopGain !== 0
    // The deck's timebase corrector and dropout compensator, each reading a copy
    // in compB. The deck plays the tape, or records what the audio mixer puts
    // out, where a surge of light from the mixer can set it off.
    const deckResources = [
      { buffer: this.paramsBuf },
      { buffer: this.compB },
      { buffer: this.compA },
    ]
    const perColumn: [number, number] = [Math.ceil(ACTIVE_WIDTH / 64), 1]
    const relocking = (after: boolean) => () =>
      c.relockPull !== 0 && after === (c.deckAfterMixer !== 0)
    const misfiring = (after: boolean) => () =>
      c.misfireMode !== 0 && after === (c.deckAfterMixer !== 0)
    const perWord: [number, number] = [Math.ceil(N / 4 / 64), 1]
    const looseIn = () => c.looseOn !== 0
    this.postPasses = [
      // The deck's tape, pulled past the heads and recorded over unwiped. The
      // tape goes on recording between pulls, and so do the laps.
      pass(
        'keepTrack',
        keepTrackPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.tapeBuf },
        ],
        perWord,
        () => looseIn() && recorded(this.frame),
      ),
      pass(
        'loosePull',
        loosePullPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compB },
          { buffer: this.compA },
          { buffer: this.tapeBuf },
        ],
        perRow,
        () => looseIn() && pulled(c.loosePull),
      ),
      pass(
        'looseOld',
        looseOldPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compB },
          { buffer: this.compA },
          { buffer: this.looseLapBuf },
        ],
        perRow,
        () => looseIn() && heard(c.looseOld),
      ),
      pass(
        'looseKeep',
        keepLapPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.looseLapBuf },
        ],
        perWord,
        looseIn,
      ),
      pass('relock', relockPl, deckResources, perRow, relocking(false)),
      pass('misfire', misfirePl, deckResources, perColumn, misfiring(false)),
      // The deck's one-line colour delay patched back into itself.
      pass(
        'lineLoopIn',
        lineLoopInPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.lineCellsBuf },
        ],
        [Math.ceil(LINE_CELLS / 64), LINES],
        lineLoopOn,
      ),
      pass(
        'lineLoop',
        lineLoopPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.lineCellsBuf },
          { buffer: this.lineGlassBuf },
        ],
        [1, 1],
        lineLoopOn,
      ),
      pass(
        'lineLoopOut',
        lineLoopOutPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.lineCellsBuf },
          { buffer: this.compA },
        ],
        perLine,
        lineLoopOn,
      ),
      // The deck's on-screen display, keyed into its output after the tape and
      // timed from the sync edges the deck separates out of it.
      pass(
        'osdSync',
        osdSyncPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.osdEdgeBuf },
        ],
        [1, LINES],
        () => this.osdStep.visible && !this.osdStep.muted,
      ),
      pass(
        'osd',
        osdPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.osdRomBuf },
          { buffer: this.osdEdgeBuf },
        ],
        [1, LINES],
        () => this.osdStep.visible,
      ),
      // The audio mixer the picture is patched through. Both passes read a copy
      // in compB, which renderFrame takes just ahead of them, because a row
      // runs up to its first sample through the row before.
      pass(
        'deskSlow',
        deskSlowPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compB },
          { buffer: this.audioBuf },
          { buffer: this.deskSlowBuf },
        ],
        [1, 1],
        deskOn,
      ),
      pass('desk', deskPl, deskResources(0), perRow, deskOn),
      pass('relockLate', relockPl, deckResources, perRow, relocking(true)),
      pass('misfireLate', misfirePl, deckResources, perColumn, misfiring(true)),
      // The switch the picture throws, onto its own output a lap ago.
      pass(
        'trip',
        tripPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compB },
          { buffer: this.compA },
          { buffer: this.tripLapBuf },
        ],
        perRow,
        () => c.tripOn !== 0 && trips(c.tripReachIre),
      ),
      pass(
        'tripKeep',
        keepLapPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.tripLapBuf },
        ],
        perWord,
        () => c.tripOn !== 0,
      ),
      // The satellite link. It reads a copy in compB, which renderFrame takes
      // just ahead of it, because a row's filters settle on the line before.
      pass(
        'dish',
        dishPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compB },
          { buffer: this.compA },
        ],
        perRow,
        () => c.dishOn !== 0,
      ),
      // The enhancer is an outboard box between the deck and the set, so it
      // sits after the last dub generation and before the receiver measures
      // anything — the pulses it stamps are the pulses the TV has to lock to.
      pass(
        'enhancer',
        enhancerPl,
        [{ buffer: this.paramsBuf }, { buffer: this.compA }],
        perRow,
        () =>
          c.enhClampUs !== 0 ||
          c.enhDroopUs > 0 ||
          (c.enhPeakMHz > 0 && c.enhPeakBoost > 0) ||
          c.enhSync > 0 ||
          c.enhLoopGain > 0,
      ),
      // The cable to the set, after everything the deck and the enhancer put on
      // the line. It reads a copy in compB, which renderFrame takes just ahead
      // of it, because the termination's echo reaches back across workgroups.
      pass(
        'cable',
        cablePl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compB },
          { buffer: this.compA },
        ],
        perLine,
        () =>
          c.polarityFlip !== 0 ||
          c.termination !== 0 ||
          (c.connectorGlitch > 0 && c.connectorMode < 2.5),
      ),
      // The sound detector's tap, reading the same waveform sync is about to
      // lock to. Gated hard: it is the app's only steady-state readback, so a
      // listener who has not asked for buzz pays nothing for it.
      pass(
        'buzzTap',
        buzzTapPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.buzzBuf },
        ],
        perRow,
        () => this.listening(),
      ),
      pass(
        'syncMeasure',
        syncMeasurePl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.timingBuf },
          { buffer: this.syncMeasureBuf },
        ],
        [1, LINES],
      ),
      pass(
        'sync',
        syncPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.syncMeasureBuf },
          { buffer: this.timingBuf },
          { buffer: this.audioBuf },
        ],
        [1, 1],
      ),
      pass(
        'lineAnalyze',
        lineAnalyzePl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.timingBuf },
          { buffer: this.lineInfoBuf },
        ],
        perRow,
      ),
      // The VIR corrector, reading the reference on line 19 that lineAnalyze
      // has just measured the burst of. It runs after that measurement because
      // what it wants is the *residual* — whatever burst lock could not
      // account for — and before decode because decode is what it corrects.
      // One invocation: it produces two numbers, and they are a servo's state.
      pass(
        'vir',
        virPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.lineInfoBuf },
          { buffer: this.timingBuf },
        ],
        [1, 1],
        () => c.vir > 0,
      ),
      // The set's caption decoder, between the PLL it gates off and the pass
      // that paints what it recovered. One invocation: a page is a serial
      // machine, and a cursor is not something threads can share.
      pass(
        'caption',
        captionPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.timingBuf },
          { buffer: this.ccBuf },
        ],
        [1, 1],
        () => c.cc > 0,
      ),
      this.decodePass,
      // Photograph the decoded signal as a glowing CRT face; both the display
      // and next frame's feedback camera sample faceTex, so the loop
      // re-photographs an emissive screen rather than the raw signal buffer.
      pass(
        'crtFace',
        crtFacePl,
        [
          { buffer: this.paramsBuf },
          lightView(this.outTex),
          this.linearSamp,
          this.faceTex.createView(),
          { buffer: this.timingBuf },
          this.grainTex.createView(),
          { buffer: this.maskBuf },
        ],
        perTile,
      ),
      // Frame-store capture of what the decoder saw; framestore.ts decides
      // which frames record. Trails force an even strobe period because a
      // mixed-parity store scrambles hue beyond what burst-lock can correct.
      // With nothing reading the store it goes stale, so the first frame after
      // the fader comes up replays the old capture.
      pass(
        'storePrev',
        storePrevPl,
        [
          { buffer: this.paramsBuf },
          { buffer: this.compA },
          { buffer: this.compPrev },
          { buffer: this.prevSnap },
        ],
        perLine,
        () => this.store.records,
      ),
    ]
    this.storePrevPass = byLabel(this.postPasses, 'storePrev')
    this.cablePass = byLabel(this.postPasses, 'cable')
    this.readsCopy = new Set(
      this.postPasses.filter(p =>
        /^(relock|misfire|loosePull|looseOld|trip$)/.test(p.label),
      ),
    )
    this.deskSlowPass = byLabel(this.postPasses, 'deskSlow')
    this.dishPass = byLabel(this.postPasses, 'dish')
    this.keepTrackPass = byLabel(this.postPasses, 'keepTrack')
    this.loosePullPass = byLabel(this.postPasses, 'loosePull')
    this.deskPass = byLabel(this.postPasses, 'desk')
    this.deskBgs = [this.deskPass.bg, bindGroup(deskPl, deskResources(1))]
    this.presentBg = d.createBindGroup({
      label: 'present',
      layout: this.presentPl.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.paramsBuf } },
        { binding: 1, resource: lightView(this.faceTex) },
        { binding: 2, resource: this.linearSamp },
      ],
    })

    this.loop = new RenderLoop({
      device: this.gpu.device,
      render: time => this.render(time),
      onDrawn: ms => this.glass.done(ms / 1000),
      onStats: s => {
        this.statsSnapshot = s
        this.statsListeners.emit()
      },
      lockDiv: () => this.lockDivLive,
      onHang: () => {
        this.stopFault = {
          kind: 'hung',
          message: 'submitted work stopped completing',
        }
        this.onHang()
      },
      recover: () => this.recoverSurface(),
      onFrozen: f => this.onFrozen(f),
      frameNo: () => this.frame,
    })

    // Faults the error scopes don't catch (they only wrap construction) land
    // here — chiefly an over-large source texture on a fresh pick — so report
    // them to the UI rather than let the loop wedge silently.
    //
    // Kept as a field so `destroy` can take it off again. That is not tidiness: a
    // device now outlives the engine that made it (`keepDevice`), so a listener
    // left behind would accumulate one dead engine per hot update and report every
    // GPU error once per generation.
    this.gpu.device.addEventListener('uncapturederror', this.onUncaptured)

    // A driver reset, sleep/wake or a GPU hang: stop and surface it. Keyed off `destroyed`, because an offline render pauses the loop and a
    // loss during one still has to reach the supervisor.
    void watchLoss(
      this.gpu.device,
      () => this.destroyed,
      message => {
        this.loop.stop()
        console.error(`WebGPU device lost: ${message}`)
        this.stopFault = { kind: 'lost', message }
        this.onDeviceLost(message)
      },
    )
  }

  setControl(key: ControlKey, value: number): void {
    // A hand on a knob ends a morph. Not because the two cannot coexist —
    // the glide only writes the keys it is moving — but because they would fight
    // over that key for the rest of the flight, and the slider would crawl back
    // out from under the finger. Whoever grabbed a control has taken the wheel.
    const patch = { [key]: value }
    const { values, write } = checkControls(patch, this.ranges)
    const checked = values[key]
    if (checked !== undefined) {
      this.endGlide()
      this.trackTurned ||=
        key === 'trackPos' && checked !== this.controls.trackPos
      this.controls[key] = checked
      if (FILTER_SET.has(key)) this.filtersDirty = true
      this.emitControls()
    }
    warnDropped(patch, write)
  }

  applyControls(patch: Partial<Controls>): ControlWrite {
    // Same rule as setControl: an outright write of a look supersedes a morph
    // towards one. (startGlide does not come through here — it hands over a
    // destination, not a patch.)
    this.endGlide()
    const { values, write } = checkControls(patch, this.ranges)
    for (const k of CONTROL_KEYS) {
      const v = values[k]
      if (v !== undefined) {
        this.controls[k] = v
        if (FILTER_SET.has(k)) this.filtersDirty = true
      }
    }
    warnDropped(patch, write)
    this.emitControls()
    return write
  }

  // useSyncExternalStore wiring: a single write path keeps React and the render
  // loop in sync, replacing the hand-mirrored `values` copy in the UI.
  readonly subscribeControls: (fn: () => void) => () => void =
    this.controlListeners.subscribe

  // What every rate in the signal path measures itself against.
  //
  // Live this is the wall clock, which is right: a strobe you count along with
  // has to be that rate whatever the panel is doing, and a morph you are
  // watching should take the seconds it says. Under a virtual clock it is the
  // frame counter in milliseconds, and the same five readers become pure
  // functions of the frame — which is the whole of what `frame N is a function
  // of N` was missing.
  //
  // One method rather than a threaded argument because the readers are five
  // unrelated places in the frame, and an argument each is five chances to pass
  // the wrong one. `strobeGate`'s own comment argues *for* the wall clock, and
  // it is right — for live. Offline the output timebase is the honest one, and
  // that is exactly the inversion this switch is.
  private now(): number {
    return this.virtualFps === null
      ? performance.now()
      : ((this.frame + this.heldFrames) * 1000) / this.virtualFps
  }

  // The resting board, which is not the same thing as the board this frame was
  // rendered from. The bay and the stab write the live controls and unwind them
  // inside one frame without ever calling `emitControls`, so what comes back here
  // is the look you dialled in rather than the look on screen this instant —
  // right for a panel, and a trap for anything trying to *observe* modulation.
  // A probe polling this to watch an LFO move, or to catch the bay failing to
  // hand a control back, is reading a copy the bay never touches: it reports a
  // flat line either way. Poke any control first (that re-snapshots), or read
  // `engine.controls` directly.
  readonly getControls = (): Controls => this.snapshot

  // Refresh the snapshot React reads, without telling React. Separate from
  // `emitControls` because a morph does the two at different rates: it writes
  // the board every frame and tells React ten times a second. A verb that runs
  // mid-morph builds its destination from `getControls()` — useMix's rolls,
  // resets and card presets all do — and a snapshot refreshed only on the
  // notify gate handed one a board a tenth of a second stale.
  private takeSnapshot(): void {
    this.snapshot = { ...this.controls }
  }

  // The morph's own control notify. It never arms `notifyFrame`, and that is
  // the point: that window exists to fold a storm of hand or MIDI writes into
  // one render, and a morph already has a gate of its own. Sharing it cost the
  // first pointer event of a mid-morph grab its leading edge whenever the event
  // landed inside the armed window — about one frame in six — and React
  // restores a controlled input's DOM value from the last rendered props when
  // an input event does not re-render, so the thumb jumped back for a frame.
  private emitGlideControls(): void {
    this.takeSnapshot()
    this.controlListeners.emit()
  }

  // Leading edge now, everything else in the frame folded into one trailing
  // notify. The snapshot itself is always refreshed synchronously — the frame
  // being submitted has to see the write, and so does the next `getControls()`
  // whoever asks — so this defers only *telling React*.
  //
  // The leading edge is not an optimization, it is what makes deferring safe at
  // all: a slider is a controlled input, and React restores the DOM value from
  // the last rendered props when an input event doesn't re-render. Notify a
  // pointer-driven write late and the thumb snaps back under the finger for a
  // frame. A drag produces at most one event per frame, so it never reaches the
  // trailing path; MIDI is what does — a Twister sends far faster than 60 Hz,
  // and every message used to buy its own full panel render.
  private emitControls(): void {
    this.takeSnapshot()
    if (this.notifyFrame !== 0) {
      this.notifyMissed = true
      return
    }
    this.notifyFrame = requestAnimationFrame(() => this.flushNotify())
    this.notifyBackup = setTimeout(() => this.flushNotify(), NOTIFY_BACKUP_MS)
    this.controlListeners.emit()
    this.settledSnapshot = this.snapshot
    this.settledListeners.emit()
  }

  // The board at rest: every hand write, every landing, and a morph stopped
  // part-way, but nothing from inside a flight. App reads this rather than the
  // live controls, and the split is what keeps a morph off the panel's render
  // budget — App builds the whole sidebar (`panelChain`), walks all 253 sliders
  // for `edited`, and rebuilds the state URL, none of which the tween between
  // two looks changes the answer to. The rows read the live store through
  // ui/ControlsContext, key by key, and are what actually travel.
  //
  // Several readers already wanted this and worked around not having it by
  // substituting the glide's destination (ui/useUrlState.ts, ui/useMix.ts), and
  // `matchPreset` cannot match a tween at all.
  readonly subscribeSettledControls: (fn: () => void) => () => void =
    this.settledListeners.subscribe

  readonly getSettledControls = (): Controls => this.settledSnapshot

  private flushNotify(): void {
    if (this.notifyFrame === 0) return
    cancelAnimationFrame(this.notifyFrame)
    clearTimeout(this.notifyBackup)
    this.notifyFrame = 0
    // Re-entering emitControls rather than notifying here: it re-arms the
    // window, so a sustained storm settles at two renders a frame instead of
    // one render plus one per message.
    if (this.notifyMissed) {
      this.notifyMissed = false
      this.emitControls()
    }
  }

  // Take the board to `plan.to` over `plan.seconds` instead of landing on it.
  // See signal/glide.ts for what travels, what cuts, and what is left alone.
  //
  // The origin is this engine's live controls, deliberately not passed in: a
  // morph started while one is already running has to set off from where the
  // picture *is*, and the React snapshot lags by up to `GLIDE_NOTIFY_MS`.
  // That is what makes rolls chain — hit surprise repeatedly and the look wanders
  // continuously rather than snapping back to the last resting one each time.
  startGlide(plan: GlidePlan): void {
    this.glide.start(this.controls, plan, this.now())
    // The gate is deliberately left where it stands. Re-arming it here would
    // push the next notify a full period out on every start, and a chain of
    // rolls — press surprise repeatedly, which is a gesture the look bar
    // invites — would then starve the panel for as long as the chaining went on.
    // On this call rather than on the first frame, so the readout is up before
    // the picture has moved. The gap is one frame and it is the wrong frame to
    // be missing: it is the one where somebody is asking whether the button
    // they just pressed did anything.
    this.notifyGlide()
  }

  // Leave the board wherever the morph had got to. The half-way look is a look;
  // it is the sliders' business now.
  stopGlide(): void {
    this.endGlide()
    this.emitControls()
  }

  // Every way a morph ends other than arriving. The readout in the look bar
  // (ui/LookBar.tsx) hears the glide store and nothing else, so a stop that
  // does not notify it leaves the chip up over a board that has stopped
  // moving. Three callers used to stop the glide straight and skip that:
  // `setControl`, `applyControls` and `resetSignal`. It went unnoticed because
  // App re-renders on every control write, which took the chip down as a side
  // effect — a mask that goes away the moment App stops reading the whole
  // board.
  private endGlide(): void {
    if (!this.glide.running) return
    this.glide.stop()
    this.notifyGlide()
  }

  // The morph's own useSyncExternalStore pair, deliberately separate from the
  // controls one above rather than folded into it. They differ in who listens:
  // every control write is heard by App, which builds the whole panel, so
  // `emitControls` is throttled to one notify per GLIDE_NOTIFY_MS while a
  // morph runs. Nothing that moves at the frame rate can be published through
  // it. This one is heard only by the readout in the look bar — one button — so
  // it fires every frame and stays honest.
  readonly subscribeGlide: (fn: () => void) => () => void =
    this.glideListeners.subscribe

  // How far along a morph is, 0..1, or null if none is running. A primitive on
  // purpose: useSyncExternalStore compares snapshots by identity, and two equal
  // numbers are `===`, so the frames where nothing moved cost no render.
  readonly getGlide = (): number | null =>
    this.glide.running ? this.glide.progress : null

  private notifyGlide(): void {
    this.glideListeners.emit()
  }

  // The frame rate as a store, for the same reason the morph is one: the loop
  // reports a window four times a second, and the readout that draws it is one
  // element in the masthead. Held in App's state instead — which it was — every
  // report reconciles the whole panel, so the monitor perturbs the very thing it
  // exists to measure. Subscribed by nobody when it is closed, and then the
  // notify below is a walk over an empty set.
  readonly subscribeStats: (fn: () => void) => () => void =
    this.statsListeners.subscribe

  readonly getStats = (): FrameStats => this.statsSnapshot

  // The look a running morph is travelling to, or null. Asked of the engine
  // rather than remembered by the caller because the engine is the only one
  // that knows a morph has been cancelled — a slider, a MIDI message or an
  // outright applyControls all stop one, and a remembered destination would
  // outlive that and hand back a look the board never reached.
  glideTarget(): Controls | null {
    return this.glide.target
  }

  // One frame of a morph, if one is running. Ahead of applyMod, so modulation
  // wiggles around the value the morph has reached rather than around a resting
  // value the board has left — and applyMod's restore puts back the glided
  // value, not the pre-morph one, because the glide has already written it.
  private advanceGlide(): void {
    if (!this.glide.running || this.previewSince !== null) return
    const step = this.glide.apply(this.controls, this.now())
    if (step.coarseMoved) this.filtersDirty = true
    // Every frame, unthrottled — one button re-renders. The landing frame is
    // the one that matters most: `apply` has already stopped the glide by now,
    // so this is what takes the readout down.
    this.notifyGlide()
    // React hears about the landing frame no matter what — the destination is a
    // real look that saved looks, links and the recipe chips all have to agree
    // on — and about the flight on the gate below. The snapshot is refreshed
    // either way, every frame.
    if (step.done) {
      this.emitControls()
      return
    }
    this.takeSnapshot()
    // `performance.now()`, not `now()`. What this bounds is React work per
    // wall second, which is a fact about the machine and not about the signal
    // path's clock; under a take `now()` is the frame counter, and gating on it
    // would flood the panel when an export outran real time and starve it when
    // it fell behind.
    const wall = performance.now()
    if (wall < this.glideNotifyAt) return
    // Carry the remainder while the gate is merely late by less than a period,
    // which is the six-versus-seven-frame beat. Resync outright when it is
    // further behind than that: the first frame of a morph, or a tab coming
    // back from the background, where carrying would fire a burst catching up
    // on notifies nobody was there to see.
    this.glideNotifyAt =
      wall - this.glideNotifyAt > GLIDE_NOTIFY_MS
        ? wall + GLIDE_NOTIFY_MS
        : this.glideNotifyAt + GLIDE_NOTIFY_MS
    this.emitGlideControls()
  }

  // Hold-to-compare: push `next` to the render path without touching the React
  // snapshot (so the sliders stay put), then `preview(null)` restores from it.
  // A morph pauses for the hold, since its next frame would write the preview
  // into the snapshot.
  private previewSince: number | null = null

  preview(next: Controls | null): void {
    if (next !== null) this.previewSince ??= this.now()
    else if (this.previewSince !== null) {
      this.glide.delay(this.now() - this.previewSince)
      this.previewSince = null
    }
    const src = next ?? this.snapshot
    for (const k of CONTROL_KEYS) this.controls[k] = src[k]
    this.filtersDirty = true
  }

  // Source selection, delegated to Sources. The engine stays the public object
  // (useEngine and the window.vf harness both drive it), but none of the
  // staging, capping, or aspect handling lives here any more.
  setImageSource(source: OffscreenCanvas | ImageBitmap, aspect = 4 / 3): void {
    // A new picture on the tape is a scene change as far as the servo knows.
    this.servo.kick(0.6)
    this.pump.setA(null)
    this.sources.setImageSource(source, aspect)
  }

  // `setImageSource` for a caller holding bytes rather than a drawable — see
  // `Sources.setImagePixels`.
  //
  // **No servo kick, unlike `setImageSource`.** That one is a still being put on
  // the deck, which happens once and is a scene change. This is the frame-at-a-
  // time path an offline render feeds sixty times a second, and kicking the
  // tracking servo on every one of them would hold it permanently off its peak
  // — a fault nobody dialled, on every frame of the file. It is the analogue of
  // `pushA`, which does not kick either; a caller genuinely changing clip can
  // call `kick()`.
  setImagePixels(rgba: Uint8Array, w: number, h: number, aspect = 4 / 3): void {
    this.pump.setA(null)
    this.sources.setImagePixels(rgba, w, h, aspect)
  }

  setVideoSource(el: HTMLVideoElement | null): void {
    if (el !== null) {
      this.sources.setNoiseSource(0)
      this.sources.awaitVideoA()
    }
    this.servo.kick(0.6)
    this.pump.setA(el)
  }

  setSourceMirror(on: boolean): void {
    this.mirrorA = on
  }

  setTubeTurned(on: boolean): void {
    this.turned = on
  }

  setSourceZoom(zoom: number): void {
    this.zoomA = Math.max(1, zoom)
  }

  setViewSlice(share: number): void {
    this.sliceW = Math.min(1, Math.max(0.1, share))
  }

  setVideoRegion(region: { start: number; end: number } | null): void {
    this.pump.setRegionA(region)
  }

  setVideoRelay(relay: Relay | null): void {
    this.pump.setRelayA(relay)
  }

  // What the caption encoder has to say. Text rather than a control because it
  // is not a quantity — it rides line 21 as characters, and the board carries
  // the decoder's switch, not its words.
  // One text, two boxes. The encoder sends it as data on line 21 and the
  // switcher's generator keys the same words into the picture, which is exactly
  // the closed/open caption pair — and running both is what makes the
  // difference between them legible as the chain degrades.
  setCaption(text: string): void {
    this.captionState.setText(text)
    this.writePage(buildPage(text))
  }

  // A page for the switcher's generator alone, up to sixteen rows of 32 cells from
  // its top left. A cell is a character or a block graphic, and line 21 goes on
  // with its own words. The next `setCaption` takes the page back.
  setPage(text: string): void {
    this.writePage(buildFullPage(text))
  }

  private writePage(page: Uint32Array<ArrayBuffer>): void {
    const { queue } = this.gpu.device
    queue.writeBuffer(this.cgBuf, CC_PAGE * 4, page)
    queue.writeBuffer(this.cgBuf, CG_CELLS * 4, Uint32Array.of(page.length))
  }

  getCaption(): string {
    return this.captionState.text()
  }

  // A live caption feed on line 21 alone: each call queues its text behind
  // what is still going out, nothing repeats, and the character generator
  // keeps the text `setCaption` gave it.
  sendCaption(text: string): void {
    this.captionState.send(text)
  }

  setGun(level: number): void {
    this.gun = level
  }

  setTvDisplay(display: TvDisplay): void {
    this.tvDisplay = display
    this.gpu.device.queue.writeBuffer(
      this.ccBuf,
      TV_CORNER * 4,
      buildTvPage(display),
    )
  }

  getTvDisplay(): TvDisplay {
    return this.tvDisplay
  }

  // A GPU-generated noise field (1 TV static, 2 VHS static); 0 restores the
  // texture path. Any real image/video source clears it.
  setNoiseSource(kind: number): void {
    this.pump.setA(null)
    this.sources.setNoiseSource(kind)
  }

  setImageSourceB(source: OffscreenCanvas | ImageBitmap): void {
    this.pump.setB(null)
    this.sources.setImageSourceB(source)
  }

  setImagePixelsB(rgba: Uint8Array): void {
    this.pump.setB(null)
    this.sources.setImagePixelsB(rgba)
  }

  setVideoSourceB(el: HTMLVideoElement | null): void {
    if (el !== null) {
      this.sources.setNoiseSourceB(0)
      this.sources.awaitVideoB()
    }
    this.pump.setB(el)
  }

  setVideoRegionB(region: { start: number; end: number } | null): void {
    this.pump.setRegionB(region)
  }

  setVideoRelayB(relay: Relay | null): void {
    this.pump.setRelayB(relay)
  }

  setVideoPullOpener(open: PullOpener | null): void {
    this.pump.setPullOpener(open)
  }

  // Stage each deck's picture for take frame `frame`, and wait for it. The one
  // thing an offline render does that a live frame cannot: see `pullFrames`.
  pullVideo(frame: number): Promise<void> {
    return this.pump.pullFrames(frame)
  }

  wallRateDecks(): ('a' | 'b')[] {
    return this.pump.wallRateDecks()
  }

  loopHealth(): { a: WrapHealth; b: WrapHealth } {
    return this.pump.health()
  }

  setNoiseSourceB(kind: number): void {
    this.pump.setB(null)
    this.sources.setNoiseSourceB(kind)
  }

  setSourceBEnabled(on: boolean): void {
    this.sources.setSourceBEnabled(on)
  }

  // Whether B is summing into the picture. The flag lives in Sources rather than
  // in React (the panel's mode enum is a different question — 'none' is only one
  // of the ways B ends up off), so the rebuild path reads it back off the engine
  // it is replacing.
  get sourceBOn(): boolean {
    return this.sources.bEnabled
  }

  // Whether a clip put on a slot has yet to show its first frame.
  get sourcePending(): boolean {
    return this.sources.pending
  }

  // Starts keeping slot A's last two seconds of picture (framering.ts), which
  // takes about 80 MB on the GPU until the engine is destroyed.
  armRewind(): void {
    this.ring ??= new FrameRing(this.gpu.device, this.linearSamp)
  }

  // Jumps slot A's picture back `seconds` and plays from there, then returns
  // to the live picture. The clip and its sound play on underneath. The first
  // call arms the ring and shows nothing, since no frames are recorded yet.
  rewind(r: Rewind): void {
    this.armRewind()
    this.ring?.clock.play(this.now(), r)
  }

  // One direct-path video blit: import the decoder's frame and sample it into
  // the slot texture. The bind group is per-frame by nature — an external
  // texture is only valid for the task that imported it — which is the pattern
  // importExternalTexture is optimized for.
  private blitExt(
    enc: GPUCommandEncoder,
    pl: GPUComputePipeline,
    el: HTMLVideoElement,
    view: GPUTextureView,
    w: number,
    h: number,
  ): void {
    const d = this.gpu.device
    const bg = d.createBindGroup({
      label: pl.label,
      layout: pl.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: d.importExternalTexture({ source: el }) },
        { binding: 1, resource: this.linearSamp },
        { binding: 2, resource: view },
      ],
    })
    const cp = enc.beginComputePass()
    cp.setPipeline(pl)
    cp.setBindGroup(0, bg)
    cp.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8))
    cp.end()
  }

  // Slot A's view is the only binding that changes when its raster resizes.
  private makeComposeBg(viewA = this.sources.viewA()): GPUBindGroup {
    return this.gpu.device.createBindGroup({
      label: 'compose',
      layout: this.composePl.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.paramsBuf } },
        { binding: 1, resource: viewA },
        { binding: 2, resource: lightView(this.faceTex) },
        { binding: 3, resource: this.linearSamp },
        { binding: 4, resource: this.inputTex.createView() },
        { binding: 5, resource: { buffer: this.timingBuf } },
        { binding: 6, resource: { buffer: this.targetBuf } },
        { binding: 7, resource: { buffer: this.synthLineBuf } },
      ],
    })
  }

  // The next frame that needs one makes it again, with nothing left in it.
  private dropBoxes(): void {
    this.subject?.destroy()
    this.subject = null
    this.burst?.destroy()
    this.burst = null
  }

  // Winds the pulled tape on or off. Two seconds of composite is 31 MB, so a
  // board without the tape holds a stub in its place.
  private holdTape(on: boolean): void {
    const size = on ? TAPE_FRAME_BYTES * TAPE_TRACKS : 4
    if (this.tapeBuf.size === size) return
    const d = this.gpu.device
    this.tapeBuf.destroy()
    this.tapeBuf = d.createBuffer({
      size,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    })
    const params = { buffer: this.paramsBuf }
    const tape = { buffer: this.tapeBuf }
    this.keepTrackPass.bg = bindTo(d, this.keepTrackPass.pl, [
      params,
      { buffer: this.compA },
      tape,
    ])
    this.loosePullPass.bg = bindTo(d, this.loosePullPass.pl, [
      params,
      { buffer: this.compB },
      { buffer: this.compA },
      tape,
    ])
  }

  // Every buffer this engine owns, for `destroy` to hand back.
  // `pipeline-bufs.test.ts` fails on a `GPUBuffer` field missing from it.
  private allBufs(): GPUBuffer[] {
    return [...this.stateBufs(), this.ccBuf, this.cgBuf, this.osdRomBuf]
  }

  // The buffers `resetSignal` zeroes whole. The two caption buffers hold the
  // font ROM baked at construction, so the reset clears only the decoder's
  // page RAM, and leaves `cgBuf`'s page holding the text `setCaption` wrote.
  private stateBufs(): GPUBuffer[] {
    return [
      this.paramsBuf,
      this.genParamsBuf,
      this.genLineParamsBuf,
      this.feedParamsA,
      this.feedParamsB,
      this.filterBuf,
      this.uvfBBuf,
      this.compA,
      this.progSnap,
      this.compB,
      this.feedDeckBuf,
      this.bCompBuf,
      this.compPrev,
      this.prevSnap,
      this.chromaBuf,
      this.underBuf,
      this.lineInfoBuf,
      this.lineParamsBuf,
      this.timingBuf,
      this.syncMeasureBuf,
      this.audioBuf,
      this.synthLineBuf,
      this.maskBuf,
      this.buzzBuf,
      this.osdEdgeBuf,
      this.lineCellsBuf,
      this.lineGlassBuf,
      this.deskSlowBuf,
      ...this.deskEchoBufs,
      this.tapeBuf,
      this.looseLapBuf,
      this.tripLapBuf,
      ...this.persistBufs,
      this.cgKeyBuf,
      this.targetBuf,
    ]
  }

  // How hard the picture is pushing on the sound. The slider is the limiter's
  // own failure and stands alone — a well-tuned set still buzzes on peak white
  // — while mistuning frees the carrier and makes it worse, which is the same
  // term `uniformValues` folds into `soundIre` for the visible half. One cause,
  // two symptoms, one knob moving both.
  private buzzDrive(): number {
    const c = this.controls
    return this.soundOut
      ? Math.min(1.5, c.buzzLevel + 0.6 * Math.max(c.rfMistuneMHz, 0))
      : 0
  }

  private crackle(): number {
    return this.soundOut && this.controls.impulseRate > 0 ? 1 : 0
  }

  // The master switch on that path. It gates the tap pass, the readback and
  // the push alike, so a session with the sound off pays for none of it, and
  // never builds an AudioContext, since `pushBuzz` is the only caller that
  // would.
  private listening(): boolean {
    return this.buzzDrive() > 0 || this.crackle() > 0
  }

  settleFreeze(): void {
    this.frameStore.settle()
  }

  retakeFreeze() {
    this.frameStore.retake()
  }

  demagnetise() {
    this.mask = new MaskField()
  }

  settleFreezeNow(): void {
    this.frameStore.settleNow()
  }

  setSoundOut(on: boolean): void {
    this.soundOut = on
  }

  // Read back by the rebuild path, the same way `sourceBOn` is: the flag is the
  // engine's, and a replacement has to come up carrying it.
  get soundOutOn(): boolean {
    return this.soundOut
  }

  private allTexs(): GPUTexture[] {
    return [...this.stateTexs(), this.grainTex]
  }

  // The textures a frame writes. `grainTex` is not one: it is baked once at
  // construction and never written again, so a reset that cleared it would
  // leave the glass without its grain for the rest of the session.
  private stateTexs(): GPUTexture[] {
    return [this.inputTex, this.outTex, this.faceTex]
  }

  // Idempotent, and deliberately keyed off its own flag rather than
  // `loop.running`: a loop stopped by the hang watchdog or by device loss is
  // precisely when the device most needs releasing, and gating on `running`
  // turned teardown into a no-op in exactly that case — so the HMR dispose hook
  // and the pagehide handler both silently leaked a whole GPUDevice, which is
  // what stacks up until Firefox's WebGPU wedges the tab.
  destroy(opts: DestroyOptions = {}): void {
    if (!this.destroyed) {
      this.destroyed = true
      this.loop.stop()
      // A trailing control notify outlives the engine otherwise, and fires into
      // listeners belonging to a page that has moved on.
      if (this.notifyFrame !== 0) cancelAnimationFrame(this.notifyFrame)
      clearTimeout(this.notifyBackup)
      this.notifyFrame = 0
      // Stop reporting. Destroying the buffers below makes the frame already in
      // flight reference destroyed resources, and the `uncapturederror` that
      // raises is delivered asynchronously — so an engine torn down to make way
      // for a replacement would otherwise put "Buffer with '' label has been
      // destroyed" on the banner of the session that succeeded it. Nothing this
      // object has left to say is news to anyone.
      this.onGpuError = NOOP
      this.onDeviceLost = NOOP
      this.onHang = NOOP
      this.onFrozen = NOOP
      for (const b of this.allBufs()) b.destroy()
      for (const t of this.allTexs()) t.destroy()
      // Its staging buffers are not in allBufs — they are the readback's own,
      // and one of them is usually mapped or mid-map when this runs.
      this.buzzRead.destroy()
      this.frameRead?.destroy()
      this.cameraRead?.destroy()
      this.copyCanvas?.context.unconfigure()
      this.copyCanvas = null
      this.pump.destroy()
      this.ring?.destroy()
      this.dropBoxes()
      this.sources.destroy()
      // The audio graph is not the device's, so nothing above releases it — and
      // a mic left open keeps the browser's recording indicator lit long after
      // the picture is gone. `keepAudio` is the one case where that is wrong:
      // the successor engine is adopting the graph, and closing it would strand
      // every <video> already bound to its context.
      if (opts.keepAudio !== true) this.audioState.close()
      this.gpu.device.removeEventListener('uncapturederror', this.onUncaptured)
      // Frees everything else the device owns (pipelines, bind groups) and drops
      // the swap-chain configuration.
      //
      // `keepDevice` is the successor adopting it instead, and the buffers and
      // textures above have already been handed back individually, so what is kept
      // is the device object and not the memory. Without it, `releaseGpu` drops the
      // device rather than destroying it: destroying one that has been presenting
      // is what ends the tab's rendering step, and this engine has been presenting
      // by definition.
      if (opts.keepDevice !== true) releaseGpu(this.gpu.device)
    }
  }

  // Manual frame step for the verification harness (rAF is throttled in
  // occluded windows). Forces a full sim step regardless of timeScale and the
  // frame lock so stepping stays deterministic.
  step(): void {
    if (!this.destroyed) {
      this.simAcc = 1
      this.lockPhase = -1
      this.render(performance.now())
    }
  }

  // One frame of a file, as the live loop would show it: slow motion holds the
  // picture between simulated frames. The frame lock saves a screen's work and
  // means nothing to a file, so it is passed over. Answers whether the frame
  // was simulated.
  stepTake(): boolean {
    if (this.destroyed) return false
    const held = this.heldFrames
    this.lockPhase = -1
    this.render(performance.now())
    return this.heldFrames === held
  }

  private rebuildFilters(): void {
    this.gpu.device.queue.writeBuffer(
      this.filterBuf,
      0,
      designFilterBank(this.controls),
    )
    this.filtersDirty = false
  }

  // One feed's uniforms: that source's fault controls packed into the standard
  // damage fields of its own Params buffer, so the feed's shaders state each mechanism
  // once and reads whichever source it was bound to. The paused deck rides the
  // bPause* fields the same way — they name B only because B's deck got the
  // button first; a feed reads them as "this deck's servo state".
  private newPotHands() {
    return {
      a: new PotHand(this.rand),
      b: new PotHand(this.rand),
      mix: new PotHand(this.rand, MIX_POT_HAND_REACH),
    }
  }

  private packFeed(
    src: FeedSource,
    vals: Record<ParamName, number>,
    buf: GPUBuffer,
    deck: DeckPause,
  ): void {
    const c = this.controls
    const f = FEEDS[src]
    const wiper = this.potHands[src].update(
      c[f.potOhms] / POT_OHMS,
      c[f.potFiddle],
      1 / 60,
    )
    // The bus's own values, then this feed's on top of them — rather than a
    // merged object to pack from. `{...vals, …}` copied 222 fields into a
    // fresh object, landed it in dictionary mode and then read 234 names back
    // out: 100 us a feed, 200 us a frame with both engaged, for seventeen
    // fields' worth of difference. The bytes are the same either way.
    packParams(vals, this.feedScratch)
    patchParams(this.feedScratch, {
      gen: f.gen,
      // this deck's tape time, so its dropouts freeze when it is paused
      srcFrame: this.tapeFrame[src],
      scramble: c[f.scramble],
      scrambleMode: c[f.scrambleMode],
      termination: c[f.termination],
      noiseSigma: c[f.noise],
      polarityFlip: c[f.polarity],
      // These three override a program-bus knob that the feed also reads, so
      // leaving one out would put the bus's ground loop, bad plug or chroma
      // pin onto both feeds as well as the output.
      humAmp: c[f.hum],
      connectorGlitch: c[f.connector],
      connectorMode: c[f.connectorMode],
      chromaPinOnly: c[f.chromaPin],
      potOhms: wiper.travel * POT_OHMS,
      potSpeed: wiper.speed,
      seriesCap: seriesCapHold(c[f.seriesCap]),
      dropoutRate: c[f.dropoutRate],
      dropoutLen: c[f.dropoutLen] * 1e-6 * SAMPLE_RATE,
      headClog: c[f.headClog],
      bPause: deck.pause,
      bPauseBar: deck.bar,
      bShift0: deck.shift,
      bRowOff: deck.row,
      ...feedShuttle(c, src, this.crossings[src], this.sources.bEnabled),
      synthDelay: src === 'a' ? c.synthDelayUs * 1e-6 * SAMPLE_RATE : 0,
      synthVca: src === 'a' ? c.synthVca : 0,
      synthSync: src === 'a' ? c.synthSyncIre : 0,
    })
    this.gpu.device.queue.writeBuffer(buf, 0, this.feedScratch)
  }

  private uniformValues() {
    const c = this.controls
    return uniformValues(c, {
      frame: this.frame,
      canvasW: this.canvas.width,
      canvasH: this.canvas.height,
      srcAspect: this.sources.srcAspect,
      srcMirror: this.mirrorA ? 1 : 0,
      tubeTurn: this.turned ? 1 : 0,
      srcZoom: this.zoomA,
      sliceW: this.sliceW,
      srcNoise: this.sources.srcNoise,
      srcNoiseB: this.sources.srcNoiseB,
      srcFrame: this.tapeFrame.a,
      // Wall clock, not the frame counter: a strobe you count along with has to
      // be that rate under a frame lock and on a 144 Hz panel (signal/strobe.ts).
      beamBlank: Math.max(
        1 - this.gun,
        this.strobeGate.step({ hz: c.strobeHz, ms: c.strobeMs }, this.now()),
      ),
      scPhase: this.scPhase,
      cfbCarrierPhase: this.cfbCarrierPhase,
      audioHit: this.audioState.hit,
      audioLevel: this.audioState.level,
      impulseTrainPos: this.impulseTrainPos,
      impulseTrainStep: this.impulseTrainStep,
      shuttleBars: this.busCrossings().bars,
      shuttlePhase: this.crossings.a.phase,
      maskOn: this.mask.on,
      osd: this.osdStep,
      trackPos: this.track.pos,
      trackAmt: this.track.amt,
      flagUs: this.track.flagUs,
      dbgView: this.dbgView,
      looseRan: this.looseRan,
      looseSlip: this.looseSlip,
      tripRan: this.tripRan,
    })
  }

  // Re-arm the render loop after a transition (fullscreen exit, tab re-shown)
  // that can leave the browser having stopped delivering rAF callbacks.
  kick(): void {
    this.loop.kick()
  }

  // Whether this engine's device ever completed submitted work — read by the
  // rebuild policy after a hang, to tell a device that worked and then stopped
  // from one that was never alive. See RenderLoop.confirmedWork.
  get gpuConfirmed(): boolean {
    return this.loop.confirmedWork
  }

  get isDestroyed(): boolean {
    return this.destroyed
  }

  // Rebuild the swapchain when the loop has run out of gentler options. A tab
  // that comes back from a long hidden stretch can be left holding a surface
  // the compositor no longer paints, and re-requesting rAF cannot fix that —
  // the traces show rAF delivering a couple of callbacks and then stopping for
  // good. Reconfiguring hands back a fresh swapchain, which is the one thing
  // this side of the boundary can still do about it.
  private recoverSurface(): void {
    if (!this.destroyed) this.configureSurface()
  }

  // A live take copies the canvas texture out, and samples it when the window
  // no longer matches the take's size.
  private configureSurface(): void {
    const { device, context, format } = this.gpu
    context.configure({
      device,
      format,
      alphaMode: 'opaque',
      usage:
        this.frameRead === null &&
        this.cameraRead === null &&
        this.copyCanvas === null
          ? GPUTextureUsage.RENDER_ATTACHMENT
          : GPUTextureUsage.RENDER_ATTACHMENT |
            GPUTextureUsage.COPY_SRC |
            GPUTextureUsage.TEXTURE_BINDING,
    })
  }

  // Hand each frame this engine renders to a live take, at the take's size, or
  // stop with null. A frame the lock skips sends nothing, and neither does a
  // held present once the take has a frame. A destroyed engine leaves the
  // canvas configuration to its successor.
  setFrameSink(
    sink: FrameSink | null,
    size: { width: number; height: number },
  ): void {
    this.frameRead?.destroy()
    this.frameRead =
      sink === null || this.destroyed
        ? null
        : new FrameRead(
            this.gpu.device,
            size.width,
            size.height,
            this.gpu.format,
            sink,
          )
    if (!this.destroyed) this.configureSurface()
  }

  // Hand each frame this engine renders to a camera as YUYV at the given size,
  // or stop with null (cameraread.ts).
  setCameraSink(
    sink: CameraSink | null,
    size: { width: number; height: number },
  ): void {
    this.cameraRead?.destroy()
    this.cameraRead =
      sink === null || this.destroyed
        ? null
        : new CameraRead(this.gpu.device, size.width, size.height, sink)
    if (!this.destroyed) this.configureSurface()
  }

  // Show each presented frame on a second canvas as well, or stop with null.
  // The frame is copied texture to texture on the GPU, at the presented size,
  // and the second canvas's CSS scales it. The canvas can sit in another
  // same-origin window, such as a popup on a projector. Configuring it can
  // throw where the browser will not share this device with that window; the
  // error reaches the caller, and the engine is left as it was.
  setCopyCanvas(canvas: HTMLCanvasElement | null): void {
    if (canvas === this.copyCanvas?.canvas) return
    this.copyCanvas?.context.unconfigure()
    this.copyCanvas = null
    if (canvas !== null && !this.destroyed) {
      const context = canvas.getContext('webgpu')
      if (context === null) throw new Error('no WebGPU context on the canvas')
      context.configure({
        device: this.gpu.device,
        format: this.gpu.format,
        alphaMode: 'opaque',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
      })
      this.copyCanvas = { canvas, context }
    }
    if (!this.destroyed) this.configureSurface()
  }

  private copyToCanvas(enc: GPUCommandEncoder, presented: GPUTexture): void {
    const target = this.copyCanvas
    if (target === null) return
    const { canvas, context } = target
    if (canvas.width !== presented.width) canvas.width = presented.width
    if (canvas.height !== presented.height) canvas.height = presented.height
    // A canvas whose window has closed can refuse a texture. The copy stops
    // and the frame goes on without it.
    let texture: GPUTexture
    try {
      texture = context.getCurrentTexture()
    } catch {
      this.copyCanvas = null
      return
    }
    enc.copyTextureToTexture({ texture: presented }, { texture }, [
      presented.width,
      presented.height,
    ])
  }

  renderHealth(): RenderHealth {
    return this.loop.health
  }

  // Frame counter, for the diagnostic recorder and the verification harness.
  frameNo(): number {
    return this.frame
  }

  // The finished picture, as tightly-packed RGBA at the raster's own size.
  //
  // In a browser the frame is already reachable — it is on the canvas, where
  // `setFrameSink` copies it for a live take and `new VideoFrame(canvas)` reads
  // it for the browser's offline render. This exists for
  // the runtime where that is not true: a canvas texture comes back
  // `RENDER_ATTACHMENT` only and cannot be copied out of, and Deno's WebGPU has
  // no `VideoFrame` to build either, so an offline render has no way to see
  // what it just drew. It reads `faceTex` rather than the swapchain for the
  // same reason `present` samples it — that is the tube face, and everything
  // between it and the window is scaling. Its bytes are the face's light
  // sRGB-encoded, which is a display picture as it stands.
  //
  // **Call it after `step()`, not after `render()` on a running loop.** It
  // reads whatever is in the texture now, which on a live loop is a race with
  // the next frame.
  //
  // Rows arrive from the GPU padded to a 256-byte multiple and are copied down
  // to `width * 4` on the way out, so the caller gets the picture rather than
  // the alignment.
  async readFrame(): Promise<Uint8Array> {
    const w = ACTIVE_WIDTH
    const h = ACTIVE_HEIGHT
    const stride = Math.ceil((w * 4) / 256) * 256
    const staging = this.gpu.device.createBuffer({
      size: stride * h,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    })
    const enc = this.gpu.device.createCommandEncoder()
    enc.copyTextureToBuffer(
      { texture: this.faceTex },
      { buffer: staging, bytesPerRow: stride, rowsPerImage: h },
      [w, h],
    )
    this.gpu.device.queue.submit([enc.finish()])
    await staging.mapAsync(GPUMapMode.READ)
    const padded = new Uint8Array(staging.getMappedRange())
    const out = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) {
      out.set(padded.subarray(y * stride, y * stride + w * 4), y * w * 4)
    }
    staging.unmap()
    staging.destroy()
    return out
  }

  // Everything a take needs held still (docs/EDITOR.md › _The clock and the take's starting state_): time
  // counted in frames at `fps`, dice drawn from `seed`, and a signal path
  // starting where a fresh engine's does.
  //
  // This is what turns "the same take from the same starting state is the same
  // take" into "the same take is the same take". Frame N was already a function
  // of N *and of the state the engine was in at frame zero* — the tape ring,
  // the phosphor still on the glass, the PLL's lock age, the two servos — and
  // nothing captured that state, so two renders with the live loop running
  // between them came out about 5% apart (`scripts/rendercheck.mjs` measured it
  // and declined to assert otherwise). Frame zero is now the same frame zero
  // every time, and the harness asserts the two files match byte for byte.
  //
  // A mode rather than how the app boots: live, the wall clock is the right
  // answer for all five readers and unseeded is the right answer for the dice —
  // a session nobody is recording should not walk one fixed sequence from page
  // load, and a strobe measured in frames drifts against the room the moment
  // the tab drops one.
  startTake(take: { fps: number; seed: number }): void {
    // `??=`, so starting a take inside one keeps the first origin rather than
    // banking the zero the first reset left. A second `startTake` is a
    // legitimate thing to do — it is how a harness renders two takes back to
    // back — and it should not be how the counter gets lost.
    this.takeFrom ??= this.frame
    this.dice = rngFor(take.seed)
    this.virtualFps = take.fps
    // The fourth thing, and the one that arrived last: the video. Every reader
    // above counts frames, and until this line the *pictures* still advanced at
    // whatever rate the browser played them at — so a take was a function of N
    // in everything except the one input a viewer actually looks at. It belongs
    // in this switch for the reason the switch exists: flipping three of four
    // gives a take that looks deterministic and is not.
    this.pump.setTakeFps(take.fps)
    this.heldFrames = 0
    this.resetSignal()
    // The first frame of a slow take is simulated: there is no picture to hold.
    this.simAcc = 1
  }

  // Back to live, and the engine left as it was found — which is the contract
  // `ui/render.ts` already keeps for the loop, extended to the counter a take
  // rewound.
  //
  // It deliberately does not reset the signal path a second time. What the
  // render left on the tape and on the glass is the picture on screen when the
  // render ends, and blanking it on the way out would be the render
  // tidying away something the user is looking at. A take starts from a known
  // state; it does not have to end at one.
  endTake(): void {
    this.virtualFps = null
    this.dice = Math.random
    // Which closes the decoders as well as handing the decks back to their
    // elements. A picture left on a slot stays there — the live pump will
    // replace it on its first frame — so this is the same "left as it was
    // found" rule the counter below follows, not a tidy-up of the screen.
    this.pump.setTakeFps(null)
    if (this.takeFrom !== null) this.frame = this.takeFrom
    this.takeFrom = null
  }

  // Nothing on the tape, nothing left on the glass, no lock, frame zero.
  //
  // Every buffer and every texture a frame writes, rather than the handful that
  // carry state, for the reason `storage` in the constructor gives: this is the constructed state by
  // definition, and it cannot be wrong about which those are. The CPU-side
  // modulators are the same statement in the other language — a fresh object
  // each, drawing from whichever dice `startTake` has just put in place.
  private resetSignal(): void {
    const d = this.gpu.device
    this.dropBoxes()
    const enc = d.createCommandEncoder()
    for (const b of this.stateBufs()) enc.clearBuffer(b)
    enc.clearBuffer(this.ccBuf, CC_PAGE * 4, (CC_CURSOR + 1 - CC_PAGE) * 4)
    // A render pass whose only job is its `loadOp` — no shader and no bind
    // group, which is why the three textures carry RENDER_ATTACHMENT.
    for (const t of this.stateTexs()) {
      enc
        .beginRenderPass({
          colorAttachments: [
            {
              view: t.createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: { r: 0, g: 0, b: 0, a: 0 },
            },
          ],
        })
        .end()
    }
    d.queue.submit([enc.finish()])

    this.lineState = new LineState(this.rand)
    this.mask = new MaskField()
    this.slipClock = new SlipClock()
    this.mixState = new MixState(this.rand)
    this.potHands = this.newPotHands()
    const caption = this.captionState.text()
    this.captionState = new CaptionState()
    this.captionState.setText(caption)
    this.clip = new ClipContact()
    this.modState = new ModState()
    this.shot = new Shot()
    this.bayDrive.clear()
    this.rfState = new RfState()
    this.synthState = new SynthState()
    this.autoLock = new AutoLock()
    // A morph in flight is state stamped on the wall clock, and the take is
    // about to count from zero: left running, `now() - startMs` goes hugely
    // negative and the morph parks on its origin look for the whole render. The
    // board keeps the values it reached; what stops is the walk to the rest.
    this.rearmClocked()
    // Same for a transition in flight: it is a span measured in frames, and the
    // counter is about to go back to zero underneath it.
    this.fault.stop()
    this.scPhase = 0
    this.cfbCarrierPhase = 0
    this.capstans = { a: new Capstan(), b: new Capstan() }
    this.servo = new TrackingServo(this.rand)
    this.track = {
      pos: this.controls.trackPos,
      amt: this.controls.trackAmt,
      flagUs: 0,
    }
    this.lastShuttleX = this.controls.shuttleX
    this.lastHit = 0
    this.lastTrackPos = this.controls.trackPos
    this.tapeFrame = { a: 0, b: 0 }
    this.impulseTrainPos = 0
    this.impulseTrainStep = 0
    this.simAcc = 0
    this.lockPhase = 0
    this.frame = 0
    this.phosphorSide = 0
    this.frameStore = this.frameStore.restart()
    // Designed from a board that has not moved, but into a buffer that has just
    // been cleared with everything else.
    this.filtersDirty = true
  }

  // Take the frames away from rAF and hand them to whoever asked. Answers
  // whether the loop was in fact running, so the caller can put it back the way
  // it found it and not merely the way it assumed.
  //
  // This is the last thing an offline render needed and neither of the two
  // steps before it supplied. `step()` forces a sim step past `timeScale` and
  // the frame lock, so frames can always be pulled by hand — but while the rAF
  // loop is *also* running it advances the counter underneath, and two runs of
  // the same take step different totals. The virtual clock then faithfully
  // reports a different time for each. Determinism needs the clock and the
  // loop, and this is the loop.
  //
  // **Not a destroy, and nothing near one.** The device is untouched and the
  // loop is restartable by construction — `start()` resets every field a
  // previous run could have dirtied, so a resumed loop cannot inherit a stale
  // stall flag. See adr/0004 for what the tidier-looking teardown costs.
  pauseLoop(): boolean {
    const was = this.loop.running
    if (was) this.loop.stop()
    return was
  }

  // A destroyed engine stays stopped: a render that outlived a hot update or a
  // rebuild would otherwise restart it beside its successor on the same canvas.
  resumeLoop(): void {
    if (!this.loop.running && !this.destroyed) this.loop.start()
  }

  // The frame-counted clock without a take, for a harness that has paused the
  // loop and steps frames itself: a recording then holds a strobe, a morph or
  // the deck display to the frames it steps, not to how long the box took to
  // screenshot them.
  setVirtualClock(fps: number | null): void {
    this.virtualFps = fps
    this.heldFrames = 0
    this.rearmClocked()
  }

  // Everything armed against `now()`, dropped: a start mark read off one clock
  // means nothing on the other, and a take counts from zero.
  private rearmClocked(): void {
    this.endGlide()
    this.strobeGate = new StrobeGate()
    this.stabGate = new StabGate()
    this.osd = new OsdState()
  }

  // What the clock currently reads, in milliseconds — for a harness that needs
  // to prove the switch took, since every effect of it is otherwise a pixel.
  clockMs(): number {
    return this.now()
  }

  // Bender's modulation: LFOs / random walks / audio envelopes wiggle controls
  // around their slider settings, the way bent hardware has oscillators and
  // hands patched into pots. Applied by mutating `controls` for the duration
  // of one frame and restoring after, so uniforms, filter design, and pass
  // gating all see the modulated value while React, presets, and saved looks keep
  // the resting one (the same takeover semantics as MIDI).
  // Strike one routing's one-shot envelope, or every one in the bay. Unlike
  // every other way the bay is driven this is an *event*, not a setting, which
  // is why it is a method rather than another field on ModSlot: a fired flag
  // living in the slot list would have to be cleared by whoever set it, and the
  // list is rewritten by presets, links and undo.
  fireMod(id?: number, level = 1): void {
    if (id === undefined) this.modState.fireAll(this.modSlots, level)
    else this.modState.fire(id, level)
  }

  playShot(plan: ShotPlan): void {
    this.shot.start(plan)
  }

  readModLive(): ModLive {
    return this.modLive
  }

  setModSlots(slots: ModSlot[]): void {
    this.modSlots = slots
  }

  getModSlots(): readonly ModSlot[] {
    return this.modSlots
  }

  // The stab gate: how often the look is poked into an otherwise clean picture,
  // and for how long. `hz` at 0 is off — the look runs continuously, which is
  // what every session that has not touched this has. Written to and never read
  // from, exactly like the modulation bay and for the same reason: it is applied
  // and undone inside one frame, so React has to be the store.
  setStab(stab: StabPlan): void {
    this.stab = stab
  }

  // The board the gate flips to. null is stock, which is what the gate has
  // always done and what every session that never holds a look gets.
  //
  // Same contract as `setStab` above — written to, never read from, applied and
  // undone inside one frame — with one addition that matters: this is the *only*
  // board in the engine that is not the live one, so it is copied on the way in.
  // Holding React's object would make a look someone held ten minutes ago
  // vulnerable to anything that ever mutates state in place, and the failure
  // would be a flip that quietly drifted toward the live board.
  setStabBoard(board: Controls | null): void {
    this.stabBoard = board === null ? DEFAULT_CONTROLS : { ...board }
  }

  // Run a transition: break the controls a recipe names, fire `onCut` on the
  // frame the picture is least legible, and heal (signal/fault.ts, and
  // docs/EDITOR.md › _Transitions are faults that resolve_ for what a transition is here).
  //
  // A plan handed over once rather than a curve React draws, which is the same
  // contract `setStab` and the bay already keep and for a sharper reason: the
  // obvious spelling is a rAF loop in the panel writing `preview()` sixty times
  // a second, and that is React work at frame rate on the one path that must not
  // have any. It is also wrong offline, where there is no rAF and a frame is not
  // a millisecond — here it is frame-clocked, so it is already right under a
  // take's virtual clock with no second code path.
  startFault(plan: FaultPlan): () => void {
    // The cut is an edit on the tape; the servo re-finds the track after it.
    return this.fault.start({
      ...plan,
      onCut: () => {
        this.servo.kick(1)
        plan.onCut()
      },
    })
  }

  setDbgView(view: number): void {
    this.dbgView = view
  }

  getDbgView(): number {
    return this.dbgView
  }

  // One frame of the stab gate (signal/stab.ts): on a gated frame, every control
  // but the five in STOCK_HOLD is swapped for the far board and handed back at
  // the end of the frame. Deliberately *after* applyMod in `render`, so a gated
  // frame is the far board including whatever the LFOs were doing to it — at the
  // far end of the gate the picture is that board and still, which is what the
  // other half has to be for the flip to read as a hit rather than as a change
  // of setting.
  //
  // The waves still advance on a gated frame (applyMod ran), so the stabs land on
  // a look that is drifting underneath rather than on the same frozen frame each
  // time.
  //
  // `stabBoard` is stock unless a look is held there, so the loop below is
  // unchanged for every session that has never used the flip — including the
  // skip, which is still "this key is already where it is going".
  private applyStab(): () => void {
    const { far, changed } = this.stabGate.step(this.stab, this.now())
    // Only on the two edges of a cycle. Every frame inside one holds the same
    // values, so the bank designed on the way in is still the right bank —
    // marking each gated frame instead is a FIR redesign at the frame rate, which
    // is most of what this feature could cost and none of what it needs. It is
    // also the whole reason a *flip* between two looks is affordable where a
    // fade between them would not be.
    if (changed) this.filtersDirty = true
    if (!far) return NOOP
    this.stabLayer.begin()
    for (const k of CONTROL_KEYS) {
      const to = this.stabBoard[k]
      if (this.controls[k] === to || STOCK_HOLD.has(k)) continue
      this.stabLayer.write(k, to)
    }
    return this.stabLayer.seal()
  }

  // Lay the bay over the board for one frame, and hand back the way to undo it
  // (savedBoard.ts › Overlay, which is where the record and the bound restore
  // live). Unlike the two layers beside it this one runs on every frame a
  // routing exists rather than only on a gated one, which is what made the
  // allocation per frame worth taking out.
  private applyMod(): () => void {
    // A wire landed on another wire's depth or rate, resolved from *last*
    // frame's driver value. Keyed by the driven slot's id.
    //
    // One frame of lag rather than an ordering pass, and the lag is the design
    // rather than a shortcut. Sorting the bay so drivers run first would leave
    // a cycle to refuse, and refusing one means a patch the panel has to
    // explain — where at 60 Hz a cycle is simply two wires arguing, which is
    // the whole point of a patch bay on a bent circuit. The cost is that a
    // driven depth is 16 ms behind its driver, which is a sixtieth of a cycle
    // on the fastest LFO the bay offers and invisible on the slow drifts this
    // is for. Bender's trigger bus takes the same trade for the same reason.
    const eff = driveSlots(this.modSlots, this.bayDrive)
    // Emptied only after `driveSlots` has read it: what is in here on the
    // way in is last frame's, and what goes in below is next frame's.
    this.bayDrive.clear()
    // Advanced every frame, bay or no bay: with nothing patched this returns an
    // empty list, and the only work it does is letting an unclaimed trigger
    // expire (see ModState.update) instead of it queueing up for whenever a
    // routing next appears.
    const vals = this.modState.update(
      eff,
      this.audioState.level,
      this.audioState.hit,
      // The bay's random walk and its sample-hold, off the engine's dice rather
      // than `Math.random` — the two sources in the bay that a take could not
      // otherwise be asked for again. The other six are functions of a phase.
      this.rand,
      this.audioState.phrase,
      this.audioState.note,
    )
    this.modLive = { slots: eff, values: vals }
    this.modLayer.begin()
    if (eff.length === 0) return NOOP
    // Save-then-write in one pass, including where two routings drive the same
    // control — the second stacks on the first by design, and SavedBoard restores
    // backwards so the resting value is still the one that lands.
    for (let i = 0; i < eff.length; i++) {
      const s = eff[i]!
      const swing = s.depth * (s.max - s.min) * vals[i]!
      if (s.bay !== undefined) {
        // Onto the bay rather than onto the board: nothing here reaches a
        // uniform this frame, so there is nothing for the mod layer to save and
        // put back. Several wires onto one knob sum, the same way several
        // routings onto one control stack.
        const at = driveAt(s.bay.slot, s.bay.field)
        this.bayDrive.set(at, (this.bayDrive.get(at) ?? 0) + swing)
        continue
      }
      const v = this.controls[s.target] + swing
      this.modLayer.write(s.target, swungTo(s.source, v, s.min, s.max))
    }
    return this.modLayer.seal()
  }

  // One frame of a one-shot preset (signal/shot.ts): its settings held, and its
  // envelopes swinging the controls they name from wherever those now rest.
  private applyShot(): () => void {
    const step = this.shot.step(this.controls, this.rand)
    this.shotLayer.begin()
    if (step === null) return NOOP
    for (const k of CONTROL_KEYS) {
      const to = step.setup[k]
      if (to !== undefined) this.shotLayer.write(k, to)
    }
    step.slots.forEach((s, i) => {
      if (s.bay === undefined) {
        const swing = s.depth * (s.max - s.min) * (step.values[i] ?? 0)
        const v = this.controls[s.target] + swing
        this.shotLayer.write(s.target, swungTo(s.source, v, s.min, s.max))
      }
    })
    return this.shotLayer.seal()
  }

  // One frame of the transition in flight (signal/fault.ts): the few controls
  // its recipe names, carried from wherever they rest towards the peak by this
  // frame's depth, and handed back at the end of the frame.
  //
  // **Lerped from the live value rather than written from stock**, which is what
  // makes it compose instead of fight. The value it reads has already been
  // through the morph, the bay and the stab this frame, so a look gliding under
  // a transition keeps gliding and a patched LFO keeps wobbling — the fault
  // pulls whatever is there towards its peak and lets it back. Writing the peak
  // outright at depth 1 would be the same thing at the top of the curve and a
  // discontinuity everywhere else.
  private applyFault(step: FaultStep | null): () => void {
    this.faultLayer.begin()
    if (step === null) return NOOP
    for (const k of CONTROL_KEYS) {
      const to = step.peak[k]
      if (to === undefined) continue
      const from = this.controls[k]
      this.faultLayer.write(k, from + (to - from) * step.depth)
    }
    return this.faultLayer.seal()
  }

  // One frame of the paperclip (signal/clip.ts): the controls its contact point
  // names, carried from wherever they rest toward the short by how much metal is
  // touching this frame.
  //
  // Lerped from the live value for the same reason the fault above is, and the
  // reason is stronger here because a clip repeats: a bite has to land on the
  // board as it is *now*, so a look being morphed or wobbled under the hand
  // keeps moving between contacts instead of being snapped back to whatever it
  // was when the first bite landed.
  //
  // Under the fault rather than over it. A transition is what hides a cut and
  // has to land on every frame it covers; a clip is something happening to the
  // set, which is exactly the sort of thing a transition is entitled to
  // overrule for the few frames it owns.
  private applyClip(): () => void {
    const step = this.clip.step(
      {
        hz: this.controls.clipHz,
        bite: this.controls.clipBite,
        dwellMs: this.controls.clipDwellMs,
        chatter: this.controls.clipChatter,
        point: clipPointAt(this.controls.clipPoint),
      },
      // The engine's dice, not `Math.random`: when the contacts land is the
      // whole character of this, so a take asked for again has to bite in the
      // same places.
      this.rand,
    )
    this.clipLayer.begin()
    if (step === null) return NOOP
    for (const k of CONTROL_KEYS) {
      const to = step.peak[k]
      if (to === undefined) continue
      const from = this.controls[k]
      this.clipLayer.write(k, from + (to - from) * step.depth)
    }
    return this.clipLayer.seal()
  }

  // A detuned oscillator's phase error against the house carrier keeps growing
  // frame over frame; advance by exactly one raster of samples so the shader's
  // per-sample ramp is continuous across the frame boundary. Two oscillators
  // are on this footing — the receiver's bent crystal and the loop ring
  // modulator's own carrier — and they drift independently, because they are
  // two crystals in two boxes.
  private advancePhases(c: Controls): void {
    this.scPhase = driftPhase(this.scPhase, c.scDetuneKHz)
    this.cfbCarrierPhase = driftPhase(this.cfbCarrierPhase, c.cfbCarrierKHz)
  }

  // The deck's display, advanced before the servo so that pressing PLAY can
  // unseat the tracking on the same frame the word appears.
  private stepOsd(c: Controls): void {
    this.osdStep = this.osd.step(
      {
        on: c.osd > 0,
        shuttleX: c.shuttleX,
        trackPos: this.trackKnob,
        turned: this.trackTurned,
        holdS: c.osdHoldS,
        muteS: c.osdBlueS,
      },
      this.now(),
    )
    this.trackTurned = false
    if (this.osdStep.engaged) this.servo.kick(1)
  }

  // What unseated the tracking this frame: the transport changing speed, and a
  // bass hit through the cabinet. Scene changes and transition cuts kick from
  // where they happen.
  private kickServo(c: Controls): void {
    const dShuttle = Math.abs(c.shuttleX - this.lastShuttleX)
    this.lastShuttleX = c.shuttleX
    if (dShuttle > 0) this.servo.kick(Math.min(dShuttle, 1))
    // Once for each strike. On a fast panel a strike is still near its top a
    // frame later.
    const { hit } = this.audioState
    if (hit > 0.9 && hit > this.lastHit) this.servo.kick(hit * 0.5)
    this.lastHit = hit
  }

  // Each deck's capstan, turned one frame. A pulse of slow motion jerks the
  // tape, which unseats the tracking the way any change of speed does.
  private advanceShuttle(c: Controls): void {
    const turn = c.trackPos - this.lastTrackPos
    this.lastTrackPos = c.trackPos
    this.crossings = {
      a: this.capstans.a.step(c.shuttleX, turn),
      b: this.capstans.b.step(c.bShuttleX),
    }
    if (this.crossings.a.stepped) this.servo.kick(STEP_KICK)
  }

  // The program deck's crossings as the bus sees them: none once they have
  // moved into A's feed, and all of them when there is no feed to move into.
  private busCrossings() {
    return this.feedFault === null
      ? busShuttle(this.controls, this.crossings.a, this.sources.bEnabled)
      : this.crossings.a
  }

  // Ignition train phase: events every SAMPLE_RATE/f samples, continuous
  // across frames, with the source's rate wandering like an engine revving —
  // which is what tilts the dash lattice live instead of freezing it.
  private advanceImpulseTrain(hz: number): void {
    if (hz <= 0) {
      this.impulseTrainStep = 0
      return
    }
    const fEff = hz * (1 + 0.25 * valueNoise((this.frame / 60) * 0.4, 3))
    this.impulseTrainStep = SAMPLE_RATE / fEff
    // Backwards by a raster, so `wrap` rather than `%`: the train runs the
    // other way to the frame counter and JS `%` keeps the sign of the dividend
    // (see math.ts, which exists for this one).
    this.impulseTrainPos = wrap(this.impulseTrainPos - N, this.impulseTrainStep)
  }

  // Seconds from the last frame drawn to this one, by the clock the sound plays
  // on. On a take each frame drawn is a frame of the file.
  private sinceDrawn(time: number): number {
    const last = this.drawnAt
    this.drawnAt = time
    if (this.virtualFps !== null) return 1 / this.virtualFps
    return last === null ? 1 / 60 : Math.max(0, time - last) / 1000
  }

  // Slow motion gates the whole simulation on a fractional accumulator: below
  // 1, sim steps fire on a fraction of display frames and everything — noise,
  // rolls, sweeps, feedback, phosphor — slows together, exactly like slowed
  // footage of the rig. Skipped frames re-present the held picture so the
  // canvas survives resizes; modulation still advances at display rate, so an
  // LFO or audio envelope on timeScale warps time live.
  // Returns whether this refresh presented anything — the render loop counts
  // presented refreshes for the fps readout, so a lock-skipped refresh must
  // not read as a frame the user saw.
  private render(time: number): boolean {
    // The frame lock renders every Nth refresh and submits *nothing* on the
    // refreshes in between — not even a held present. The canvas keeps its
    // last frame without help, and the idle refreshes have to stay genuinely
    // idle: re-presenting the held frame on them read as an idle page to
    // Firefox's scheduler, which slowed rAF delivery itself (measured on the
    // dev box: rAF fell 48→25 Hz and a 1/2 lock delivered 12 fps, not 24).
    // A counter rather than a divided accumulator so the cadence is exact for
    // every divisor, and checked before applyMod so a locked-out refresh does
    // no work at all — modulation therefore steps once per rendered frame and
    // slows with the lock, like everything else the sim clocks.
    this.glass.tick(time / 1000)
    const lockSel = Math.round(this.controls.frameLock)
    // Floored at 1, and this is the line that would spin — the same guard, for
    // the same reason, that `wrap` in gpu/videopump.ts puts on an empty region.
    // A divisor of 0 makes `lockPhase % lockDiv` NaN, so the `!== 0` below is
    // true on every refresh and nothing is ever rendered: a picture frozen on
    // frame 0, which is the signature docs/adr/0004 spends its length teaching
    // people to read as a lost rendering step rather than as a bug here.
    // `?set=` cannot reach it any more (ui/urlParams.ts clamps), but
    // `setControl` is on the public engine API that the harnesses drive, and a
    // control that stops the app is worth being unable to express at all.
    const lockDiv = Math.max(
      1,
      lockSel === LOCK_AUTO ? this.autoLock.tick(this.now()) : 1 + lockSel,
    )
    this.lockDivLive = lockDiv
    this.lockPhase = (this.lockPhase + 1) % lockDiv
    if (this.lockPhase !== 0) return false
    this.advanceGlide()
    // Its cut lands a new board, so it steps before any layer saves a value to
    // put back at the end of the frame.
    const fault = this.fault.step()
    this.trackKnob = this.controls.trackPos
    // Ahead of the bay, so a kick moves what it is patched to in the frame that
    // hears it.
    this.audioState.hear(
      this.virtualFps === null ? this.glass.draw() : undefined,
      this.sinceDrawn(time),
    )
    const restoreMod = this.applyMod()
    // After the bay, and restored before it: the stab saves values the mod has
    // already written, so handing the board back has to unwind in that order or
    // the resting look ends up holding one frame of modulation.
    const restoreStab = this.applyStab()
    // Outermost, and that is the whole of why it is here rather than beside the
    // bay. A transition is what hides a cut, so it has to land on every frame it
    // covers — including the clean ones a stab gate is holding at stock, which
    // is the one layer that would otherwise swallow it.
    // Under the fault, over the stab — see applyClip.
    const restoreShot = this.applyShot()
    const restoreClip = this.applyClip()
    const restoreFault = this.applyFault(fault)
    try {
      this.simAcc = Math.min(this.simAcc + this.controls.timeScale, 1)
      if (this.simAcc >= 1) {
        this.simAcc -= 1
        this.renderFrame()
      } else {
        this.presentHeld()
        if (this.virtualFps !== null) this.heldFrames++
      }
    } finally {
      restoreFault()
      restoreClip()
      restoreShot()
      restoreStab()
      restoreMod()
    }
    return true
  }

  private presentPass(enc: GPUCommandEncoder): void {
    const rp = enc.beginRenderPass({
      colorAttachments: [
        {
          view: this.gpu.context.getCurrentTexture().createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
        },
      ],
    })
    rp.setPipeline(this.presentPl)
    rp.setBindGroup(0, this.presentBg)
    rp.draw(3)
    rp.end()
  }

  // A take started on a held picture gets its first frame here. The recorder
  // holds that frame until the picture moves.
  private presentHeld(): void {
    const enc = this.gpu.device.createCommandEncoder()
    this.presentPass(enc)
    this.copyToCanvas(enc, this.gpu.context.getCurrentTexture())
    const grab =
      this.frameRead?.started === false
        ? this.frameRead.copy(enc, this.gpu.context.getCurrentTexture())
        : null
    this.gpu.device.queue.submit([enc.finish()])
    if (grab !== null) this.frameRead?.flush(grab, performance.now())
  }

  private renderFrame(): void {
    const d = this.gpu.device
    this.pump.setTransport(this.controls.shuttleX, this.controls.bShuttleX)
    this.pump.pump(
      this.sources,
      this.controls.aPause > 0,
      this.controls.bPause > 0,
    )
    if (this.frame % 30 === 0 && this.debug) {
      console.log('DEBUG frame', this.frame, {
        ...this.pump.info(),
        stagedPixelA: this.sources.stagedPixelA,
      })
    }
    if (this.filtersDirty) this.rebuildFilters()
    const c = this.controls
    this.store = this.frameStore.step(
      c,
      this.sources.bEnabled,
      this.frame,
      this.sources.pending || this.pump.seeking(),
    )
    this.advancePhases(c)
    this.advanceShuttle(c)
    if (c.aPause === 0) this.tapeFrame.a += 1
    if (c.bPause === 0) this.tapeFrame.b += 1
    this.advanceImpulseTrain(c.impulseHz)
    const mixU = this.mixState.update({
      aPause: c.aPause,
      bLineHz: c.bLineHz,
      bDetuneHz: c.bDetuneHz,
      bRollLps: c.bRollLps,
      bHPosUs: c.bHPosUs,
      bVPosLines: c.bVPosLines,
      bPause: c.bPause,
      bWanderUs: c.bWanderUs,
      bOff: !bWaveOn(c, this.sources.bEnabled),
      wipePos: c.wipePos,
      wipeRateHz: c.wipeRate,
    })
    this.stepOsd(c)
    this.kickServo(c)
    this.track = this.servo.update({
      target: c.trackPos,
      amt: c.trackAmt,
      hunt: c.trackHunt,
      kick: c.trackKick,
    })
    if (
      this.mask.step({
        field: c.magField,
        x: c.magX,
        y: c.magY,
        reach: c.magReach,
        side: c.magSide,
        hold: c.magHold,
        degauss: c.degauss,
      })
    )
      d.queue.writeBuffer(this.maskBuf, 0, this.mask.cells)
    this.holdTape(c.looseOn !== 0)
    this.looseRan = this.looseRun.step(c.looseOn !== 0, this.frame)
    this.looseSlip = this.slipClock.step(c.looseSlip !== 0, this.audioState.hit)
    this.tripRan = this.tripRun.step(c.tripOn !== 0, this.frame)
    const vals = Object.assign(
      Object.assign(
        this.uniformValues(),
        mixU,
        this.rfState.update(
          this.frame,
          c.rfCochannelKHz,
          c.rfCochannelDriftKHz,
        ),
      ),
      this.captionState.update({ vbi: c.vbi }),
      this.synthState.update({
        synthAHz: c.synthAHz,
        synthBHz: c.synthBHz,
        synthDriftPct: c.synthDriftPct,
        synthJitterUs: c.synthJitterUs,
      }),
    )
    if (c.mixPot > 0) {
      const wiper = this.potHands.mix.update(c.mixPotPos, c.mixPotHand, 1 / 60)
      vals.mixPotTravel = wiper.travel
      vals.mixPotSpeed = wiper.speed
    }
    vals.bKeyFill = this.store.fill
    vals.bKeyFillFlip = this.store.flip ? 1 : 0
    vals.cfbFlip = this.store.loopFlip ? 1 : 0
    vals.bKeyFeed = this.bFeedOn() ? 1 : 0
    vals.cgBus = this.store.cgBus
    vals.cgFlip = this.store.cgFlip ? 1 : 0
    packParams(vals, this.paramScratch)
    d.queue.writeBuffer(this.paramsBuf, 0, this.paramScratch)
    if (this.aFeedOn()) this.packFeed('a', vals, this.feedParamsA, mixU.decks.a)
    if (this.bFeedOn())
      this.packFeed('b', vals, this.feedParamsB, feedDeck(c, 'b', mixU.decks.b))
    const lineControls: LineStateControls = {
      tbJitterNs: c.tbJitterNs,
      tbWowNs: c.tbWowNs,
      tbStickNs: c.tbStickNs,
      underJitterDeg: c.underJitterDeg,
      headSwitchShiftUs: c.headSwitchShiftUs,
      trackAmt: this.track.amt,
      trackPos: this.track.pos,
      shuttleBars: this.busCrossings().bars,
      shuttlePhase: this.crossings.a.phase,
    }
    d.queue.writeBuffer(
      this.lineParamsBuf,
      0,
      this.lineState.update(lineControls, this.frame),
    )
    // Unconditional: disconnect() zeroes AudioState's waveform, but skipping
    // the upload while the input is off leaves the last frame's samples in
    // audioBuf, and audioBend/audioHue go on reading them — a bend and a hue
    // shift frozen into the picture after the audio is gone.
    const audio = this.audioState.update(c.audioGain)
    d.queue.writeBuffer(this.audioBuf, 0, audio)
    d.queue.writeBuffer(
      this.synthLineBuf,
      0,
      this.synthState.audioLines(audio, c.synthAudioFm),
    )
    // Each extra dub generation is an independent playback pass: its own gen
    // seed (decorrelating noise and dropouts) and a fresh time-base/phase
    // walk, staged now and copied over the live buffers between generations.
    const gens = dubGenerations(c.dubGens)
    const dv = new DataView(this.paramScratch)
    // Slot 0 is this frame's own params, staged so the loop below can put them
    // back before the receiver runs (see the restore after it).
    if (gens > 1) d.queue.writeBuffer(this.genParamsBuf, 0, this.paramScratch)
    for (let g = 1; g < gens; g++) {
      dv.setUint32(GEN_OFFSET, g, true)
      d.queue.writeBuffer(this.genParamsBuf, g * PARAM_BYTES, this.paramScratch)
      d.queue.writeBuffer(
        this.genLineParamsBuf,
        g * LINE_PARAM_BYTES,
        this.lineState.update(lineControls, this.frame),
      )
    }

    const enc = d.createCommandEncoder()
    const run = (p: Pass) => {
      if (live(p)) {
        const cp = enc.beginComputePass()
        cp.setPipeline(p.pl)
        cp.setBindGroup(0, p.bg)
        cp.dispatchWorkgroups(p.x, p.y)
        cp.end()
      }
    }
    // Fresh video frames on the direct path, imported and blitted before
    // compose reads the slot textures. Imported here, inside the frame that
    // submits them, because an external texture expires with the task that
    // imported it — the pump only parked the elements.
    const ext = this.sources.takePendingExt()
    if (ext.a !== null && this.blitFitPl !== null) {
      const [w, h] = this.sources.sizeA
      this.blitExt(enc, this.blitFitPl, ext.a, this.sources.viewA(), w, h)
    }
    if (ext.b !== null && this.blitCropPl !== null)
      this.blitExt(
        enc,
        this.blitCropPl,
        ext.b,
        this.sources.viewB(),
        ACTIVE_WIDTH,
        ACTIVE_HEIGHT,
      )
    const boxed = this.boxesOnA(enc)
    if (boxed !== null || this.boxShown)
      this.composePass.bg = this.makeComposeBg(boxed ?? undefined)
    this.boxShown = boxed !== null
    // An engaged feed sits between its encoder and the buffer downstream
    // passes read, so the encoder detours through the compB scratch.
    this.encodeCompositePass.bg =
      this.encodeCompositeBgs[this.aFeedOn() ? 1 : 0]
    this.encodeCompositeBPass.bg =
      this.encodeCompositeBBgs[this.bFeedOn() ? 1 : 0]
    const tubeOn = vals.fbLag > 0 || vals.fbComet > 0 || vals.fbStick > 0
    if (this.tubeCharged && !tubeOn) enc.clearBuffer(this.targetBuf)
    this.tubeCharged = tubeOn
    for (const p of this.prePasses) {
      // Program as the mixer had it — after the switcher's own boxes, before
      // the loop crossfades over the top of them. Two things in the loop read
      // it: the keyer's external key input, and the Y/C recombiner, which
      // takes whichever wire the return is not carrying from the live picture.
      if (
        p === this.fbCompositePass &&
        live(p) &&
        ((c.cfbKey !== 0 && c.cfbKeyExt > 0) || c.cfbReturn > 0)
      ) {
        enc.copyBufferToBuffer(this.compA, 0, this.progSnap, 0, N * 4)
      }
      run(p)
    }
    for (let g = 0; g < gens; g++) {
      if (g > 0) {
        enc.copyBufferToBuffer(
          this.genParamsBuf,
          g * PARAM_BYTES,
          this.paramsBuf,
          0,
          PARAM_BYTES,
        )
        enc.copyBufferToBuffer(
          this.genLineParamsBuf,
          g * LINE_PARAM_BYTES,
          this.lineParamsBuf,
          0,
          LINE_PARAM_BYTES,
        )
      }
      for (const p of this.loopPasses) run(p)
    }
    // Put the frame's own params back. The loop above leaves `paramsBuf` holding
    // the LAST generation's copy, so every pass below would read gen = gens-1 —
    // harmless only for as long as nothing down here touches `P.gen`, which is
    // not an invariant anyone reading `decode` could be expected to know. The
    // receiver is not a tape generation; give it the frame it is decoding.
    if (gens > 1) {
      enc.copyBufferToBuffer(
        this.genParamsBuf,
        0,
        this.paramsBuf,
        0,
        PARAM_BYTES,
      )
    }
    this.decodePass.bg = this.decodeBgs[this.phosphorSide]
    this.deskPass.bg = this.deskBgs[this.phosphorSide]
    // A mixer patched back in starts with its capacitors settled and its pedal
    // silent, whatever it was holding when it came out.
    if (this.deskPatched && c.deskOn === 0)
      for (const b of [this.deskSlowBuf, ...this.deskEchoBufs])
        enc.clearBuffer(b)
    this.deskPatched = c.deskOn !== 0
    for (const p of this.postPasses) {
      if (p === this.storePrevPass && this.store.records && c.cfbTrail > 0) {
        enc.copyBufferToBuffer(this.compPrev, 0, this.prevSnap, 0, N * 4)
      }
      if (
        (this.readsCopy.has(p) ||
          p === this.cablePass ||
          p === this.deskSlowPass ||
          p === this.dishPass) &&
        live(p)
      ) {
        enc.copyBufferToBuffer(this.compA, 0, this.compB, 0, N * 4)
      }
      run(p)
    }
    const buzz = this.listening()
    if (buzz) this.buzzRead.copy(enc, this.buzzBuf)

    this.presentPass(enc)
    const presented = this.gpu.context.getCurrentTexture()
    this.copyToCanvas(enc, presented)
    const grab = this.frameRead?.copy(enc, presented) ?? null
    const cam = this.cameraRead?.copy(enc, presented) ?? null

    if (this.frame < 3) {
      d.pushErrorScope('validation')
      d.pushErrorScope('internal')
    }
    d.queue.submit([enc.finish()])
    this.phosphorSide = this.phosphorSide === 0 ? 1 : 0
    if (grab !== null) this.frameRead?.flush(grab, performance.now())
    if (cam !== null) this.cameraRead?.flush(cam, performance.now())
    // After the submit that carries the copy, and never awaited: the map lands
    // a frame or two from now and the audio ring is built to glide over the
    // gap. The drive is read again on arrival rather than captured above, so
    // letting go of the slider stops the sound on the next frame instead of
    // playing out whatever was already in flight.
    if (buzz)
      this.buzzRead.flush(tap =>
        this.audioState.pushBuzz(tap, this.buzzDrive(), this.crackle()),
      )
    if (this.frame < 3) {
      const f = this.frame
      // A device dropped mid-frame rejects these, and has nothing to report.
      void d
        .popErrorScope()
        .then(e => e && console.error(`frame ${f} internal:`, e.message))
        .catch(NOOP)
      void d
        .popErrorScope()
        .then(e => e && console.error(`frame ${f} validation:`, e.message))
        .catch(NOOP)
    }
    if (this.debug) {
      if (this.frame < 3) console.log('DEBUG rendered frame', this.frame)
      if (this.frame === 1) void this.debugReadback()
    }
    this.frame += 1
  }

  // What compose reads in place of slot A's picture this frame: a frame from the
  // ring, and that picture through whichever boxes are doing something. Null
  // leaves it on the slot.
  private boxesOnA(enc: GPUCommandEncoder): GPUTextureView | null {
    const c = this.controls
    const now = this.now()
    const { device } = this.gpu
    const samp = this.linearSamp
    if (c.burstLoop > 0) {
      this.armRewind()
      this.burst ??= new ColourBurst(device, samp)
    }

    let shown: GPUTextureView | null = null
    const src = () => shown ?? this.sources.viewA()
    if (this.ring !== null) {
      const [w, h] = this.sources.sizeA
      shown = this.ring.step(enc, this.sources.viewA(), w, h, now)
    }
    if (this.burst !== null && this.ring !== null) {
      this.subject ??= new SubjectKey(device, samp)
      this.subject.step(enc, src())
      const key = this.subject.buf
      shown =
        this.burst.step(
          enc,
          src(),
          key,
          this.ring,
          now,
          this.frame,
          this.sources.srcAspect,
          {
            loop: c.burstLoop,
            frames: c.burstFrames,
            reach: c.burstReach,
            turnDeg: c.burstTurnDeg,
            hueHz: c.burstHueHz,
            lifeS: c.burstLifeS,
            key: c.burstKey,
            grain: c.burstGrain,
            detail: c.burstDetail,
          },
        ) ?? shown
    }
    return shown
  }

  private async debugReadback(): Promise<void> {
    const d = this.gpu.device
    const read = d.createBuffer({
      size: N * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    })
    const enc = d.createCommandEncoder()
    enc.copyBufferToBuffer(this.compA, 0, read, 0, N * 4)
    d.queue.submit([enc.finish()])
    await read.mapAsync(GPUMapMode.READ)
    const a = new Float32Array(read.getMappedRange())
    let min = Infinity
    let max = -Infinity
    for (const v of a) {
      min = Math.min(min, v)
      max = Math.max(max, v)
    }
    const midRow = 200
    const line = Array.from(
      a.slice(midRow * SAMPLES_PER_LINE, midRow * SAMPLES_PER_LINE + 200),
    ).map(v => Math.round(v))
    console.log(
      'DEBUG compA',
      JSON.stringify({ min, max, line200first200: line }),
    )
    read.unmap()
    read.destroy()
  }
}
