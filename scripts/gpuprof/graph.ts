// The signal path's compute graph, stood up headless: the same buffers, the
// same shaders with the same prelude, the same per-frame CPU state, bound by
// the names each shader declares (core/gpu/reflect.ts) rather than by
// position. pipeline.ts remains the authority on the app's graph; this mirrors
// it closely enough to time and to read back, and a binding the shader names
// that this file does not supply throws at construction.

import { DEFAULT_CONTROLS } from '../../src/core/controls'
import { buildCaptionRom, CC_BUF_LEN } from '../../src/core/gpu/captionrom'
import {
  aFeedOn,
  bFeedOn,
  bChainOn,
  bOn,
  busShuttle,
  bWaveOn,
  FEEDS,
  feedDeck,
  feedShuttle,
} from '../../src/core/gpu/feedgates'
import { designFilterBank } from '../../src/core/gpu/filterbank'
import { buildOsdRom } from '../../src/core/gpu/osdfont'
import {
  GEN_OFFSET,
  packParams,
  PARAM_BYTES,
  PRELUDE,
  TILE_WG,
} from '../../src/core/gpu/prelude'
import { reflectBindings } from '../../src/core/gpu/reflect'
import {
  dubGenerations,
  loRadPerSample,
  MAX_GENS,
  uniformValues,
} from '../../src/core/gpu/uniforms'
import { wrap } from '../../src/core/math'
import { rngFor } from '../../src/core/rng'
import { Capstan } from '../../src/core/signal/capstan'
import { CaptionState } from '../../src/core/signal/captionstate'
import {
  ACTIVE_HEIGHT,
  ACTIVE_WIDTH,
  LINES,
  SAMPLE_RATE,
  SAMPLES_PER_LINE,
} from '../../src/core/signal/constants'
import { FILTER_STRIDE, NUM_SECTIONS } from '../../src/core/signal/filters'
import { LineState } from '../../src/core/signal/linestate'
import { MASK_H, MASK_W } from '../../src/core/signal/magnet.ts'
import { MixState } from '../../src/core/signal/mixstate'
import { valueNoise } from '../../src/core/signal/noise'
import { OSD_IDLE } from '../../src/core/signal/osdstate'
import { RfState } from '../../src/core/signal/rfstate'
import { seriesCapHold } from '../../src/core/signal/seriescap'
import { TrackingServo } from '../../src/core/signal/servo'
import { StrobeGate } from '../../src/core/signal/strobe'
import { SynthState } from '../../src/core/signal/synthstate'

import type { Controls } from '../../src/core/controls'
import type { FeedSource } from '../../src/core/gpu/feedgates'
import type { ParamName } from '../../src/core/gpu/prelude'
import type { LineStateControls } from '../../src/core/signal/linestate'
import type { DeckPause } from '../../src/core/signal/mixstate'

const N = SAMPLES_PER_LINE * LINES
const LINE_PARAM_BYTES = LINES * 32

type Res = GPUBuffer | GPUTextureView | GPUSampler

export interface PassDef {
  label: string
  shader: string
  variants: Record<string, Record<string, Res>>
  pick?: () => string
  dispatch: readonly [number, number]
  when?: () => boolean
}

interface Pass {
  label: string
  pl: GPUComputePipeline
  bgs: Record<string, GPUBindGroup>
  pick: () => string
  x: number
  y: number
  when?: () => boolean
}

export interface GraphOptions {
  controls: Controls
  bEnabled: boolean
  dbgView?: number
  // GPU-generated source A instead of the uploaded texture: 0 texture,
  // 1 TV static, 2 VHS blank-tape static. The published demos are mostly built
  // on these rather than on a picture, so a harness that only ever renders a
  // texture is not rendering the thing being judged.
  srcNoise?: number
  srcNoiseB?: number
  sourceA: Uint8Array<ArrayBuffer>
  sourceB: Uint8Array<ArrayBuffer>
}

const shaderDir = new URL('../../src/core/gpu/shaders/', import.meta.url)

async function loadShader(name: string): Promise<string> {
  return await Deno.readTextFile(new URL(`${name}.wgsl`, shaderDir))
}

export class Graph {
  readonly passes: Pass[] = []
  readonly device: GPUDevice
  readonly c: Controls
  frame = 0

