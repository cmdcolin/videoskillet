import { BAR } from '../core/signal/songscore'
import {
  ACID,
  BARS,
  BREAKBEAT_SCORE,
  FAST_SCORE,
  SONG_BAR_PARTS,
  SONG_SCORE,
  TECHNO_SCORE,
} from './scores'
import { stepsScore } from './steps'

import type { Pattern } from './steps'

const RATE = 44100
function kick(ctx: BaseAudioContext, at: number) {
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.frequency.setValueAtTime(150, at)
  osc.frequency.exponentialRampToValueAtTime(42, at + 0.12)
  amp.gain.setValueAtTime(1, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.45)
  osc.connect(amp).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + 0.5)
}

function hat(ctx: BaseAudioContext, noise: AudioBuffer, at: number) {
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  src.buffer = noise
  filter.type = 'highpass'
  filter.frequency.value = 7000
  amp.gain.setValueAtTime(0.05, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.06)
  src.connect(filter).connect(amp).connect(ctx.destination)
  src.start(at)
  src.stop(at + 0.08)
}

function snare(ctx: BaseAudioContext, noise: AudioBuffer, at: number) {
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  src.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.value = 1800
  amp.gain.setValueAtTime(0.25, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.16)
  src.connect(filter).connect(amp).connect(ctx.destination)
  src.start(at)
  src.stop(at + 0.18)
}

function wav(buffer: AudioBuffer) {
  const channel = buffer.getChannelData(0)
  const bytes = new DataView(new ArrayBuffer(44 + channel.length * 2))
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes.setUint8(at + i, s.charCodeAt(i))
  }
  text(0, 'RIFF')
  bytes.setUint32(4, 36 + channel.length * 2, true)
  text(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, RATE, true)
  bytes.setUint32(28, RATE * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  text(36, 'data')
  bytes.setUint32(40, channel.length * 2, true)
  channel.forEach((v, i) =>
    bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true),
  )
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
}

async function render(seconds: number, draw: (ctx: BaseAudioContext) => void) {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE)
  draw(ctx)
  return wav(await ctx.startRendering())
}

function whiteNoise(ctx: BaseAudioContext) {
  const noise = ctx.createBuffer(1, RATE / 5, RATE)
  noise.getChannelData(0).forEach((_, i, d) => {
    d[i] = Math.random() * 2 - 1
  })
  return noise
}

export const technoLoop = () => {
  const { stepSeconds: step, steps } = TECHNO_SCORE
  return render(steps * step, ctx => {
    const noise = whiteNoise(ctx)
    for (const n of TECHNO_SCORE.kick) kick(ctx, n * step)
    for (const n of TECHNO_SCORE.backbeat) hat(ctx, noise, n * step)
  })
}

// A clap is three short bursts of noise a few milliseconds apart and a tail.
function clap(ctx: BaseAudioContext, noise: AudioBuffer, at: number) {
  for (const late of [0, 0.009, 0.018]) {
    const src = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    const amp = ctx.createGain()
    src.buffer = noise
    filter.type = 'bandpass'
    filter.frequency.value = 1200
    amp.gain.setValueAtTime(late === 0.018 ? 0.3 : 0.2, at + late)
    amp.gain.exponentialRampToValueAtTime(
      0.001,
      at + late + (late === 0.018 ? 0.12 : 0.012),
    )
    src.connect(filter).connect(amp).connect(ctx.destination)
    src.start(at + late)
    src.stop(at + late + 0.14)
  }
}

function openHat(ctx: BaseAudioContext, noise: AudioBuffer, at: number) {
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  src.buffer = noise
  filter.type = 'highpass'
  filter.frequency.value = 6000
  amp.gain.setValueAtTime(0.09, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.16)
  src.connect(filter).connect(amp).connect(ctx.destination)
  src.start(at)
  src.stop(at + 0.18)
}

