// Composite video through a cheap audio mixer: what the knobs mean in volts,
// hertz and samples. The shaders are desk_slow.wgsl and desk.wgsl.
//
// An audio mixer is built for 20 kHz and video needs 4 MHz, so the picture gets
// through on whatever its amplifiers do past the top of their range. Three
// stages are modelled, each a one-pole lowpass: the channel's preamp and the
// two halves of the output bus. A Behringer UB802's manual puts its -3 dB point
// at 160 kHz from microphone input to main output, which is quality 0.39 here.

import { clamp, clamp01 } from '../math'
import { F_H, LINES, SAMPLE_RATE, SAMPLES_PER_LINE } from './constants'

// The passes step two samples at a time. The three poles sit below 1.2 MHz, so
// half the sample rate still carries everything they let through, and 910
// samples a line divides by it.
export const DESK_STEP = 2
// The pedal's delay line keeps one value every this many samples, which carries
// the widest pedal the knob reaches.
export const ECHO_STEP = DESK_STEP
export const ECHO_LEN = (SAMPLES_PER_LINE / ECHO_STEP) * LINES

const STEP_RATE = SAMPLE_RATE / DESK_STEP
const IRE_PER_VOLT = 140
// Three equal poles are 3 dB down at this fraction of one pole's corner.
const TRIPLE_POLE = 0.51
// The run-up a row takes before the samples it writes, in samples. The output
// pair's dead band holds what the bus last did for longer than the poles hold
// anything, and a third of an IRE of error on a sync pulse is enough to turn
// the hue of a band. A whole line leaves no error at all.
const MIN_WARM = SAMPLES_PER_LINE / 2
const DEAD_BAND_WARM = SAMPLES_PER_LINE
const MAX_WARM = SAMPLES_PER_LINE * 2

const poleStep = (hz: number, rate = STEP_RATE) =>
  1 - Math.exp((-2 * Math.PI * hz) / rate)
const between = (low: number, high: number, at: number) =>
  low * (high / low) ** at

// One pole's gain and phase at `w` radians a step.
const poleAt = (k: number, w: number) => {
  const re = 1 - (1 - k) * Math.cos(w)
  const im = (1 - k) * Math.sin(w)
  return { gain: k / Math.hypot(re, im), phase: -Math.atan2(im, re) }
}

// The feedback at which the desk starts to oscillate with its output patched
// back to its input upside down. The three poles and the step the feedback
// takes turn the phase over at one frequency, and the loop howls there once the
// feedback makes up what the poles lose.
export function howlEdge(preamp: number, bus: number): number {
  const loop = (w: number) => {
    const a = poleAt(preamp, w)
    const b = poleAt(bus, w)
    return {
      gain: a.gain * b.gain * b.gain,
      phase: a.phase + 2 * b.phase - w,
    }
  }
  let low = 0
  let high = Math.PI
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2
    if (loop(mid).phase > -Math.PI) low = mid
    else high = mid
  }
  return 1 / loop(high).gain
}

// The bass knob is a low shelf at 80 Hz, as on the UB802, which puts it a little
// above the field rate: it lifts whatever is slower than a third of the screen.
const BASS_HZ = 80

// The output patched back into the input the right way up can only build where
// the bass knob makes up what the patch loses. The shelf lags, the patch's
// coupling capacitor leads, and the loop surges where the two cancel, so the
// capacitor follows from the rate asked for. `edge` is the return at which it
// keeps itself going.
export function boomLoop(bass: number, hz: number) {
  const f = hz / BASS_HZ
  const re = 1 + (bass - 1) / (1 + f * f)
  const im = (-(bass - 1) * f) / (1 + f * f)
  const lag = Math.max(Math.atan2(-im, re), 1e-3)
  return {
    capHz: hz * Math.tan(lag),
    edge: 1 / (Math.hypot(re, im) * Math.cos(lag)),
  }
}

export interface DeskKnobs {
  quality: number
  gain: number
  howl: number
  audioV: number
  leakPct: number
  send: number
  echoLines: number
  fader: number
  pedalFlip: boolean
  pedalKHz: number
  pedalSpeed: number
  pedalChunk: number
  bassDb: number
  boom: number
  boomHz: number
  dry: number
}

export function deskValues(k: DeskKnobs) {
  const q = clamp01(k.quality)
  const gain = Math.max(k.gain, 1)
  const corner = between(70e3, 600e3, q) / TRIPLE_POLE
  // An op-amp has a fixed product of gain and bandwidth, so gain costs detail.
  const preamp = 1 / (1 / corner + gain / between(1.2e6, 12e6, q))
  const kPre = poleStep(preamp)
  const kBus = poleStep(corner)
  const feedback = Math.max(k.howl, 0) * howlEdge(kPre, kBus)
  // Samples until a start-up error has died away. A loop near the edge rings
  // for longer, by the real part its poles have left.
  const settle = SAMPLE_RATE / (2 * Math.PI * preamp)
  const damping = Math.max(1 - Math.cbrt(clamp01(k.howl)), 0.02)
  const pedalHz = k.pedalKHz * 1e3
  const pedal = k.send === 0 ? 0 : SAMPLE_RATE / (2 * Math.PI * pedalHz)
  // An output pair with no bias current passes nothing until it is driven past
  // its two base-emitter drops.
  const dead = 84 * Math.max(0, 1 - q / 0.35)
  const warm = clamp(
    12 * Math.max(settle / damping, pedal),
    dead > 0 ? DEAD_BAND_WARM : MIN_WARM,
    MAX_WARM,
  )
  const bass = 10 ** (k.bassDb / 20)
  const boom = boomLoop(bass, k.boomHz)
  return {
    deskGain: gain,
    deskPre: kPre,
    deskBus: kBus,
    deskSlew: (between(0.5, 5, q) * IRE_PER_VOLT) / (STEP_RATE / 1e6),
    // Supply rails, from a 9 V battery's worth up to a 4558 on +-15 V.
    deskRail: Math.min(490 + 3500 * q, 1890),
    deskDead: dead,
    deskFb: -feedback,
    // The inverted loop turns the picture down as well as ringing it, and the
    // pedal's repeats pile up. Upside down they swing past the picture instead.
    // The hand on the output fader rides all of it.
    deskOut:
      (k.fader * (1 + 0.6 * feedback) * (1 - 0.65 * clamp01(k.send))) / gain,
    deskLeak: k.leakPct / 100,
    deskAudio: k.audioV * IRE_PER_VOLT,
    deskWarm: DESK_STEP * Math.ceil(warm / DESK_STEP),
    deskSend: k.pedalFlip ? -k.send : k.send,
    deskEcho: clamp(k.echoLines, -LINES, LINES) * SAMPLES_PER_LINE,
    deskEchoPole: poleStep(pedalHz),
    deskSpeed: k.pedalSpeed,
    deskChunk: Math.max(k.pedalChunk, 1) * SAMPLES_PER_LINE,
    deskBass: bass - 1,
    // Short of 1, so without the bass knob each line returns less than the last.
    // The inverted patch is blocked by its capacitor at the rates this surges at
    // and takes nothing off it.
    deskBoom: Math.min(k.boom * boom.edge, 0.95),
    deskBoomCap: poleStep(boom.capHz, F_H),
    deskDry: k.dry,
  }
}

// Coupling capacitors, as poles at line rate: into the channel, around the
// feedback patch, and out of the pedal.
export const DESK_AC = poleStep(10, F_H)
export const DESK_FB_AC = poleStep(20, F_H)
export const DESK_ECHO_AC = poleStep(40, F_H)
export const DESK_BASS = poleStep(BASS_HZ, F_H)