  readonly compA: GPUBuffer
  // Source A's texture, so a caller can move the picture between frames. A
  // loop over a frozen frame converges and stops, which makes every feedback
  // look score as though it does nothing.
  readonly srcTexA: GPUTexture
  readonly outTex: GPUTexture
  readonly faceTex: GPUTexture
  readonly timingBuf: GPUBuffer
  // Per line: (sync edge or -1000 if the separator found none, tip depth,
  // beam load, broad-pulse flag). Read by a harness asking how much of the
  // raster still has a line start on it.
  readonly syncMeasureBuf: GPUBuffer
  private readonly progSnap: GPUBuffer
  private readonly compPrev: GPUBuffer
  private readonly prevSnap: GPUBuffer
  private readonly compB: GPUBuffer
  private readonly paramsBuf: GPUBuffer
  private readonly genParamsBuf: GPUBuffer
  private readonly genLineParamsBuf: GPUBuffer
  private readonly feedParamsA: GPUBuffer
  private readonly feedParamsB: GPUBuffer
  private readonly lineParamsBuf: GPUBuffer
  private readonly filterBuf: GPUBuffer
  private readonly audioBuf: GPUBuffer
  private readonly synthLineBuf: GPUBuffer
  private readonly maskBuf: GPUBuffer
  private readonly paramScratch = new ArrayBuffer(PARAM_BYTES)
  private readonly feedScratch = new ArrayBuffer(PARAM_BYTES)

  private readonly rand = rngFor(1)
  private readonly lineState = new LineState(this.rand)
  private readonly mixState = new MixState(this.rand)
  private readonly rfState = new RfState()
  private readonly synthState = new SynthState()
  private readonly strobeGate = new StrobeGate()
  // The tracking servo the app runs (signal/servo.ts). Not an ornament here:
  // `uniformValues` reads `flagUs` off it, and leaving the three fields out
  // packed `syncBend` as NaN — which walks into the PLL at the top of active
  // video, makes every `timing[row]` NaN, and decodes the whole frame black.
  private readonly servo = new TrackingServo(this.rand)
  private scPhase = 0
  private cfbCarrierPhase = 0
  // The two characters line 21 carries this frame. Without it `ccChar0/1`
  // reach the uniform as NaN, and line 21 is inside the raster the whole
  // measurement is taken over.
  private readonly captionState = new CaptionState()
  private readonly capstans = { a: new Capstan(), b: new Capstan() }
  private crossings = {
    a: { bars: 0, phase: 0, stepped: false },
    b: { bars: 0, phase: 0, stepped: false },
  }
  private tapeFrame = { a: 0, b: 0 }
  private impulseTrainPos = 0
  private impulseTrainStep = 0
  private readonly bEnabled: boolean
  private readonly dbgView: number
  private readonly srcNoise: number
  private readonly srcNoiseB: number

  private prePasses: Pass[] = []
  private loopPasses: Pass[] = []
  private postPasses: Pass[] = []