// One note of an acid line: a sawtooth through a low-pass that snaps shut.
function acid(ctx: BaseAudioContext, at: number, hz: number, accent: boolean) {
  const osc = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  osc.type = 'sawtooth'
  osc.frequency.value = hz
  filter.type = 'lowpass'
  filter.Q.value = 12
  filter.frequency.setValueAtTime(accent ? 2600 : 1300, at)
  filter.frequency.exponentialRampToValueAtTime(220, at + 0.09)
  amp.gain.setValueAtTime(accent ? 0.16 : 0.1, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.1)
  osc.connect(filter).connect(amp).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + 0.11)
}

// Four on the floor at 150, a clap on two and four, closed hats on the
// sixteenths around an open hat on each offbeat, and an acid line between the
// kicks. The last bar drops its kicks for a snare roll into the turnaround.
export const fastTechnoLoop = () => {
  const step = FAST_SCORE.stepSeconds
  return render(BARS * 16 * step, ctx => {
    const noise = whiteNoise(ctx)
    for (let bar = 0; bar < BARS; bar++) {
      const at = (n: number) => (bar * 16 + n) * step
      const turnaround = bar === BARS - 1
      for (let n = 0; n < 16; n++) {
        const roll = turnaround && n >= 8
        if (FAST_SCORE.kick.includes(bar * BAR + n)) kick(ctx, at(n))
        if (n % 8 === 4) clap(ctx, noise, at(n))
        if (n % 4 === 2) openHat(ctx, noise, at(n))
        else hat(ctx, noise, at(n))
        if (roll) snare(ctx, noise, at(n))
        const note = ACID[n]
        if (note !== null && note !== undefined)
          acid(ctx, at(n), 55 * 2 ** (note / 12), n % 4 === 2)
      }
    }
  })
}

export const breakbeatLoop = () => {
  const step = BREAKBEAT_SCORE.stepSeconds
  return render(BARS * 16 * step, ctx => {
    const noise = whiteNoise(ctx)
    for (let bar = 0; bar < BARS; bar++) {
      const at = (n: number) => (bar * 16 + n) * step
      for (let n = 0; n < BAR; n++) {
        if (BREAKBEAT_SCORE.kick.includes(bar * BAR + n)) kick(ctx, at(n))
        if (BREAKBEAT_SCORE.backbeat.includes(bar * BAR + n))
          snare(ctx, noise, at(n))
      }
      for (let n = 2; n < 16; n += 4) hat(ctx, noise, at(n))
    }
  })
}

// The step sequencer's loop: four bars of the pattern's one bar. An acid step
// plays the acid line's note for that step, or its root where the line rests,
// and accents the offbeats as the fast loop does. A hat on an offbeat opens.
export const stepsLoop = (pattern: Pattern) => {
  const { stepSeconds: step, steps, notes } = stepsScore(pattern)
  const [kicks, claps, hats] = pattern
  return render(steps * step, ctx => {
    const noise = whiteNoise(ctx)
    for (let at = 0; at < steps; at++) {
      const n = at % BAR
      const time = at * step
      if (kicks![n]) kick(ctx, time)
      if (claps![n]) clap(ctx, noise, time)
      if (hats![n])
        if (n % 4 === 2) openHat(ctx, noise, time)
        else hat(ctx, noise, time)
      const note = notes[at]
      if (note !== null && note !== undefined)
        acid(ctx, time, 55 * 2 ** (note / 12), n % 4 === 2)
    }
  })
}

// The song, rendered from its parts with the step sequencer's sounds.
export const songLoop = () => {
  const { stepSeconds: step, steps, notes } = SONG_SCORE
  return render(steps * step, ctx => {
    const noise = whiteNoise(ctx)
    SONG_BAR_PARTS.forEach((part, bar) => {
      for (let n = 0; n < BAR; n++) {
        const at = bar * BAR + n
        const time = at * step
        if (part.kick.includes(n)) kick(ctx, time)
        if (part.clap.includes(n)) clap(ctx, noise, time)
        if (part.hat.includes(n))
          if (n % 4 === 2) openHat(ctx, noise, time)
          else hat(ctx, noise, time)
        const note = notes[at]
        if (note !== null && note !== undefined)
          acid(ctx, time, 55 * 2 ** (note / 12), n % 4 === 2)
      }
    })
  })
}

export const bassHit = () => render(0.6, ctx => kick(ctx, 0))
