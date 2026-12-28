// Audio into the analog chain, in two forms, because they fail differently.
//
// `data` is one audio sample per line — a field is ~1/60 s over 525 lines, so
// audio at line rate lands about one sample per line and the waveform becomes
// horizontal displacement directly, the way a synth patched at the yoke does
// it. Honest, but a periodic sound draws a periodic shape: a sustained tone
// traces a clean sine down the raster and reads as a filter effect, not a fault.
//
// `level` and `hit` are envelopes for driving the *oscillators* instead —
// detuning vertical and horizontal hold so transients knock sync out and the
// picture lurches and tears back into lock. That path is far more interesting,
// because what you see is a system losing and regaining control rather than a
// waveform traced onto the picture. `hit` is an onset envelope, not a level, so
// it punches on each kick instead of riding the bassline.

import { askForShare } from '../displayShare'
import { BuzzOut } from './buzz'
import { LINES } from './constants'
import { inputLag } from './inputlag'
import { liveBeat } from './livebeat'
import { hitLeft, kickEar } from './onset'
import { playerClock } from './roomclock'

import type { Rand } from '../rng'
import type { InputLag } from './inputlag'
import type { HearSound, LiveBeat } from './livebeat'
import type { Player, Showing } from './roomclock'

// Quietest input the auto-gain will still normalize against. Below this it
// stops chasing the signal down, so silence stays silent.
const PEAK_FLOOR = 0.05
// How loud an input has to be before its delay is timed. The sweep that times it
// moves nothing in the picture under a sound this loud.
const LOUD_ENOUGH = 0.1
// An input further behind the room than this shows what the detector hears on the
// wrong beat, about a sixteenth late. Once the beat is known it strikes alone.
const TOO_LATE = 0.12
// Seconds the onset detector stays out of the envelope after a sequencer last
// played. It takes over again when the sequencer stops.
const STRUCK_HOLD = 2

// How long the hall rings for, how long before its tail arrives, and where the
// tail stops being bright. The pre-delay and the damping are what keep the dry
// audible underneath: an undelayed full-band wash lands on the transient it is
// supposed to be following, and a track heard through one reads as further away
// — quieter — however much energy the mix knob is actually adding.
const TAIL_SECONDS = 2.5
const TAIL_PREDELAY = 0.025
const TAIL_DAMP_HZ = 5000

// Both levels glide rather than jump: a slider drag writes a gain per pointer
// event, and stepped gain on a live signal zippers.
const LEVEL_RAMP = 0.02
// A ramp is down 40 dB by now.
const FADED_MS = 100

// A sound made of nodes is held back this long on its way to the speakers. What
// it played reaches the page a report later, up to 20 ms, and a frame drawn then
// is seen about 50 ms after that. Speakers take 30 ms of that up themselves.
const NODE_HOLD = 0.05

// The longest output latency made up for. Bluetooth output reports a few
// hundred milliseconds.
const MAX_OUTPUT_LAG = 1
// The latency is read this often, because the output device can change, and a
// change smaller than this leaves the analysis delay alone.
const LATENCY_EVERY_SECONDS = 1
const LATENCY_MOVED = 0.005

// A frame seen the moment it is drawn, for a render with no screen.
const AT_ONCE: Showing = { seenIn: 0, upFor: 0 }

const seconds = (v: number) => (Number.isFinite(v) ? v : 0)

const outputLatencyOf = (ctx: AudioContext) =>
  Math.min(
    Math.max(seconds(ctx.outputLatency) + seconds(ctx.baseLatency), 0),
    MAX_OUTPUT_LAG,
  )

const ramp = (g: GainNode, value: number, at: number): void => {
  g.gain.setTargetAtTime(value, at, LEVEL_RAMP)
}