  private constructor(device: GPUDevice, opts: GraphOptions) {
    this.device = device
    this.c = opts.controls
    this.bEnabled = opts.bEnabled
    this.dbgView = opts.dbgView ?? 0
    this.srcNoise = opts.srcNoise ?? 0
    this.srcNoiseB = opts.srcNoiseB ?? 0
    const d = device
    const uniform = () =>
      d.createBuffer({
        size: PARAM_BYTES,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })
    const storage = (size: number, extra = 0) =>
      d.createBuffer({
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | extra,
      })
    this.paramsBuf = uniform()
    this.feedParamsA = uniform()
    this.feedParamsB = uniform()
    this.genParamsBuf = d.createBuffer({
      size: MAX_GENS * PARAM_BYTES,
      usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    })
    this.genLineParamsBuf = d.createBuffer({
      size: MAX_GENS * LINE_PARAM_BYTES,
      usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    })
    this.filterBuf = storage(NUM_SECTIONS * FILTER_STRIDE * 4)
    this.lineParamsBuf = storage(LINE_PARAM_BYTES)
    this.audioBuf = storage(LINES * 4)
    this.synthLineBuf = storage(LINES * 8)
    this.maskBuf = storage(MASK_W * MASK_H * 8)
    this.compA = storage(N * 4, GPUBufferUsage.COPY_SRC)
    const uvfBBuf = storage(N * 8)
    const compB = storage(N * 4)
    const feedDeckBuf = storage(N * 4)
    this.compB = compB
    const bCompBuf = storage(N * 4)
    const compPrev = storage(N * 4, GPUBufferUsage.COPY_SRC)
    this.compPrev = compPrev
    // The store as it stood before storePrev rewrites it, which the trail
    // keyer compares against. Copied in `encode` the way the app does.
    const prevSnap = storage(N * 4)
    this.prevSnap = prevSnap
    // Program as the mixer had it, which two things in the loop read: the
    // keyer's external key input and the Y/C recombiner. Filled by a copy in
    // `encode` on the frames either is patched in, exactly as the app does it.
    const progSnap = storage(N * 4, GPUBufferUsage.COPY_DST)
    this.progSnap = progSnap
    const chromaBuf = storage(N * 4)
    const underBuf = storage(N * 4)
    const lineInfoBuf = storage(LINES * 16)
    // The same length as pipeline.ts: the last slot is SAG_MEAN in the
    // prelude. A buffer short of a slot drops that write silently, and the
    // stage that reads it does nothing here and everything in the app.
    const timingBuf = storage((LINES * 2 + 17) * 4, GPUBufferUsage.COPY_SRC)
    this.timingBuf = timingBuf
    const syncMeasureBuf = storage(LINES * 32, GPUBufferUsage.COPY_SRC)
    this.syncMeasureBuf = syncMeasureBuf
    // The caption decoder's font ROM and page RAM (captionrom.ts), which
    // `decode` reads whether or not a caption is switched on.
    const ccBuf = storage(CC_BUF_LEN * 4)
    d.queue.writeBuffer(ccBuf, 0, buildCaptionRom())
    const osdRom = buildOsdRom()
    const osdRomBuf = storage(osdRom.byteLength)
    d.queue.writeBuffer(osdRomBuf, 0, osdRom)
    const osdEdgeBuf = storage(LINES * 4)
    const buzzBuf = storage(LINES * 16, GPUBufferUsage.COPY_SRC)
    const persist = [
      storage(ACTIVE_WIDTH * ACTIVE_HEIGHT * 8),
      storage(ACTIVE_WIDTH * ACTIVE_HEIGHT * 8),
    ]
    // The feedback camera's pickup-tube target, packed like the phosphor.
    const tube = storage(ACTIVE_WIDTH * ACTIVE_HEIGHT * 8)
    const tex = (viewFormats: GPUTextureFormat[] = []) =>
      d.createTexture({
        size: [ACTIVE_WIDTH, ACTIVE_HEIGHT],
        format: 'rgba8unorm',
        viewFormats,
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.STORAGE_BINDING |
          GPUTextureUsage.COPY_SRC |
          GPUTextureUsage.COPY_DST,
      })
    const srcTexA = tex()
    this.srcTexA = srcTexA
    const srcTexB = tex()
    const inputTex = tex()
    this.outTex = tex(['rgba8unorm-srgb'])
    const faceTex = tex(['rgba8unorm-srgb'])
    this.faceTex = faceTex
    // The screen holds light as sRGB bytes (docs/adr/0014); the passes that
    // sample it read through this view.
    const lightView = (t: GPUTexture) =>
      t.createView({
        format: 'rgba8unorm-srgb',
        usage: GPUTextureUsage.TEXTURE_BINDING,
      })
    const grainTex = d.createTexture({
      size: [ACTIVE_WIDTH, ACTIVE_HEIGHT],
      format: 'r32float',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
    })
    const samp = d.createSampler({ magFilter: 'linear', minFilter: 'linear' })
    const upload = (t: GPUTexture, px: Uint8Array<ArrayBuffer>) =>
      d.queue.writeTexture(
        { texture: t },
        px,
        { bytesPerRow: ACTIVE_WIDTH * 4 },
        [ACTIVE_WIDTH, ACTIVE_HEIGHT],
      )
    upload(srcTexA, opts.sourceA)
    upload(srcTexB, opts.sourceB)
    d.queue.writeBuffer(this.filterBuf, 0, designFilterBank(this.c))
    d.queue.writeBuffer(this.audioBuf, 0, new Float32Array(LINES))
    d.queue.writeBuffer(this.synthLineBuf, 0, new Float32Array(LINES * 2))

    const c = this.c
    const perLine = [Math.ceil(SAMPLES_PER_LINE / 64), LINES] as const
    const perLineW = [Math.ceil(SAMPLES_PER_LINE / 2 / 64), LINES] as const
    const perPixel = [Math.ceil(ACTIVE_WIDTH / 64), ACTIVE_HEIGHT] as const
    const perLineT = [Math.ceil(SAMPLES_PER_LINE / TILE_WG), LINES] as const
    const perPixelT = [
      Math.ceil(ACTIVE_WIDTH / TILE_WG),
      ACTIVE_HEIGHT,
    ] as const
    const perTile = [
      Math.ceil(ACTIVE_WIDTH / 8),
      Math.ceil(ACTIVE_HEIGHT / 8),
    ] as const
    const perRow = [Math.ceil(LINES / 64), 1] as const
    const bChain = () => bChainOn(c, this.bEnabled)
    const bMixOn = () => bOn(c, this.bEnabled)
    const P = this.paramsBuf
    const filters = this.filterBuf
    const lineParams = this.lineParamsBuf
    const audio = this.audioBuf
    const one = (res: Record<string, Res>) => ({ main: res })

    this.setup = [
      {
        label: 'grainBake',
        shader: 'grain_bake',
        variants: one({ grainTex: grainTex.createView() }),
        dispatch: perTile,
      },
    ]
    this.pre = [
      {
        label: 'compose',
        shader: 'compose',
        variants: one({
          P,
          srcTex: srcTexA.createView(),
          prevTex: lightView(faceTex),
          samp,
          inputTex: inputTex.createView(),
          timing: timingBuf,
          tube,
          synthLine: this.synthLineBuf,
        }),
        dispatch: perTile,
      },
      {
        label: 'encodeComposite',
        shader: 'encode_composite',
        variants: {
          main: {
            P,
            filters,
            inputTex: inputTex.createView(),
            comp: this.compA,
          },
          feed: { P, filters, inputTex: inputTex.createView(), comp: compB },
        },
        pick: () => (aFeedOn(c, this.bEnabled) ? 'feed' : 'main'),
        dispatch: perLineT,
      },
      {
        label: 'deckA',
        shader: 'feed_deck',
        variants: one({
          P: this.feedParamsA,
          src: compB,
          dst: feedDeckBuf,
          synthLine: this.synthLineBuf,
          other: bCompBuf,
        }),
        dispatch: perLineT,
        when: () => aFeedOn(c, this.bEnabled),
      },
      {
        label: 'feedA',
        shader: 'feed_cable',
        variants: one({
          P: this.feedParamsA,
          deck: feedDeckBuf,
          dst: this.compA,
          filters,
        }),
        dispatch: perLineT,
        when: () => aFeedOn(c, this.bEnabled),
      },
      {
        label: 'composeB',
        shader: 'compose_b',
        variants: one({
          P,
          srcTexB: srcTexB.createView(),
          synthLine: this.synthLineBuf,
        }),
        dispatch: perTile,
        when: () => false,
      },
      {
        label: 'encodeChromaB',
        shader: 'encode_chroma_b',
        variants: one({
          P,
          filters,
          inputTex: srcTexB.createView(),
          uvfB: uvfBBuf,
        }),
        dispatch: perPixelT,
        when: bChain,
      },
      {
        label: 'encodeCompositeB',
        shader: 'encode_composite_b',
        variants: {
          main: {
            P,
            inputTex: srcTexB.createView(),
            uvfB: uvfBBuf,
            outB: bCompBuf,
          },
          feed: {
            P,
            inputTex: srcTexB.createView(),
            uvfB: uvfBBuf,
            outB: compB,
          },
        },
        pick: () => (bFeedOn(c, this.bEnabled) ? 'feed' : 'main'),
        dispatch: perLine,
        when: () => bWaveOn(c, this.bEnabled),
      },
      {
        label: 'deckB',
        shader: 'feed_deck',
        variants: one({
          P: this.feedParamsB,
          src: compB,
          dst: feedDeckBuf,
          synthLine: this.synthLineBuf,
          other: this.compA,
        }),
        dispatch: perLineT,
        when: () => bFeedOn(c, this.bEnabled),
      },
      {
        label: 'feedB',
        shader: 'feed_cable',
        variants: one({
          P: this.feedParamsB,
          deck: feedDeckBuf,
          dst: bCompBuf,
          filters,
        }),
        dispatch: perLineT,
        when: () => bFeedOn(c, this.bEnabled),
      },
      {
        label: 'mixB',
        shader: 'mix_b',
        variants: one({
          P,
          inputTexB: srcTexB.createView(),
          uvfB: uvfBBuf,
          comp: this.compA,
          bComp: bCompBuf,
          loopBus: compPrev,
          audio,
        }),
        dispatch: perLine,
        when: bMixOn,
      },
      {
        label: 'fbComposite',
        shader: 'fb_composite',
        variants: one({ P, prev: compPrev, comp: this.compA, prog: progSnap }),
        dispatch: perLine,
        when: () => c.cfbMix !== 0,
      },
    ]
    this.loop = [
      {
        label: 'chromaExtract',
        shader: 'chroma_extract',
        variants: one({ filters, comp: this.compA, chroma: chromaBuf }),
        dispatch: perLineT,
      },
      {
        label: 'underDown',
        shader: 'under_down',
        variants: one({
          filters,
          chroma: chromaBuf,
          lineParams,
          under: underBuf,
        }),
        dispatch: perLineT,
        when: () => c.colorUnderMix > 0,
      },
      {
        label: 'channel',
        shader: 'channel',
        variants: one({
          P,
          filters,
          comp: this.compA,
          chroma: chromaBuf,
          under: underBuf,
          lineParams,
          outBuf: compB,
          audio,
          bComp: bCompBuf,
        }),
        dispatch: perLineT,
      },
      {
        label: 'timebase',
        shader: 'timebase',
        variants: one({ lineParams, src: compB, dst: this.compA }),
        dispatch: perLine,
      },
    ]
    this.post = [
      {
        label: 'osdSync',
        shader: 'osd_sync',
        variants: one({ P, comp: this.compA, edges: osdEdgeBuf }),
        dispatch: [1, LINES],
        when: () => c.osd > 0 && c.osdBlueS === 0,
      },
      {
        label: 'osd',
        shader: 'osd',
        variants: one({
          P,
          comp: this.compA,
          rom: osdRomBuf,
          edges: osdEdgeBuf,
        }),
        dispatch: [1, LINES],
        when: () => c.osd > 0,
      },
      {
        label: 'enhancer',
        shader: 'enhancer',
        variants: one({ P, comp: this.compA }),
        dispatch: perRow,
        when: () =>
          c.enhClampUs !== 0 ||
          c.enhDroopUs > 0 ||
          (c.enhPeakMHz > 0 && c.enhPeakBoost > 0) ||
          c.enhSync > 0 ||
          c.enhLoopGain > 0,
      },
      {
        label: 'cable',
        shader: 'cable',
        variants: one({ P, src: compB, dst: this.compA }),
        dispatch: perLine,
        when: () =>
          c.polarityFlip !== 0 ||
          c.termination !== 0 ||
          (c.connectorGlitch > 0 && c.connectorMode < 2.5),
      },
      {
        label: 'buzzTap',
        shader: 'buzz_tap',
        variants: one({ P, comp: this.compA, buzz: buzzBuf }),
        dispatch: perRow,
        when: () => this.buzzDrive() > 0 || c.impulseRate > 0,
      },
      {
        label: 'syncMeasure',
        shader: 'sync_measure',
        variants: one({
          P,
          comp: this.compA,
          timing: timingBuf,
          measure: syncMeasureBuf,
        }),
        dispatch: [1, LINES] as const,
      },
      {
        label: 'sync',
        shader: 'sync',
        variants: one({ P, measure: syncMeasureBuf, timing: timingBuf, audio }),
        dispatch: [1, 1],
      },
      {
        label: 'lineAnalyze',
        shader: 'line_analyze',
        variants: one({
          P,
          comp: this.compA,
          timing: timingBuf,
          lineInfo: lineInfoBuf,
        }),
        dispatch: perRow,
      },
      {
        label: 'decode',
        shader: 'decode',
        variants: {
          even: {
            P,
            filters,
            comp: this.compA,
            lineInfo: lineInfoBuf,
            timing: timingBuf,
            outTex: this.outTex.createView(),
            cc: ccBuf,
            held: persist[0],
            heldNext: persist[1],
            audio,
          },
          odd: {
            P,
            filters,
            comp: this.compA,
            lineInfo: lineInfoBuf,
            timing: timingBuf,
            outTex: this.outTex.createView(),
            cc: ccBuf,
            held: persist[1],
            heldNext: persist[0],
            audio,
          },
        },
        pick: () => (this.frame % 2 === 0 ? 'even' : 'odd'),
        dispatch: perPixelT,
      },
      {
        label: 'crtFace',
        shader: 'crt_face',
        variants: one({
          P,
          srcTex: lightView(this.outTex),
          samp,
          faceTex: faceTex.createView(),
          timing: timingBuf,
          grainTex: grainTex.createView(),
          maskField: this.maskBuf,
        }),
        dispatch: perTile,
      },
      {
        label: 'storePrev',
        shader: 'store_prev',
        variants: one({ P, comp: this.compA, prev: compPrev, held: prevSnap }),
        dispatch: perLine,
        when: () => {
          const period =
            c.cfbTrail > 0
              ? 2 * Math.ceil((c.cfbHold + 1) / 2)
              : Math.round(c.cfbHold) + 1
          return c.cfbMix !== 0 && this.frame % period === 0
        },
      },
    ]
  }

