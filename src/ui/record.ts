// Recording the canvas at a constant frame rate — the encoder half of
// docs/EDITOR.md › _Fixed-framerate export_, and the thing that separates a
// screen grab from an export an editor will conform.
//
// **What was wrong with what this replaces.** `MediaRecorder` over
// `captureStream()` timestamps by wall clock: a frame that took 40ms lands 40ms
// in, and the file records whatever the tab managed rather than what the
// simulation did. An NLE conforms that as variable-framerate and either drops
// or duplicates frames to fit a timeline — which is fatal for a piece cut to
// music, since the drift is not constant. Here every frame is handed over with
// `timestamp: i * 1e6 / fps` and the muxer writes one `stts` entry, so the file
// is constant by construction and indifferent to how long any frame took.
//
// **That is `frame`, the offline render's way in.** A live take arrives through
// `place` instead, stamped by when each frame was rendered and snapped to the
// frame grid, because a take with sound has to keep real time: see
// docs/adr/0013.
//
// **Firefox reads a WebGPU canvas here, which it will not do elsewhere.** The
// note in EDITOR.md — blank `toBlob`, no frames from `captureStream()` — is
// still true of those two APIs and is why the old path mirrored through a 2D
// canvas first. `new VideoFrame(canvas)` is a different path and works:
// measured on Nightly, a frame built straight off the WebGPU canvas comes back
// BGRA and full of picture. So the mirror is gone, and with it the extra copy
// per frame it cost.

import { mp4Layout } from './mp4'
import { startAudio } from './recordAudio'
import { audioClock, wallClock } from './takeClock'
import { blobSink, fileSink } from './takeSink'

import type { InputTap } from '../core/signal/audiostate'
import type { Sample } from './mp4'

// H.264, and neither half of the codec string is a constant.
//
// **The level.** A level caps the coded picture area, and Chrome enforces it at
// `configure` with a hard rejection — a 2560x1592 retina window codes as
// 2560x1600 = 4096000 samples against the old fixed `avc1.42002a`'s level 4.2
// budget of 2228224, and the recording never started. So the level comes from
// the frame, in macroblocks.
//
// **The profile.** Baseline was picked as "the profile every editor and phone
// decodes", which was an argument from 2010 and cost real picture. Measured on
// Chrome 141 / macOS against 16 frames of grain and one-pixel detail at
// 2560x1600, an I420 source encoded and decoded back:
//
//   baseline 5.0   175 Mbps   24.52 dB
//   main     5.0   143 Mbps   24.63 dB
//   high     5.0   143 Mbps   24.63 dB
//
// Same picture for 18% fewer bits — CABAC and the 8x8 transform, both of which
// baseline forbids and both of which are worth most on exactly this content.
// Nothing that has shipped this decade fails to decode High.
//
// Ordered best-first and probed rather than assumed: `isConfigSupported`
// discriminates here (it declines High 4:2:2 and High 10 on this machine), so a
// platform without High falls back rather than failing the take.
const PROFILES = ['6400', '4d00', '4200']

const BASELINE = '4200'

// Table A-1 against the byte the codec string spells the level with: `maxFS`
// in 16x16 macroblocks, `maxMBPS` in macroblocks a second and `maxBR` in
// kbit/s. Chrome hands the level to MediaCodec as it is, so a level that the
// frame size fits but the frame rate or bitrate does not is a promise the
// stream breaks: 720x540 at 60fps and 16 Mbps was labelled 3.0, which allows
// 40500 macroblocks a second and 12.5 Mbps, and a phone failed it. Ordered,
// and read as "the first one that fits".
const LEVELS: {
  code: number
  maxMacroblocks: number
  maxRate: number
  maxKbps: number
}[] = [
  { code: 0x1e, maxMacroblocks: 1620, maxRate: 40500, maxKbps: 10000 },
  { code: 0x1f, maxMacroblocks: 3600, maxRate: 108000, maxKbps: 14000 },
  { code: 0x20, maxMacroblocks: 5120, maxRate: 216000, maxKbps: 20000 },
  { code: 0x28, maxMacroblocks: 8192, maxRate: 245760, maxKbps: 20000 },
  { code: 0x29, maxMacroblocks: 8192, maxRate: 245760, maxKbps: 50000 },
  { code: 0x2a, maxMacroblocks: 8704, maxRate: 522240, maxKbps: 50000 },
  { code: 0x32, maxMacroblocks: 22080, maxRate: 589824, maxKbps: 135000 },
  { code: 0x33, maxMacroblocks: 36864, maxRate: 983040, maxKbps: 240000 },
  { code: 0x34, maxMacroblocks: 36864, maxRate: 2073600, maxKbps: 240000 },
  { code: 0x3c, maxMacroblocks: 139264, maxRate: 4177920, maxKbps: 240000 },
]