// A decaying-noise hall tail at unit energy per channel, so the send's gain is
// the whole level story: at mix 1 the tail comes back about as loud as what fed
// it, and the dry it is added to never moves.
//
// Unit energy is why the convolver runs with `normalize = false`. The browser's
// own normalization holds the *impulse response* to a fixed RMS, and for 2.5 s
// of dense wash that lands the return well under the dry and smeared across
// seconds — so winding the mix up added almost no level while burying the direct
// sound in noise, which is the "reverb turns the volume down" this replaced.
export function hallTail(
  out: Float32Array,
  rand: Rand = Math.random,
): Float32Array {
  let energy = 0
  for (let i = 0; i < out.length; i++) {
    const v = (rand() * 2 - 1) * (1 - i / out.length) ** 3
    out[i] = v
    energy += v * v
  }
  const scale = energy > 0 ? 1 / Math.sqrt(energy) : 0
  for (let i = 0; i < out.length; i++) out[i]! *= scale
  return out
}

// The analysis context and the nodes that live as long as it does. `dry` and
// `send` are parallel: the reverb is a send, not a crossfade, so the tail only
// ever adds and how much direct sound sits under it is `dry`'s own question.
interface Graph {
  ctx: AudioContext
  // Everything audible, on its way to the speakers.
  bus: GainNode
  // What a take records: the bus, plus a mic or shared screen that is analysed
  // but kept off the speakers.
  take: GainNode
  // The bus on its way into `take`, held back to where the room hears it
  // against the frames it sees. A take moves the unheard inputs by how far they
  // come in behind the picture, and the bus is held back as much again.
  outputLag: DelayNode
  analyser: AnalyserNode
  // What the speakers play, on its way into `analyser`. It is held back by as
  // much as the room hears it after the frame being drawn is seen, which is
  // over a tenth of a second on Bluetooth and nothing on most speakers.
  heard: DelayNode
  dry: GainNode
  send: DelayNode
  wet: GainNode
}

// The two things `update` asks the AnalyserNode for, as an interface something
// without Web Audio can satisfy. See `setAnalysisSource`.
export interface AnalysisSource {
  sampleRate: number
  // The most recent window of samples, filling `out`, whose length is
  // `analysisWindow(sampleRate)`.
  timeDomain: (out: Float32Array) => void
  // Where the sound has got to, in seconds. A source with no clock is taken to
  // move on a sixtieth of a second each frame.
  now?: () => number
}

// The window the analyser keeps, as a power of two holding at least 80 ms. The
// detector looks back through it for a kick that landed while a slow frame was
// being drawn.
export const analysisWindow = (sampleRate: number) =>
  2 ** Math.ceil(Math.log2(sampleRate * 0.08))

// The analysed input as something else can listen to: a recorder taking the
// sound with the picture. `listen` wires the input into `node` and hands back
// the unwiring.
export interface InputTap {
  context: AudioContext
  // How many seconds after the frame that showed it a sound comes in. A kick the
  // beat expects is struck before a captured sound of it arrives.
  behind: number
  listen: (node: AudioNode) => () => void
}

const wire = (src: AudioNode, node: AudioNode) => {
  src.connect(node)
  return () => {
    try {
      src.disconnect(node)
    } catch {
      // Already gone with the source it hung off.
    }
  }
}