  private setup: PassDef[] = []
  private pre: PassDef[] = []
  private loop: PassDef[] = []
  private post: PassDef[] = []

  static async create(device: GPUDevice, opts: GraphOptions): Promise<Graph> {
    const g = new Graph(device, opts)
    const build = async (defs: PassDef[]): Promise<Pass[]> =>
      await Promise.all(defs.map(def => g.buildPass(def)))
    g.prePasses = await build(g.pre)
    g.loopPasses = await build(g.loop)
    g.postPasses = await build(g.post)
    g.passes.push(...g.prePasses, ...g.loopPasses, ...g.postPasses)
    const enc = device.createCommandEncoder()
    for (const p of await build(g.setup)) {
      const cp = enc.beginComputePass()
      cp.setPipeline(p.pl)
      cp.setBindGroup(0, p.bgs.main)
      cp.dispatchWorkgroups(p.x, p.y)
      cp.end()
    }
    device.queue.submit([enc.finish()])
    return g
  }

  private async buildPass(def: PassDef): Promise<Pass> {
    const d = this.device
    const src = await loadShader(def.shader)
    const module = d.createShaderModule({ code: PRELUDE + src })
    const info = await module.getCompilationInfo()
    for (const m of info.messages) {
      if (m.type === 'error')
        throw new Error(
          `${def.shader}.wgsl:${m.lineNum}:${m.linePos} ${m.message}`,
        )
    }
    const pl = d.createComputePipeline({
      layout: 'auto',
      compute: { module, entryPoint: 'main' },
    })
    const bindings = reflectBindings(src)
    const bgs: Record<string, GPUBindGroup> = {}
    for (const [key, res] of Object.entries(def.variants)) {
      const extra = Object.keys(res).filter(
        n => !bindings.some(b => b.name === n),
      )
      if (extra.length > 0)
        throw new Error(
          `${def.label}: ${def.shader}.wgsl declares no binding named ${extra.join(', ')}`,
        )
      bgs[key] = d.createBindGroup({
        layout: pl.getBindGroupLayout(0),
        entries: bindings.map(b => {
          const r = res[b.name]
          if (r === undefined)
            throw new Error(
              `${def.label}: ${def.shader}.wgsl binding ${b.name} not supplied`,
            )
          return {
            binding: b.binding,
            resource: r instanceof GPUBuffer ? { buffer: r } : r,
          }
        }),
      })
    }
    return {
      label: def.label,
      pl,
      bgs,
      pick: def.pick ?? (() => 'main'),
      x: def.dispatch[0],
      y: def.dispatch[1],
      when: def.when,
    }
  }

