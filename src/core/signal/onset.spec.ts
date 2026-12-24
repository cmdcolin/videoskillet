import { describe, expect, it } from 'vitest'

import { rngFor } from '../rng'
import { analysisWindow } from './audiostate'
import { kickEar, lowTones, SILENT_ONSET, stepOnset } from './onset'

import type { Due } from './livebeat'

const RATE = 48000
const FOUR = [0, 4, 8, 12]
const SECONDS_IN = 0.3

interface Sound {
  bpm: number
  bars?: number
  kick?: readonly number[]
  // How hard each kick is struck.
  weight?: (bar: number, step: number) => number
  hats?: boolean
  // A bass note held all the way through.
  bass?: number
  level?: number
  noise?: number
}

const TAU = 2 * Math.PI

// A sound with kicks at known times: a falling sine for each kick, noise for
// the hats and the room, and a held note for the bass.
const play = (s: Sound) => {
  const { bpm, bars = 8, kick = FOUR, weight = () => 1, level = 1 } = s
  const step = 15 / bpm
  const rand = rngFor(5)
  const out = new Float32Array(
    Math.ceil((SECONDS_IN + bars * 16 * step + 0.2) * RATE),
  )
  const add = (at: number, seconds: number, wave: (t: number) => number) => {
    const from = Math.round(at * RATE)
    for (let i = 0; i < seconds * RATE && from + i < out.length; i++)
      out[from + i]! += level * wave(i / RATE)
  }
  const at = (bar: number, n: number) => SECONDS_IN + (bar * 16 + n) * step
  const kicks: number[] = []
  for (let bar = 0; bar < bars; bar++) {
    for (const n of kick) {
      const size = 0.8 * weight(bar, n)
      kicks.push(at(bar, n))
      add(
        at(bar, n),
        0.3,
        t =>
          size *
          Math.min(1, t / 0.002) *
          Math.exp(-t * 9) *
          Math.sin(TAU * (48 * t + 6 * (1 - Math.exp(-t * 18)))),
      )
    }
    if (s.hats === true)
      for (let n = 0; n < 16; n++)
        add(at(bar, n), 0.05, t => (rand() - 0.5) * Math.exp(-t * 80))
  }
  const { bass, noise = 0 } = s
  if (bass !== undefined)
    add(0, out.length / RATE, t => 0.3 * Math.sin(TAU * bass * t))
  return { sound: out.map(v => v + noise * (rand() * 2 - 1)), kicks }
}

// The times the ear strikes, drawing a frame at each of `frames`.
const strikes = (
  sound: Float32Array,
  frames: (i: number) => number = i => i / 60,
) => {
  const ear = kickEar()
  const window = analysisWindow(RATE)
  const padded = new Float32Array(window + sound.length)
  padded.set(sound, window)
  const out: number[] = []
  for (let i = 1; frames(i) < sound.length / RATE; i++) {
    const end = Math.round(frames(i) * RATE)
    if (ear.hear(padded.subarray(end, end + window), RATE, frames(i)))
      out.push(frames(i))
  }
  return out
}

// Every kick struck once, within `late` seconds, and nothing else struck.
const expectEvery = (
  { sound, kicks }: ReturnType<typeof play>,
  frames?: (i: number) => number,
  late = 0.05,
) => {
  const heard = strikes(sound, frames)
  expect(heard).toHaveLength(kicks.length)
  heard.forEach((t, i) => {
    expect(t - kicks[i]!).toBeGreaterThanOrEqual(0)
    expect(t - kicks[i]!).toBeLessThan(late)
  })
}