export class AudioState {
  readonly data: Float32Array<ArrayBuffer> = new Float32Array(LINES)
  // The last field of sound at one sample per line, before the gain.
  private readonly lines = new Float32Array(LINES)
  private scratch = new Float32Array(0)
  private peak = PEAK_FLOOR
  private readonly ear = kickEar()
  private beat: LiveBeat | null = null
  private stream: MediaStream | null = null
  // ONE context for the lifetime of this object. A media element binds to one
  // AudioContext for life, so tearing the context down to switch input source
  // stranded every <video> already adopted: the next routeMedia had to build a
  // second source node for an element that already had one, which throws
  // InvalidStateError out of a click handler. Sources come and go; this doesn't.
  private graph: Graph | null = null
  // Every element ever adopted, so one is never handed to
  // createMediaElementSource twice — the second call throws. Weak, because the
  // cache has to outlive the routing (an element muted now may be routed again
  // later) but must not outlive the element: a strong map keyed by every clip
  // and audio file ever picked would pin them all for the session.
  private mediaSources = new WeakMap<
    HTMLMediaElement,
    MediaElementAudioSourceNode
  >()
  // The analysed input (mic, or a picked file), and the vaporwave slots routed
  // to the speakers. Independent: enabling the mic no longer silences the clips.
  private input: AudioNode | null = null
  // How late the input is, for one that comes in from outside the page.
  private inputLag: InputLag | null = null
  // How far the take being recorded moves that input back.
  private takeBehind: number | null = null
  private routed: HTMLMediaElement[] = []
  private readonly played = new Set<AudioNode>()
  // The return path — the picture arriving on the audio line. It lives here
  // rather than beside the engine because this object owns the context every
  // node in the page has to share, and because the rule keeping it off the
  // analyser is this object's to enforce. See `pushBuzz`.
  private buzz: BuzzOut | null = null
  private buzzSink:
    | ((tap: Float32Array, drive: number, crackle: number) => void)
    | null = null
  private analysis: AnalysisSource | null = null
  private closed = false
  private volume = 1
  // Counts input changes, so a prompt can tell whether its answer is still
  // wanted. See `latest`.
  private asked = 0
  level = 0
  hit = 0
  // Where the sound is in its two-bar phrase, 0 at the downbeat rising to 1,
  // while something that knows the bars is playing it. Null for any other
  // sound, and the climb counts the detector's hits for those.
  phrase: number | null = null
  // The pitch of the note a sequencer last played, from -1 at the bottom of
  // its line to 1 at the top, while a sound that knows its notes is playing.
  note: number | null = null
  private struckFor = 0
  // Whether a drawn frame has used `hit` as it stands. A kick holds at its
  // full strength until one has, so a board running slower than the screen
  // sees every kick from the top.
  private seen = true
  // When the frame being drawn is seen, and how long the speakers take, as of
  // the last look at them.
  private showing = AT_ONCE
  private latency = 0
  private latencyAt = -Infinity
  private readonly cues = new Set<() => void>()
  private players = new WeakMap<Player, ReturnType<typeof playerClock>>()

  // Calls `cue` at the top of every frame the engine draws, ahead of anything
  // patched to the sound, so a strike it makes shows in that frame. Hands back
  // the way to stop.
  onFrame(cue: () => void): () => void {
    this.cues.add(cue)
    return () => {
      this.cues.delete(cue)
    }
  }

  // The second of `el` the room hears as the frame being drawn leaves the
  // screen, or null until the sound is known to be moving. A beat then shows on
  // the frame that is up when it sounds. An eye forgives a picture a few
  // milliseconds early and catches one that is late.
  heardAt(el: Player): number | null {
    let clock = this.players.get(el)
    if (clock === undefined) {
      clock = playerClock()
      this.players.set(el, clock)
    }
    const { seenIn, upFor } = this.showing
    return clock(el, performance.now() / 1000, seenIn + upFor - this.latency)
  }

  // The context every sound in the page shares, for a sound made of nodes. A
  // click has to be behind the call that builds it, or it stays suspended.
  context(): AudioContext {
    return this.ensureGraph().ctx
  }

  // Plays a node of that context through the speakers and into the analyser,
  // and hands back the way to take it out, which fades it first.
  playNode(node: AudioNode): () => void {
    const g = this.ensureGraph()
    const hold = g.ctx.createDelay(NODE_HOLD)
    hold.delayTime.value = NODE_HOLD
    const fade = g.ctx.createGain()
    node.connect(hold).connect(fade)
    fade.connect(g.bus)
    fade.connect(g.heard)
    this.beat?.forget()
    this.played.add(node)
    return () => {
      if (!this.played.delete(node)) return
      ramp(fade, 0, g.ctx.currentTime)
      setTimeout(() => {
        node.disconnect(hold)
        fade.disconnect()
      }, FADED_MS)
    }
  }

  // The moment on the context's clock at which a played node made what the room
  // hears as the frame being drawn leaves the screen, or null with no sound up.
  // A node that reports what it does stamps each report with that clock.
  nodeTime(): number | null {
    if (this.graph === null) return null
    const { seenIn, upFor } = this.showing
    return (
      this.graph.ctx.currentTime + seenIn + upFor - this.latency - NODE_HOLD
    )
  }

  // Strikes the onset envelope to `level` at once. A sequencer calls this on
  // each of its kicks, so every kick reads the same.
  strike(level = 1): void {
    this.hit = level
    this.seen = false
    this.holdDetector()
  }

  // A kick struck by hand over whatever is playing. The detector goes on
  // listening, so the sound's own kicks still come after it.
  strikeByHand(): void {
    this.hit = 1
    this.seen = false
  }