  // No sound-out gate here, unlike the app's copy: this profiles what a pass
  // costs when the controls ask for it, and a run that skipped buzzTap because
  // nobody was listening would report a number for a pass it never ran.
  private buzzDrive(): number {
    const c = this.c
    return Math.min(1.5, c.buzzLevel + 0.6 * Math.max(c.rfMistuneMHz, 0))
  }

  private packFeed(
    src: FeedSource,
    vals: Record<ParamName, number>,
    buf: GPUBuffer,
    deck: DeckPause,
  ): void {
    const c = this.c
    const f = FEEDS[src]
    packParams(
      {
        ...vals,
        gen: f.gen,
        srcFrame: this.tapeFrame[src],
        scramble: c[f.scramble],
        scrambleMode: c[f.scrambleMode],
        termination: c[f.termination],
        noiseSigma: c[f.noise],
        polarityFlip: c[f.polarity],
        humAmp: c[f.hum],
        connectorGlitch: c[f.connector],
        connectorMode: c[f.connectorMode],
        chromaPinOnly: c[f.chromaPin],
        seriesCap: seriesCapHold(c[f.seriesCap]),
        dropoutRate: c[f.dropoutRate],
        dropoutLen: c[f.dropoutLen] * 1e-6 * SAMPLE_RATE,
        headClog: c[f.headClog],
        bPause: deck.pause,
        bPauseBar: deck.bar,
        bShift0: deck.shift,
        bRowOff: deck.row,
        ...feedShuttle(c, src, this.crossings[src], this.bEnabled),
      },
      this.feedScratch,
    )
    this.device.queue.writeBuffer(buf, 0, this.feedScratch)
  }