describe('the live onset detector', () => {
  it.each([80, 100, 128, 150, 174])('hears four on the floor at %i', bpm =>
    expectEvery(play({ bpm })),
  )

  it('hears a syncopated kick under busy hats', () =>
    expectEvery(play({ bpm: 128, kick: [0, 3, 6, 10, 12], hats: true })))

  it('hears every kick over a bass note that holds', () => {
    const { sound, kicks } = play({ bpm: 128, bass: 55 })
    const heard = strikes(sound)
    for (const k of kicks)
      expect(heard.some(t => t >= k && t < k + 0.09)).toBe(true)
  })

  it('stays down under a bass note that holds by itself', () =>
    expect(
      strikes(play({ bpm: 128, kick: [], bass: 55 }).sound).filter(t => t > 1),
    ).toEqual([]))

  it('hears a quiet microphone in a noisy room', () =>
    expectEvery(play({ bpm: 124, level: 0.03, noise: 0.002 })))

  it('leaves room noise alone', () =>
    expect(strikes(play({ bpm: 124, kick: [], noise: 0.004 }).sound)).toEqual(
      [],
    ))

  it('hears kicks struck at half the weight of their neighbours', () => {
    const { sound, kicks } = play({
      bpm: 128,
      weight: (_, n) => (n % 8 === 0 ? 1 : 0.55),
    })
    expect(strikes(sound).length).toBeGreaterThanOrEqual(kicks.length - 1)
  })

  it('picks up again within two bars when the sound drops to a fifth', () => {
    const { sound, kicks } = play({
      bpm: 128,
      weight: bar => (bar < 4 ? 1 : 0.2),
    })
    const settled = kicks[24]!
    expect(strikes(sound).filter(t => t >= settled)).toHaveLength(8)
  })

  it('hears as many kicks at 30 frames a second, or with frames dropped', () => {
    const song = play({ bpm: 128 })
    expectEvery(song, i => i / 30, 0.07)
    // Two frames drawn, then two missed.
    expectEvery(song, i => (i + 2 * Math.floor(i / 2)) / 60, 0.1)
    expectEvery(song, i => i / 144)
  })

  it('reads a tone in the kick’s band and passes over one above it', () => {
    const tone = (hz: number) =>
      Math.hypot(
        ...lowTones(RATE).read(
          Float32Array.from(
            { length: 4096 },
            (_, i) => 0.5 * Math.sin((TAU * hz * i) / RATE),
          ),
        ),
      )
    expect(tone(65)).toBeGreaterThan(0.4)
    expect(tone(2000)).toBeLessThan(0.01)
  })
})

describe('a kick against what the beat says', () => {
  // A hit of one size every half second for `seconds`, with the same word from
  // the beat at each, and how many are struck.
  const hits = (
    from: typeof SILENT_ONSET,
    size: number,
    due: Due,
    seconds: number,
  ) => {
    let onset = from
    let struck = 0
    for (let look = 0; look < seconds * 120; look++) {
      const level = size * Math.exp(-((look % 60) / 60) * 6)
      onset = stepOnset(onset, [level, level, level, 0, 0], due)
      if (onset.kick) struck++
    }
    return { onset, struck }
  }

  it('strikes where one is due, and never where none has played', () => {
    const { onset, struck } = hits(SILENT_ONSET, 0.5, 'due', 10)
    expect(struck).toBeGreaterThan(17)
    expect(hits(onset, 0.5, 'off', 10).struck).toBe(0)
  })

  it('strikes only a full kick where one is unlikely', () => {
    const { onset } = hits(SILENT_ONSET, 0.5, 'due', 10)
    expect(hits(onset, 0.3, 'unlikely', 4).struck).toBe(0)
    expect(hits(onset, 0.6, 'unlikely', 4).struck).toBeGreaterThan(5)
  })

  it('does not take a softer bassline for the kick when a break comes', () => {
    const { onset } = hits(SILENT_ONSET, 0.5, 'due', 10)
    expect(hits(onset, 0.18, 'unknown', 8).struck).toBe(0)
  })

  it('hears the kicks again after the sound is turned down', () => {
    const { onset } = hits(SILENT_ONSET, 0.5, 'due', 10)
    const { onset: later } = hits(onset, 0.12, 'due', 40)
    expect(hits(later, 0.12, 'due', 10).struck).toBeGreaterThan(17)
  })
})