  // Leaves the detector's own reading out. A sequencer calls this on every
  // frame it plays, so a break with no kick in it has no hits, where the
  // detector would strike on the bass and the fills.
  holdDetector(): void {
    this.struckFor = STRUCK_HOLD
  }

  // Learns the beat of whatever plays from here on, with `hear` working each
  // half minute of it out. Without it the detector goes by loudness alone.
  learnBeat(hear: HearSound): void {
    this.beat = liveBeat(hear)
  }

  get active(): boolean {
    return this.input !== null || this.routed.length > 0 || this.played.size > 0
  }

  // The analysed input for a recorder, or null while nothing is analysed. It
  // shares this object's context, which a tap already made running, so a
  // recorder need not start a context of its own outside a tap.
  tap(): InputTap | null {
    const g = this.graph
    const src = this.input
    return src === null || g === null
      ? null
      : {
          context: g.ctx,
          behind: 0,
          listen: node => wire(src, node),
        }
  }

  // What a take records. The delay is read as the take starts and held for its
  // length: the browser may change the output latency mid-session, when the
  // output device changes, and a delay that moved mid-take would warp the
  // sound.
  recorded(): InputTap | null {
    const g = this.graph
    const behind = this.inputBehind()
    return g === null
      ? null
      : {
          context: g.ctx,
          behind,
          listen: node => {
            g.outputLag.delayTime.value = Math.max(
              0,
              outputLatencyOf(g.ctx) - this.showing.seenIn + behind,
            )
            this.takeBehind = behind
            const unlisten = wire(g.take, node)
            return () => {
              this.takeBehind = null
              unlisten()
            }
          },
        }
  }

  // How far a take moves a captured sound back. With no beat to strike ahead on,
  // the picture reacts to the sound as it comes in, and so does the take, which
  // also keeps a voice with the camera's picture of it.
  private inputBehind(): number {
    const lag = this.inputLag?.lag(this.latency)
    return lag === undefined || this.beat?.known() !== true
      ? 0
      : lag + this.showing.seenIn
  }

  // Build the graph on first use and size the analysis buffers to it, shared by
  // the mic, file and media paths so the FFT size lives in one place.
  private ensureGraph(): Graph {
    if (this.graph === null) {
      const ctx = new AudioContext()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = analysisWindow(ctx.sampleRate)
      this.scratch = new Float32Array(analyser.fftSize)
      const bus = ctx.createGain()
      bus.gain.value = this.volume
      bus.connect(ctx.destination)
      const take = ctx.createGain()
      const outputLag = ctx.createDelay(MAX_OUTPUT_LAG)
      bus.connect(outputLag).connect(take)
      const heard = ctx.createDelay(MAX_OUTPUT_LAG)
      heard.connect(analyser)
      const dry = ctx.createGain()
      dry.connect(bus)
      const send = ctx.createDelay()
      send.delayTime.value = TAIL_PREDELAY
      const damp = ctx.createBiquadFilter()
      damp.type = 'lowpass'
      damp.frequency.value = TAIL_DAMP_HZ
      const convolver = ctx.createConvolver()
      convolver.normalize = false
      convolver.buffer = this.impulse(ctx)
      const wet = ctx.createGain()
      wet.gain.value = 0
      send.connect(damp).connect(convolver).connect(wet).connect(bus)
      this.graph = {
        ctx,
        bus,
        take,
        outputLag,
        analyser,
        heard,
        dry,
        send,
        wet,
      }
    }
    // Browsers hand back a suspended context unless creation is tied to a user
    // gesture; the enable button is one, but autoplay policies still vary, so
    // ask explicitly rather than silently analysing digital silence. Safari
    // rejects when it cannot open the output device, and the next call asks
    // again.
    this.graph.ctx.resume().catch(() => {})
    return this.graph
  }

  // A phone call or another app's sound can suspend the context, and it does
  // not always start again by itself when the page comes back.
  resume(): void {
    const ctx = this.graph?.ctx
    if (ctx !== undefined && ctx.state !== 'running')
      ctx.resume().catch(() => {})
  }