// High's bitrate ceiling is `maxBR` times 1250 bits where the other profiles
// get 1000 (Table A-2, cpbBrVclFactor).
const bitsPerKbit = (profile: string) => (profile === '6400' ? 1250 : 1000)

export const codecFor = (profile: string, level: number): string =>
  `avc1.${profile}${level.toString(16).padStart(2, '0')}`

// Every codec string worth trying for this picture, best first: profile
// outermost because a lesser profile costs picture on every frame, where a
// larger level than the stream needs costs nothing at all. Within a profile
// the smallest level that fits comes first — that is the honest label, since a
// decoder reads the level as a promise about what it will be asked for.
export const candidatesFor = (
  width: number,
  height: number,
  rate: number,
  bitrate: number,
  profiles: string[] = PROFILES,
): string[] => {
  const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  return profiles.flatMap(p =>
    LEVELS.filter(
      l =>
        macroblocks <= l.maxMacroblocks &&
        macroblocks * rate <= l.maxRate &&
        bitrate <= l.maxKbps * bitsPerKbit(p),
    ).map(l => codecFor(p, l.code)),
  )
}

// Bits per pixel per frame. This content is worst-case for a codec — snow,
// grain and dot crawl, a new noise field every frame — and the same 0.4 the
// `MediaRecorder` path settled on for the same reason. Floor and ceiling keep a
// tiny canvas from being starved and a fullscreen 4K one from writing a
// gigabyte a minute.
const BITS_PER_PIXEL = 0.4
const MIN_BITRATE = 16_000_000
const MAX_BITRATE = 60_000_000

const bitrateFor = (w: number, h: number, fps: number): number =>
  Math.min(MAX_BITRATE, Math.max(MIN_BITRATE, w * h * fps * BITS_PER_PIXEL))

// How often a keyframe goes in. Two seconds is the usual compromise, and it is
// the one an editor cares about: a cut lands on the nearest one, so a long
// interval makes scrubbing coarse while a short one spends bitrate.
const KEYFRAME_SECONDS = 2

// Frames the encoder may hold before `busy` says so. Nothing else bounds the
// queue: each queued frame keeps a full-size copy of the picture, and a phone's
// encoder that fell behind at 60fps piled up 400 of them, 1.4GB, in ten seconds
// (scripts/camrec.mjs).
const MAX_QUEUE = 3

// How far behind the sink may fall before a take stops handing it frames. A
// file sink queues its writes, and a queue is heap: at 60 Mbps any disk keeps
// up, and one that does not drops frames instead of growing without end.
const MAX_BACKLOG = 64 * 1024 * 1024

// How long a live take with sound reads the audio clock before its first frame,
// so the average the frame is placed by has something behind it: about seven
// of Firefox's refreshes. The take starts this much after the click.
const CLOCK_WARMUP_MS = 100

interface RecorderSpec {
  width: number
  height: number
  fps: { num: number; den: number }
  // The sound to take with the picture. A caller using `frame` hands it frames
  // at the wall clock's pace; `place` keeps it in step on its own.
  audio?: InputTap | null
  // 2 for what the speakers play, 1 (the default) for a microphone.
  channels?: 1 | 2
  // Whether frames arrive through `place`, which needs the audio clock read
  // ahead of the first one.
  live?: boolean
  from?: Step
}