  // The CPU half of one frame, mirroring Engine.renderFrame up to the encoder.
  private stage(): number {
    const c = this.c
    const d = this.device
    // Both detuned oscillators, the way Engine.advancePhases walks them. A
    // field of UniformEnv this graph does not supply reaches packParams as
    // undefined and lands in the uniform as NaN, which the composite then
    // spreads over the whole raster — a black frame with no error anywhere.
    this.scPhase =
      (this.scPhase + loRadPerSample(c.scDetuneKHz) * N) % (2 * Math.PI)
    this.cfbCarrierPhase =
      (this.cfbCarrierPhase + loRadPerSample(c.cfbCarrierKHz) * N) %
      (2 * Math.PI)
    this.crossings = {
      a: this.capstans.a.step(c.shuttleX),
      b: this.capstans.b.step(c.bShuttleX),
    }
    const bus = busShuttle(c, this.crossings.a, this.bEnabled)
    if (c.aPause === 0) this.tapeFrame.a += 1
    if (c.bPause === 0) this.tapeFrame.b += 1
    if (c.impulseHz <= 0) {
      this.impulseTrainStep = 0
    } else {
      const fEff =
        c.impulseHz * (1 + 0.25 * valueNoise((this.frame / 60) * 0.4, 3))
      this.impulseTrainStep = SAMPLE_RATE / fEff
      this.impulseTrainPos = wrap(
        this.impulseTrainPos - N,
        this.impulseTrainStep,
      )
    }
    const mixU = this.mixState.update({
      aPause: c.aPause,
      bLineHz: c.bLineHz,
      bDetuneHz: c.bDetuneHz,
      bRollLps: c.bRollLps,
      bHPosUs: c.bHPosUs,
      bVPosLines: c.bVPosLines,
      bPause: c.bPause,
      bWanderUs: c.bWanderUs,
      wipePos: c.wipePos,
      wipeRateHz: c.wipeRate,
    })
    const track = this.servo.update({
      target: c.trackPos,
      amt: c.trackAmt,
      hunt: c.trackHunt,
      kick: c.trackKick,
    })
    const vals = {
      ...uniformValues(c, {
        trackPos: track.pos,
        trackAmt: track.amt,
        flagUs: track.flagUs,
        frame: this.frame,
        canvasW: 1508,
        canvasH: 1131,
        srcAspect: 4 / 3,
        srcMirror: 0,
        tubeTurn: 0,
        srcZoom: 1,
        sliceW: 1,
        srcNoise: this.srcNoise,
        srcNoiseB: this.srcNoiseB,
        srcFrame: this.tapeFrame.a,
        beamBlank: this.strobeGate.step(
          { hz: c.strobeHz, ms: c.strobeMs },
          (this.frame * 1000) / 60,
        ),
        scPhase: this.scPhase,
        cfbCarrierPhase: this.cfbCarrierPhase,
        audioHit: 0,
        audioLevel: 0,
        impulseTrainPos: this.impulseTrainPos,
        impulseTrainStep: this.impulseTrainStep,
        shuttleBars: bus.bars,
        shuttlePhase: bus.phase,
        // The display held up, which is the steady state worth timing.
        osd: { ...OSD_IDLE, visible: c.osd > 0, muted: c.osdBlueS > 0 },
        dbgView: this.dbgView,
        looseRan: 0,
        tripRan: 0,
      }),
      ...mixU,
      ...this.rfState.update(this.frame),
      // A sibling of uniformValues, not one of its env fields: these two are
      // packed uniforms in their own right, the way the app assembles them.
      ...this.captionState.update({ vbi: c.vbi }),
      ...this.synthState.update({
        synthAHz: c.synthAHz,
        synthBHz: c.synthBHz,
        synthDriftPct: c.synthDriftPct,
        synthJitterUs: c.synthJitterUs,
      }),
    }
    vals.bKeyFeed = bFeedOn(c, this.bEnabled) ? 1 : 0
    packParams(vals, this.paramScratch)
    d.queue.writeBuffer(this.paramsBuf, 0, this.paramScratch)
    if (aFeedOn(c, this.bEnabled))
      this.packFeed('a', vals, this.feedParamsA, mixU.decks.a)
    if (bFeedOn(c, this.bEnabled))
      this.packFeed('b', vals, this.feedParamsB, feedDeck(c, 'b', mixU.decks.b))
    const lineControls: LineStateControls = {
      tbJitterNs: c.tbJitterNs,
      tbWowNs: c.tbWowNs,
      tbStickNs: c.tbStickNs,
      underJitterDeg: c.underJitterDeg,
      headSwitchShiftUs: c.headSwitchShiftUs,
      trackAmt: track.amt,
      trackPos: track.pos,
      shuttleBars: bus.bars,
      shuttlePhase: bus.phase,
    }
    d.queue.writeBuffer(
      this.lineParamsBuf,
      0,
      this.lineState.update(lineControls, this.frame),
    )
    const gens = dubGenerations(c.dubGens)
    const dv = new DataView(this.paramScratch)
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
    return gens
  }

