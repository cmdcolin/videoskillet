import { describe, expect, it } from 'vitest'

import { rngFor } from '../rng'
import { EAR_RATE, hear } from './songear'
import { BAR } from './songscore'

const FOUR = [0, 4, 8, 12]

interface Part {
  bars: number
  kick: readonly number[]
  clap?: readonly number[]
  hat?: readonly number[]
}

// Mixes a song from its parts: a falling sine for the kick, noise for the clap
// and the hats, and a held bass note under all of it as loud as the kick's
// tail, which is what hides a kick from the live detector.
const song = (bpm: number, begins: number, parts: readonly Part[]) => {
  const step = 15 / bpm
  const bars = parts.flatMap(p => Array.from({ length: p.bars }, () => p))
  const rand = rngFor(5)
  const out = new Float32Array(
    Math.ceil((begins + bars.length * BAR * step) * EAR_RATE),
  )
  const add = (at: number, seconds: number, wave: (t: number) => number) => {
    const from = Math.round(at * EAR_RATE)
    for (let i = 0; i < seconds * EAR_RATE && from + i < out.length; i++)
      out[from + i]! += wave(i / EAR_RATE)
  }
  add(0, out.length / EAR_RATE, t => 0.25 * Math.sin(2 * Math.PI * 55 * t))
  let was = 0
  const hiss = (t: number, size: number, fall: number) => {
    const v = rand() * 2 - 1
    const high = v - was
    was = v
    return high * size * Math.exp(-t * fall)
  }
  bars.forEach((part, bar) => {
    const at = (n: number) => begins + (bar * BAR + n) * step
    for (const n of part.kick)
      add(
        at(n),
        0.3,
        t =>
          0.8 *
          Math.exp(-t * 9) *
          Math.sin(2 * Math.PI * (45 * t + 6 * (1 - Math.exp(-t * 18)))),
      )
    for (const n of part.clap ?? []) add(at(n), 0.2, t => hiss(t, 0.35, 14))
    for (const n of part.hat ?? []) add(at(n), 0.05, t => hiss(t, 0.15, 80))
  })
  return out
}

const stepsOf = (
  parts: readonly Part[],
  voice: (p: Part) => readonly number[],
) =>
  parts
    .flatMap(p => Array.from({ length: p.bars }, () => p))
    .flatMap((p, bar) => voice(p).map(n => bar * BAR + n))

const TECHNO: readonly Part[] = [
  { bars: 8, kick: FOUR, hat: [2, 6, 10, 14] },
  { bars: 4, kick: [], hat: [2, 6, 10, 14] },
  { bars: 8, kick: FOUR, clap: [4, 12], hat: [2, 6, 10, 14] },
]

describe('hear', () => {
  const heard = hear(song(133, 0.31, TECHNO))!

  it('finds the tempo and the moment the first bar starts', () => {
    expect(heard.bpm).toBeCloseTo(133, 1)
    expect(Math.abs(heard.start! - 0.31)).toBeLessThan(0.006)
  })

  it('finds every kick under a held bass note, and none in the break', () => {
    expect(heard.kick).toEqual(stepsOf(TECHNO, p => p.kick))
  })

  it('takes the claps as the backbeat, and the offbeat hats where none plays', () => {
    expect(heard.backbeat).toEqual(stepsOf(TECHNO, p => p.clap ?? p.hat ?? []))
  })

  it('finds a broken kick between the beats', () => {
    const parts = [
      { bars: 16, kick: [0, 6, 10], clap: [4, 12], hat: [2, 6, 10, 14] },
    ]
    const broken = hear(song(120, 0.1, parts))!
    expect(broken.bpm).toBeCloseTo(120, 1)
    // The break has no change to place its bars by, so compare the spacing.
    const gaps = (steps: readonly number[]) =>
      steps.slice(1).map((s, i) => s - steps[i]!)
    expect(
      gaps(broken.kick)
        .slice(0, 12)
        .toSorted((a, b) => a - b),
    ).toEqual(
      gaps(stepsOf(parts, p => p.kick))
        .slice(0, 12)
        .toSorted((a, b) => a - b),
    )
  })

  it('hears no score in kicks that keep no time, or in a held chord', () => {
    const rand = rngFor(9)
    const loose = new Float32Array(EAR_RATE * 40)
    for (let at = 0.3; at < 39; at += 0.25 + rand() * 0.6)
      for (let i = 0; i < 0.3 * EAR_RATE; i++) {
        const t = i / EAR_RATE
        const k = Math.round(at * EAR_RATE) + i
        if (k < loose.length)
          loose[k]! +=
            Math.exp(-t * 9) *
            Math.sin(2 * Math.PI * (45 * t + 6 * (1 - Math.exp(-t * 18))))
      }
    expect(hear(loose)).toBeNull()
    expect(
      hear(
        loose.map((_, i) => 0.3 * Math.sin((2 * Math.PI * 110 * i) / EAR_RATE)),
      ),
    ).toBeNull()
    expect(hear(new Float32Array(EAR_RATE * 20))).toBeNull()
  })

  it('starts the beat on the kick when a softer bass note plays on every other sixteenth', () => {
    const step = 15 / 138
    const begins = 0.3
    const out = new Float32Array(
      Math.ceil((begins + 16 * BAR * step) * EAR_RATE),
    )
    for (let n = 0; n < 16 * BAR; n++) {
      const from = Math.round((begins + n * step) * EAR_RATE)
      const seconds = n % 4 === 0 ? 0.3 : step * 0.9
      for (let i = 0; i < seconds * EAR_RATE && from + i < out.length; i++) {
        const t = i / EAR_RATE
        const edge = Math.min(1, t / 0.004, (seconds - t) / 0.004)
        out[from + i]! +=
          n % 4 === 0
            ? 0.8 *
              Math.exp(-t * 9) *
              Math.sin(2 * Math.PI * (48 * t + 6 * (1 - Math.exp(-t * 18))))
            : 0.35 *
              edge *
              (Math.sin(2 * Math.PI * 55 * t) +
                0.4 * Math.sin(2 * Math.PI * 110 * t))
      }
    }
    const rolling = hear(out)!
    const beat = 4 * step
    const off = (rolling.start! + rolling.kick[0]! * step - begins) / beat
    expect(Math.abs(off - Math.round(off)) * beat).toBeLessThan(0.02)
  })
})