export interface Recorder {
  codec: string
  // Whether the platform offers a hardware encoder for this config, or null
  // where the browser will not say.
  hardware: boolean | null
  // What a live take places its frames by: the sound's clock, or the wall
  // clock when the take is silent.
  clock: 'audio' | 'wall'
  // Hand over one rendered frame. The timestamp is derived from how many have
  // been taken, never from the clock: the offline render's whole point.
  frame: (source: CanvasImageSource) => void
  // Hand over a frame of a live take, rendered at `renderedAt`
  // (performance.now()). It lands in the frame period its time falls in, on the
  // sound's clock when the take has sound and the wall clock when not, and the
  // frame before it stays up across any period nothing landed in. A frame
  // whose period is taken, or that finds the encoder `busy`, is dropped. The
  // frame is already in memory, so the memory step never copies it. The
  // recorder closes the frame.
  place: (frame: VideoFrame, renderedAt: number) => void
  // Whether the sink has run out of room: the storage the browser grants a
  // file take, or the memory cap on a Blob one.
  full: () => boolean
  // Seconds of picture the sink still has room for, at the take's bitrate.
  secondsLeft: () => number
  // Whether the encoder is too far behind to take another frame.
  busy: () => boolean
  // Keep the last frame up for one more frame period without encoding
  // anything. The file stops being constant-framerate where this is used.
  hold: () => void
  // Flush the encoder and mux. Rejects if nothing was recorded, and leaves no
  // file behind when it does.
  finish: () => Promise<Blob>
  // Give up without producing a file: an encoder is an OS resource, and a
  // recording abandoned by a device loss or an unmount has to let it go.
  abort: () => void
  frames: () => number
  // Frames handed to `place`, whether or not they were encoded.
  placed: () => number
  // Frame periods covered by `hold`.
  held: () => number
  // The deepest the encoder's queue has been.
  deepest: () => number
  // Frames handed to the encoder, and chunks it has handed back.
  encoded: () => number
  chunks: () => number
  // Bytes of picture the encoder has produced, which is all but a few hundred
  // of the file's. A take is reported with this, because how large it had got
  // is the first thing to know about one that killed its tab.
  bytes: () => number
  // Whether the take is being written to a file as it encodes. A take that
  // fell back to a Blob is one the browser holds entirely, which is the second
  // thing to know about one that killed its tab.
  streamed: () => boolean
  // The size the encoder says it coded, as WxH, or '' before its first chunk.
  // Chrome on Android crops to a multiple of 16 where MediaCodec asks it to.
  coded: () => string
  // Decoder configs the encoder has emitted. More than one means it was
  // rebuilt mid-take.
  configs: () => number
  // The last error the encoder or the sink reported, or ''. Both arrive after
  // the call that caused them returned, so they have nowhere else to go.
  error: () => string
  // The error's DOMException name, or ''. Chrome's message for a failed
  // platform encode is always "Encoding error.", so the name is most of what
  // a report learns.
  errorName: () => string
  start: Step
  step: () => Step
  // Null for a take whose encoder never failed. The counts are as of the
  // first failure.
  fallback: () => {
    step: Step
    error: string
    frames: number
    held: number
    chunks: number
  } | null
}

export function isSupported(): boolean {
  return (
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined'
  )
}

// H.264 is 4:2:0, so a chroma sample covers two luma samples in each direction
// and an odd dimension has nowhere to put the last one. Firefox accepts the
// `configure` and the `encode` and then fails the whole encoder on its *error
// callback* — asynchronously, with `NotSupportedError: Operation is not
// supported` and nothing naming the size — so this is worth doing here rather
// than trusting a caller to. Measured against a 440x573 canvas, which is what
// an ordinary window happens to produce.
//
// Rounded down and cropped rather than padded: a row of black at the bottom is
// a row an editor would have to be told to ignore, and one line off a 573-line
// picture is not a picture anybody can tell was cropped.
const even = (n: number): number => Math.max(2, n - (n % 2))

// What a take gives up, one more at a time, each time the platform encoder
// fails: frames from the GPU, then the High and Main profiles, then the rows
// and columns past a multiple of 16. Chrome reports every such failure as
// "Encoding error." whatever went wrong, and these are the suspects in two
// Mali phones that failed that way at every bitrate, before their first chunk,
// and a third that failed after one chunk or after fifteen. A frame off a
// WebGPU canvas is a GPU texture that Chrome converts for MediaCodec on the
// GPU, and a frame in memory is converted on the CPU instead. Three reopens
// at most, because the picture holds still while each new encoder starts.
const STEPS = ['', 'memory', 'baseline', 'aligned'] as const
export type Step = (typeof STEPS)[number]

export const isStep = (s: unknown): s is Step => STEPS.some(t => t === s)

interface Setting {
  step: Step
  width: number
  height: number
  memory: boolean
  profiles: string[]
}

const aligned = (n: number): number => Math.max(16, n - (n % 16))