  // Encode one frame. `dispatch` is handed every pass that is due, in order,
  // so the caller decides how to time it and which to leave out.
  encode(
    enc: GPUCommandEncoder,
    dispatch: (
      p: Pass,
      run: (timestamps?: GPUComputePassTimestampWrites) => void,
    ) => void,
  ): void {
    const gens = this.stage()
    const run = (p: Pass) => {
      if (p.when !== undefined && !p.when()) return
      dispatch(p, timestampWrites => {
        const cp = enc.beginComputePass({ timestampWrites })
        cp.setPipeline(p.pl)
        cp.setBindGroup(0, p.bgs[p.pick()])
        cp.dispatchWorkgroups(p.x, p.y)
        cp.end()
      })
    }
    for (const p of this.prePasses) {
      if (
        p.label === 'fbComposite' &&
        (p.when === undefined || p.when()) &&
        ((this.c.cfbKey !== 0 && this.c.cfbKeyExt > 0) || this.c.cfbReturn > 0)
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
    if (gens > 1)
      enc.copyBufferToBuffer(
        this.genParamsBuf,
        0,
        this.paramsBuf,
        0,
        PARAM_BYTES,
      )
    for (const p of this.postPasses) {
      if (
        p.label === 'storePrev' &&
        this.c.cfbTrail > 0 &&
        (p.when === undefined || p.when())
      ) {
        enc.copyBufferToBuffer(this.compPrev, 0, this.prevSnap, 0, N * 4)
      }
      if (p.label === 'cable' && (p.when === undefined || p.when())) {
        enc.copyBufferToBuffer(this.compA, 0, this.compB, 0, N * 4)
      }
      run(p)
    }
    this.frame += 1
  }
}

export function stockControls(): Controls {
  return { ...DEFAULT_CONTROLS }
}