  // Cache-or-create, never create twice: the second call for an element throws.
  private sourceFor(
    g: Graph,
    el: HTMLMediaElement,
  ): MediaElementAudioSourceNode {
    let src = this.mediaSources.get(el)
    if (src === undefined) {
      src = g.ctx.createMediaElementSource(el)
      this.mediaSources.set(el, src)
    }
    return src
  }

  async enableMic(
    deviceId: string | null = null,
    onEnded?: () => void,
  ): Promise<string | null> {
    // Processing off for the same reasons as enableSystem, and one more: Firefox
    // cancels its own playback out of the input, so a loopback of the machine's
    // output picked as the mic, which is how Firefox on Linux hears a YouTube
    // tab, would arrive as near silence.
    const stream = await this.latest(
      navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          ...(deviceId === null ? {} : { deviceId: { ideal: deviceId } }),
        },
      }),
    )
    // Analysed but not heard: routing a live mic to the speakers is a howl.
    if (stream !== null) this.listenTo(stream, false, onEnded)
    return stream === null
      ? null
      : (stream.getAudioTracks()[0]?.getSettings().deviceId ?? '')
  }

  // The stream a permission prompt hands back, or null when the input changed
  // while the prompt was up. A prompt can stay open for as long as the user
  // leaves it, and its answer must not undo a pick made since. A stream that
  // arrives too late is stopped, and a refusal that arrives too late is
  // dropped.
  private async latest(
    prompt: Promise<MediaStream>,
  ): Promise<MediaStream | null> {
    const ask = ++this.asked
    const stream = await prompt.catch((e: unknown) => {
      if (ask === this.asked) throw e
      return null
    })
    const current = ask === this.asked
    if (!current) for (const t of stream?.getTracks() ?? []) t.stop()
    return current ? stream : null
  }

  // `onEnded` fires when the source stops on its own, which nothing downstream
  // could otherwise notice, since the analyser goes on handing back silence and
  // silence is also what a quiet room sounds like. Not called when this object
  // stops the track itself: `stop()` does not fire the event, which is the
  // same thing playStream relies on for a shared screen.
  private listenTo(
    stream: MediaStream,
    shared: boolean,
    onEnded?: () => void,
  ): void {
    const g = this.ensureGraph()
    this.releaseInput()
    const src = g.ctx.createMediaStreamSource(stream)
    src.connect(g.analyser)
    src.connect(g.take)
    this.input = src
    this.inputLag = inputLag(g.ctx, src, shared)
    this.stream = stream
    for (const t of stream.getAudioTracks()) {
      // The input may have moved on since; only the stream still on it
      // speaks — the guard playStream keeps, for the same reason.
      t.addEventListener('ended', () => {
        if (this.stream === stream) onEnded?.()
      })
    }
  }

  // What the machine itself is playing. A page can only hear that by asking for
  // a screen share — there is no audio-only getDisplayMedia — so a video track
  // is part of the price, and it is stopped the moment the stream lands.
  // Measured on Chrome/macOS (scripts/displayaudio.mjs): the audio track stays
  // `live` when the video track ends and its level does not move, so the share
  // costs a picker and nothing after it.
  //
  // Which shares carry sound is the browser's business and differs between
  // them: Chrome offers it per tab, behind the picker's "Also share tab audio",
  // and for a whole screen only on some platforms. A share arriving with no
  // audio track is that answer rather than a failure, so it comes back as
  // 'no-audio' for the picker to explain, and the stream is dropped whole.
  //
  // `onEnded` fires when the share stops on its own, from the browser's own
  // "stop sharing" bar.
  async enableSystem(onEnded?: () => void): Promise<'ok' | 'no-audio' | null> {
    const stream = await this.latest(
      askForShare({
        video: true,
        // All three off. Chrome hands display audio through the voice-call
        // chain by default, and that chain is built for speech: measured
        // against the same tone, it arrives mono at 48 kHz and a third of the
        // level, and the level wanders as its gain control works — which is the
        // one artifact this app must not have on its input, since a wandering
        // level is exactly what the onset detector reads as a kick. Off, it
        // arrives stereo at the native rate and sits still.
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      }),
    )
    const heard = stream !== null && stream.getAudioTracks().length > 0
    for (const t of stream?.getVideoTracks() ?? []) t.stop()
    if (heard) {
      // Analysed and not heard, like the mic: this sound is already coming out
      // of the speakers, and a second copy of it would be both an echo and, if
      // the share is a tab playing this page, a loop.
      this.listenTo(stream, true, onEnded)
    } else {
      for (const t of stream?.getTracks() ?? []) t.stop()
    }
    return stream === null ? null : heard ? 'ok' : 'no-audio'
  }

  // A picked audio/video file: heard through the speakers and analysed, so a
  // track drives the same sync and deflection knobs the mic does.
  enableElement(el: HTMLMediaElement): void {
    const g = this.ensureGraph()
    this.releaseInput()
    const src = this.sourceFor(g, el)
    src.connect(g.bus)
    src.connect(g.heard)
    this.input = src
  }

  // Two independent tails, so the hall is wider than the source rather than a
  // mono copy of it sitting on top.
  private impulse(ctx: AudioContext): AudioBuffer {
    const buf = ctx.createBuffer(
      2,
      Math.floor(ctx.sampleRate * TAIL_SECONDS),
      ctx.sampleRate,
    )
    for (let ch = 0; ch < 2; ch++) hallTail(buf.getChannelData(ch))
    return buf
  }

  // Route the given media elements' audio to the speakers and reverb send, and
  // into the analyser so a slowed clip drives the artifacts. Passing [] silences
  // them while leaving every source cached, since an element cannot be adopted
  // twice. Only the previously routed sources are touched, so this never cuts
  // the mic or a picked file out from under itself.
  routeMedia(
    els: HTMLMediaElement[],
    mix: { dry: number; reverb: number },
  ): void {
    if (els.length > 0 || this.graph !== null) {
      const g = this.ensureGraph()
      for (const el of this.routed) this.mediaSources.get(el)?.disconnect()
      if (els.some(el => !this.routed.includes(el))) this.beat?.forget()
      this.routed = [...els]
      for (const el of els) {
        const src = this.sourceFor(g, el)
        src.connect(g.dry)
        // Ahead of the dry fader, deliberately: pulling the direct sound back to
        // sit the clip in the room must not also pull back what the sound does
        // to the picture. The analyser drives sync and deflection, and that is
        // not a listening level.
        src.connect(g.heard)
        src.connect(g.send)
      }
      this.setDryLevel(mix.dry)
      this.setReverbMix(mix.reverb)
    }
  }

  // Video crosstalk out to the speakers, one measurement pair per line. Builds
  // the graph on first use, so the buzz works with no input source picked at
  // all — a set buzzes at whatever is on screen, and nothing about that needs a
  // microphone. The Sound stage's switch is the user gesture the context needs
  // to leave suspended, and until it is thrown the engine never calls this at
  // all, so a session that wants no noise builds no context either.
  //
  // BuzzOut connects to the speakers' bus and to nothing else, deliberately.
  // A take records the bus, which is the point; routing it into `analyser`
  // would put it into `data`, which FMs the very
  // sound carrier the tap measures: video → audio → video, with gain.
  //
  // The `closed` guard is not belt and braces: this is the one caller that
  // arrives from a promise rather than a call stack — the GPU readback lands
  // whenever it lands — so it is the one that can turn up after teardown, and
  // `ensureGraph` would answer by building a whole new AudioContext for an
  // engine that no longer exists.
  pushBuzz(tap: Float32Array, drive: number, crackle: number): void {
    if ((drive > 0 || crackle > 0) && !this.closed) {
      // A sink takes the tap instead of the speakers, and takes it *before*
      // `ensureGraph` — an offline render has no AudioContext to build and no
      // speakers to build one for, and the whole point of the tap there is that
      // it ends up in a file. The rule the comment above states is unaffected:
      // a sink is further from the analyser than the speakers were.
      if (this.buzzSink !== null) {
        this.buzzSink(tap, drive, crackle)
        return
      }
      const g = this.ensureGraph()
      this.buzz ??= new BuzzOut(g.ctx, g.bus)
      this.buzz.push(tap, drive, crackle)
    }
  }

  // Take the buzz as numbers rather than as sound. Set by the offline renderer,
  // null everywhere else.
  setBuzzSink(
    fn: ((tap: Float32Array, drive: number, crackle: number) => void) | null,
  ): void {
    this.buzzSink = fn
  }

  // Analyse audio this object was handed rather than audio it is listening to.
  //
  // `hear` is the only reader of the AnalyserNode, and it wants a sample rate,
  // the last window of samples and a clock. A runtime with no Web Audio can
  // supply all three, so those are injectable, and every line after them (the
  // peak tracker, the per-line resample, the onset detector) stays exactly the
  // code the live path runs. That is what makes an offline render the same
  // instrument rather than a second one.
  //
  // What it cannot promise is the same *numbers* as a live session. A browser
  // delivers audio on its own clock and the analyser smooths across whatever
  // arrived; offline, the window is cut at the frame the render is on. The
  // offline answer is the more defensible of the two — it is deterministic and
  // frame-exact, so two renders of a take agree — but it is not bit-identical
  // to what the speakers did, and nothing here should claim otherwise.
  setAnalysisSource(src: AnalysisSource | null): void {
    this.analysis = src
    if (src !== null) {
      this.scratch = new Float32Array(analysisWindow(src.sampleRate))
    }
  }

  // How much direct sound the clips are heard at, with the tail unchanged
  // underneath. Wind this down against a raised mix and the clip moves into the
  // next room; leave it at 1 and the reverb is pure addition.
  setDryLevel(level: number): void {
    const g = this.graph
    if (g !== null) ramp(g.dry, level, g.ctx.currentTime)
  }

  // The set's volume control. It stands after the sound detector, so the
  // programme and the buzz turn down together.
  setVolume(level: number): void {
    this.volume = level
    const g = this.graph
    if (g !== null) ramp(g.bus, level, g.ctx.currentTime)
  }

  setReverbMix(reverb: number): void {
    const g = this.graph
    if (g !== null) ramp(g.wet, reverb, g.ctx.currentTime)
  }

  // Drop an element's source when its <video> is retired for good (a new clip
  // is a new element). Muting keeps a source cached — an element binds to one
  // context for life and can't be re-adopted — so only true retirement evicts,
  // which is why the element's owner has to signal it rather than routeMedia.
  releaseMedia(el: HTMLMediaElement): void {
    this.mediaSources.get(el)?.disconnect()
    this.mediaSources.delete(el)
    this.routed = this.routed.filter(x => x !== el)
  }

  // Input off. The context, its analyser and every adopted element source stay
  // up: closing the context would strand each <video> already bound to it, and
  // the vaporwave clips are routed independently of whatever is being analysed.
  disconnect(): void {
    this.releaseInput()
    this.data.fill(0)
    this.lines.fill(0)
    this.level = 0
    this.hit = 0
    this.struckFor = 0
    this.peak = PEAK_FLOOR
    this.ear.forget()
  }

  private releaseInput(): void {
    this.asked++
    this.inputLag?.close()
    this.inputLag = null
    this.input?.disconnect()
    this.input = null
    this.beat?.forget()
    for (const t of this.stream?.getTracks() ?? []) t.stop()
    this.stream = null
  }

  // Give the whole graph back, for good — the owner is going away. Distinct
  // from disconnect(), which is "input off" and deliberately keeps the context
  // so the clips still on screen stay adoptable. Nothing called this before, so
  // an engine torn down with the mic live (a hot reload, or the component
  // unmounting) left the browser recording into a graph no one was reading.
  close(): void {
    this.closed = true
    this.disconnect()
    this.beat = null
    this.buzz?.close()
    this.buzz = null
    void this.graph?.ctx.close()
    this.graph = null
    // Every source belonged to the closed context, so none can be reused; a
    // later routeMedia must build fresh ones against a fresh context.
    this.mediaSources = new WeakMap()
    this.routed = []
    this.played.clear()
  }

  // Reads the sound up to this moment and moves `level` and `hit`. The engine
  // calls it at the top of a frame, before anything patched to them is read,
  // and says when that frame is seen and how many seconds after the last one it
  // is drawn.
  hear(showing: Showing = AT_ONCE, elapsed = 1 / 60): void {
    this.showing = showing
    const a = this.analysis
    const g = this.graph
    if (g !== null) this.followSpeakers(g)
    for (const cue of this.cues) cue()
    if (a !== null || g !== null) {
      const sampleRate = a?.sampleRate ?? g!.ctx.sampleRate
      if (a !== null) a.timeDomain(this.scratch)
      else g!.analyser.getFloatTimeDomainData(this.scratch)
      const span = Math.min(this.scratch.length, Math.round(sampleRate / 60))
      const start = this.scratch.length - span
      let hi = 0
      let sum = 0
      for (let row = 0; row < LINES; row++) {
        const v = this.scratch[start + Math.floor((row / LINES) * span)]!
        this.lines[row] = v
        hi = Math.max(hi, Math.abs(v))
        sum += v * v
      }
      // Fast attack, slow release, and a hard floor on the reference. Without
      // the floor a quiet passage lets the divisor decay toward zero and the
      // gain runs away, so room noise gets amplified to full-scale deflection
      // and the picture detonates — the auto-gain has to give up rather than
      // chase silence.
      this.peak = Math.max(hi, this.peak * 0.995, PEAK_FLOOR)
      this.level = Math.min(Math.sqrt(sum / LINES) / this.peak, 2)
      this.moveHit(
        this.kickNow(sampleRate, a === null ? g!.ctx.currentTime : a.now?.()),
        elapsed,
      )
      // With no sound to read, a strike by hand still fades.
    } else this.moveHit(false, elapsed)
  }

  // Keeps the analysis level with the room. The window it reads ends as the
  // frame leaves the screen, so a frame shows the sound heard while it is up.
  private followSpeakers(g: Graph): void {
    // It reads 0 until the output device answers.
    const now = performance.now() / 1000
    if (this.latency > 0 && now - this.latencyAt < LATENCY_EVERY_SECONDS) return
    this.latencyAt = now
    this.latency = outputLatencyOf(g.ctx)
    const { seenIn, upFor } = this.showing
    const lag = Math.max(0, this.latency - seenIn - upFor)
    if (Math.abs(g.heard.delayTime.value - lag) > LATENCY_MOVED)
      g.heard.delayTime.value = lag
  }

  // How far ahead of the sound being analysed the room will have got when the
  // frame being drawn leaves the screen. The speakers' sound is already held
  // level with the room, or as near as their latency allows. A take has settled
  // where it puts an input's sound, and the picture keeps to that until it ends.
  private roomAhead(): number {
    const { seenIn, upFor } = this.showing
    if (this.inputLag === null)
      return Math.max(0, seenIn + upFor - this.latency)
    return upFor + (this.takeBehind ?? seenIn + this.inputLag.lag(this.latency))
  }

  // Whether to strike on this frame. A kick the beat expects is struck as the
  // room hears it, and the detector strikes the rest as it hears them. A
  // sequencer's sound needs no beat learned, so the learning rests while one
  // plays.
  private kickNow(sampleRate: number, at: number | undefined): boolean {
    const beat = this.struckFor === 0 && at !== undefined ? this.beat : null
    if (beat === null || at === undefined)
      return this.ear.hear(this.scratch, sampleRate, at)
    beat.keep(this.scratch, sampleRate, at)
    if (this.peak > LOUD_ENOUGH) this.inputLag?.time()
    const heard = this.ear.hear(this.scratch, sampleRate, at, beat)
    const ahead = this.roomAhead()
    const late = ahead > TOO_LATE && beat.known()
    return beat.lead(at + ahead) || (heard && !late)
  }

  private moveHit(kick: boolean, elapsed: number): void {
    if (this.seen) {
      this.hit *= hitLeft(elapsed)
      this.struckFor = Math.max(0, this.struckFor - elapsed)
    }
    if (kick && this.struckFor === 0) {
      this.hit = 1
      this.seen = false
    }
  }

  // The most recent field's worth of audio at one sample per line, normalized
  // against the slowly-decaying peak so any input level is usable without
  // riding a gain slider. Deflection is clamped, so no input can drive it past
  // the range the sliders describe. Called once for each frame drawn.
  update(gain: number): Float32Array<ArrayBuffer> {
    const norm = gain / this.peak
    for (let row = 0; row < LINES; row++)
      this.data[row] = Math.max(-2, Math.min(2, this.lines[row]! * norm))
    this.seen = true
    return this.data
  }
}