export const settingsFor = (width: number, height: number): Setting[] => {
  const first: Setting = {
    step: '',
    width,
    height,
    memory: false,
    profiles: PROFILES,
  }
  const memory: Setting = { ...first, step: 'memory', memory: true }
  const baseline: Setting = {
    ...memory,
    step: 'baseline',
    profiles: [BASELINE],
  }
  const cropped: Setting = {
    ...baseline,
    step: 'aligned',
    width: aligned(width),
    height: aligned(height),
  }
  return [first, memory, baseline, cropped].filter(
    s => s.step !== 'aligned' || s.width !== width || s.height !== height,
  )
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((v, i) => v === b[i])

const describe = (name: string, message: string) =>
  name === '' ? message : `${name}: ${message}`

export async function startRecording(spec: RecorderSpec): Promise<Recorder> {
  const { fps } = spec
  const rate = fps.num / fps.den
  const samples: Sample[] = []
  let avcc: Uint8Array<ArrayBuffer> | null = null
  let bytes = 0
  let count = 0
  let placed = 0
  let held = 0
  let deepest = 0
  let encoded = 0
  let chunks = 0
  let coded = ''
  let configs = 0
  let skipped = 0
  let failure = ''
  let failureName = ''
  let closed = false

  const bitrateOf = (s: Setting) => bitrateFor(s.width, s.height, rate)

  const configFor = (codec: string, s: Setting): VideoEncoderConfig => ({
    codec,
    width: s.width,
    height: s.height,
    bitrate: bitrateOf(s),
    bitrateMode: 'variable',
    framerate: rate,
    // Length-prefixed NAL units with the parameter sets out of band, which is
    // what an MP4 sample table wants; 'annexb' would inline them and the file
    // would need a different `stsd` entry.
    avc: { format: 'avc' },
    // The picture is a new noise field every frame, so there is little for a
    // realtime rate controller to work with and no reason to ask it to hit a
    // deadline: this is a file, not a stream.
    latencyMode: 'quality',
  })

  // Asked rather than assumed. The level that fits the picture is not always
  // one the platform encoder implements, and `configure` reports that by
  // throwing — which would surface as a failed recording rather than as a
  // choice this function could have made differently.
  const supportedCodec = async (s: Setting) => {
    let found = ''
    for (const candidate of candidatesFor(
      s.width,
      s.height,
      rate,
      bitrateOf(s),
      s.profiles,
    )) {
      const { supported } = await VideoEncoder.isConfigSupported(
        configFor(candidate, s),
      )
      if (supported === true) {
        found = candidate
        break
      }
    }
    return found
  }

  const output: EncodedVideoChunkOutputCallback = (chunk, meta) => {
    // The parameter sets arrive on an encoder's first chunk. Kept rather than
    // re-read, because later chunks carry no metadata at all and a file
    // without an avcC record is a file nothing can decode.
    // `description` is typed as a union of every buffer-ish thing, because
    // the spec allows any of them. Copied rather than wrapped either way: it
    // belongs to the encoder, which is about to be closed.
    const config = meta?.decoderConfig
    if (config !== undefined) {
      configs++
      if (config.codedWidth !== undefined && config.codedHeight !== undefined)
        coded = `${config.codedWidth}x${config.codedHeight}`
    }
    const description = config?.description
    if (description !== undefined && (avcc === null || reopened)) {
      const next = (
        ArrayBuffer.isView(description)
          ? new Uint8Array(
              description.buffer,
              description.byteOffset,
              description.byteLength,
            )
          : new Uint8Array(description)
      ).slice()
      // An encoder that replaced one that failed mid-take may write other
      // parameter sets, which the frames before it do not decode with. Those
      // frames stay in the sink and the file starts at the new encoder's.
      if (avcc !== null && !sameBytes(avcc, next)) {
        skipped += samples.reduce((t, s) => t + s.size, 0)
        samples.length = 0
      }
      avcc = next
    }
    reopened = false
    const data = new Uint8Array(chunk.byteLength)
    chunk.copyTo(data)
    chunks++
    bytes += data.length
    sink.write(data)
    // Presentation time in frame periods, off the frame's own timestamp: the
    // encoder hands chunks over in decode order. The first frame starts the
    // picture at 0, so after an encoder that failed it stays up across the
    // frames that encoder lost, as a held frame does, and the sound keeps
    // its place.
    samples.push({
      size: data.length,
      key: chunk.type === 'key',
      pts:
        samples.length === 0
          ? 0
          : Math.round((chunk.timestamp * fps.num) / (1e6 * fps.den)),
    })
  }

  const settings = settingsFor(even(spec.width), even(spec.height))
  const from = settings.findIndex(s => s.step === (spec.from ?? ''))
  const lastSetting = settings.length - 1
  let attempt = from === -1 ? lastSetting : from
  let firstError = ''
  let failedAt = { frames: 0, held: 0, chunks: 0 }
  let needsKey = false
  let reopened = false

  const open = (codec: string, s: Setting) => {
    configs = 0
    coded = ''
    const next = new VideoEncoder({
      output,
      error: e => {
        const name = e instanceof Error ? e.name : ''
        const message = e instanceof Error ? e.message : String(e)
        if (!closed && attempt < settings.length - 1) {
          if (firstError === '') {
            firstError = describe(name, message)
            failedAt = { frames: count, held, chunks }
          }
          void fallBack(name, message)
        } else {
          failure = message
          failureName = name
        }
      },
    })
    next.configure(configFor(codec, s))
    return next
  }

  // Frames handed over while the next encoder is set up are dropped, and
  // `place` and `frame` see a closed encoder until then.
  const fallBack = async (name: string, message: string) => {
    let found = false
    for (const s of settings.slice(attempt + 1)) {
      attempt++
      const next = await supportedCodec(s)
      if (next !== '') {
        if (!closed) {
          setting = s
          width = s.width
          height = s.height
          encoder = open(next, s)
          needsKey = true
          reopened = true
        }
        found = true
        break
      }
    }
    if (!found) {
      failure = message
      failureName = name
    }
  }

  const first = settings[attempt]
  const codec = first === undefined ? '' : await supportedCodec(first)
  if (first === undefined || codec === '') {
    throw new Error(
      `no supported H.264 level for ${even(spec.width)}x${even(spec.height)} at ${Math.round(rate)}fps`,
    )
  }
  let setting = first
  let { width, height } = first

  const hardware = await VideoEncoder.isConfigSupported({
    ...configFor(codec, first),
    hardwareAcceleration: 'prefer-hardware',
  }).then(
    r => r.supported === true,
    () => null,
  )

  // Where the picture goes as it is encoded: a file where the browser has one
  // to write, and a Blob where it does not.
  const sink = (await fileSink()) ?? blobSink()
  let encoder = open(codec, first)

  // A take whose sound cannot be encoded is still a take, silent. So is one
  // whose context is not running: its clock stands still, and every frame would
  // land in the first period.
  const tap = spec.audio ?? null
  if (tap !== null && tap.context.state !== 'running')
    await Promise.race([
      tap.context.resume().catch(() => {}),
      new Promise(r => setTimeout(r, CLOCK_WARMUP_MS)),
    ])
  const sound =
    tap?.context.state !== 'running'
      ? null
      : await startAudio(tap, spec.channels ?? 1).catch(() => null)

  const clock = sound === null ? wallClock() : audioClock(sound.context)
  const sampler =
    spec.live === true && sound !== null ? setInterval(clock.sample, 2) : 0
  if (sampler !== 0) await new Promise(r => setTimeout(r, CLOCK_WARMUP_MS))
  const keyEvery = Math.max(1, Math.round(rate * KEYFRAME_SECONDS))
  const period = (1e6 * fps.den) / fps.num
  // The take's start on its clock, and the period the last placed frame took.
  let origin: number | null = null
  let last = -1
  // A frame copied into memory through a 2D canvas that the browser keeps on
  // the CPU, because it is read back every frame. Closes the frame it was given.
  let scratch: OffscreenCanvasRenderingContext2D | null = null
  const copied = (
    ctx: OffscreenCanvasRenderingContext2D,
    frame: VideoFrame,
  ) => {
    try {
      ctx.drawImage(frame, 0, 0)
      return new VideoFrame(ctx.getImageData(0, 0, width, height).data, {
        format: 'RGBX',
        codedWidth: width,
        codedHeight: height,
        timestamp: frame.timestamp,
        duration: Math.round(period),
      })
    } finally {
      frame.close()
    }
  }
  const inMemory = (frame: VideoFrame) => {
    if (
      scratch === null ||
      scratch.canvas.width !== width ||
      scratch.canvas.height !== height
    )
      scratch = new OffscreenCanvas(width, height).getContext('2d', {
        willReadFrequently: true,
      })
    return scratch === null ? frame : copied(scratch, frame)
  }
  const prepared = (frame: VideoFrame) =>
    setting.memory ? inMemory(frame) : frame
  const busy = () =>
    encoder.encodeQueueSize >= MAX_QUEUE || sink.backlog() >= MAX_BACKLOG

  return {
    codec,
    hardware,
    start: first.step,
    step: () => setting.step,
    fallback: () =>
      firstError === ''
        ? null
        : { step: setting.step, error: firstError, ...failedAt },
    clock: sound === null ? 'wall' : 'audio',
    frames: () => count,
    placed: () => placed,
    held: () => held,
    deepest: () => deepest,
    encoded: () => encoded,
    chunks: () => chunks,
    bytes: () => bytes,
    streamed: () => sink.streamed,
    coded: () => coded,
    configs: () => configs,
    error: () => (failure !== '' ? failure : sink.failure()),
    errorName: () => failureName,
    busy,
    full: () => sink.room() <= 0,
    secondsLeft: () => (sink.room() * 8) / bitrateOf(setting),
    hold: () => {
      if (closed) return
      held++
      count++
    },
    place: (frame, renderedAt) => {
      placed++
      if (closed || encoder.state !== 'configured') {
        frame.close()
        return
      }
      clock.sample()
      const t = clock.at(renderedAt)
      const slot = origin === null ? 0 : Math.round((t - origin) * rate)
      if (slot <= last || busy()) {
        frame.close()
        return
      }
      let stamped: VideoFrame
      try {
        stamped = new VideoFrame(frame, {
          timestamp: Math.round(slot * period),
          duration: Math.round(period),
          visibleRect: { x: 0, y: 0, width, height },
        })
      } finally {
        frame.close()
      }
      encoder.encode(stamped, {
        keyFrame:
          needsKey ||
          last < 0 ||
          Math.floor(slot / keyEvery) > Math.floor(last / keyEvery),
      })
      needsKey = false
      encoded++
      deepest = Math.max(deepest, encoder.encodeQueueSize)
      stamped.close()
      // The take starts at its first encoded frame, so a frame that threw on
      // the way leaves `frame` free to start it instead.
      if (origin === null) {
        origin = t
        sound?.origin(Math.round(t * sound.context.sampleRate))
      }
      held += Math.max(0, slot - last - 1)
      last = slot
      count = slot + 1
    },
    frame: source => {
      if (closed || encoder.state !== 'configured') return
      // Microseconds, off the count and never off a clock. A frame that took
      // 200ms to render still lands exactly one frame after its predecessor,
      // which is the property the whole file is for.
      const frame = prepared(
        new VideoFrame(source, {
          timestamp: Math.round(count * period),
          duration: Math.round(period),
          // Cropped to the even size the encoder was configured with — see
          // `even` above. A frame whose size disagrees with the configuration
          // is the other way to fail this encoder asynchronously.
          visibleRect: { x: 0, y: 0, width, height },
        }),
      )
      encoder.encode(frame, { keyFrame: needsKey || count % keyEvery === 0 })
      needsKey = false
      encoded++
      deepest = Math.max(deepest, encoder.encodeQueueSize)
      // Closed at once rather than left to the collector: a VideoFrame holds a
      // GPU or system buffer, and a few unreleased ones stall the encoder
      // outright.
      frame.close()
      if (count === 0) sound?.go()
      count++
    },
    abort: () => {
      clearInterval(sampler)
      closed = true
      sound?.abort()
      if (encoder.state !== 'closed') encoder.close()
      samples.length = 0
      sink.discard()
    },
    finish: async () => {
      clearInterval(sampler)
      closed = true
      // A live take lasts until it was stopped, so its last frame stays up
      // until then, as long as the sound runs.
      const end =
        origin === null
          ? count
          : Math.max(
              count,
              Math.round((clock.at(performance.now()) - origin) * rate),
            )
      // The sound stops with the last frame, before the picture's flush, which
      // takes long enough to leave the sound half a second over.
      const heard =
        sound === null
          ? Promise.resolve(null)
          : sound.finish().catch(() => null)
      try {
        if (encoder.state === 'configured') await encoder.flush()
        if (encoder.state !== 'closed') encoder.close()
        if (failure !== '') throw new Error(failure)
        if (samples.length === 0) throw new Error('nothing was recorded')
        if (avcc === null) {
          throw new Error('the encoder produced no parameter sets')
        }
        const audio = await heard
        // The sink has had the picture all along; what it is given now is the
        // layout either side of it. Nothing here holds or copies the take.
        return await sink.close(
          mp4Layout({
            width,
            height,
            fps,
            avcc,
            samples,
            skipped,
            end,
            streamed: sink.streamed,
            ...(audio === null ? {} : { audio }),
          }),
        )
      } catch (e) {
        if (encoder.state !== 'closed') encoder.close()
        sink.discard()
        throw e
      }
    },
  }
}
