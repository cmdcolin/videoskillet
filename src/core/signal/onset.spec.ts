import { describe, expect, it } from 'vitest'

import { kickLevel, SILENT_ONSET, stepOnset } from './onset'

import type { Onset } from './onset'

const FRAMES = 60
const RATE = 48000

const run = (levels: readonly number[], from: Onset = SILENT_ONSET) =>
  levels.reduce<Onset[]>(
    (all, v) => [...all, stepOnset(all.at(-1) ?? from, v)],
    [],
  )

const strikes = (steps: readonly Onset[]) =>
  steps.flatMap((s, i) => (s.hit === 1 ? [i] : []))

describe('the live onset detector', () => {
  it('strikes at full strength on a kick and lets go in a fifth of a second', () => {
    const steps = run([0.1, 0.1, 0.9, ...Array<number>(12).fill(0.9)])
    expect(steps[2]!.hit).toBe(1)
    expect(steps.at(-1)!.hit).toBeLessThan(0.15)
  })

  it('stays down under a loud bass note that holds', () => {
    const steps = run(Array<number>(120).fill(0.9))
    expect(strikes(steps)).toEqual([])
  })

  it('strikes the same on every kick, though some are a third quieter', () => {
    const beat = FRAMES / 2
    const steps = run(
      Array.from({ length: beat * 8 }, (_, i) =>
        i % beat < 6 ? (Math.floor(i / beat) % 2 === 0 ? 0.9 : 0.65) : 0.1,
      ),
    )
    expect(strikes(steps)).toEqual([1, 2, 3, 4, 5, 6, 7].map(b => b * beat))
  })

  it('leaves room noise alone', () => {
    const steps = run(
      Array.from({ length: 300 }, (_, i) => (i % 7 === 0 ? 0.004 : 0.001)),
    )
    expect(strikes(steps)).toEqual([])
  })

  it('reads a tone in the kick’s band and passes over one above it', () => {
    const level = kickLevel()
    const tone = (hz: number) =>
      Float32Array.from(
        { length: 2048 },
        (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE),
      )
    expect(level(tone(65), RATE)).toBeGreaterThan(0.4)
    expect(level(tone(2000), RATE)).toBeLessThan(0.01)
  })
})
