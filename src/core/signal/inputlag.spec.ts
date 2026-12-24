import { describe, expect, it } from 'vitest'

import { rngFor } from '../rng'
import { matchOf, sweepOf, tripOf } from './inputlag'

const RATE = 48000
const WINDOW = 32768
const SINCE = 0.68

// The last window of an input the sweep came back in `trip` seconds after it was
// played, under noise of `noise` amplitude, put through the match.
const matched = (trip: number | null, noise: number) => {
  const rand = rngFor(5)
  const sweep = sweepOf(RATE)
  const match = matchOf(RATE)
  const sound = Float32Array.from(
    { length: WINDOW },
    () => (rand() * 2 - 1) * noise,
  )
  if (trip !== null) {
    const start = WINDOW - Math.round((SINCE - trip) * RATE)
    sweep.forEach((v, i) => {
      if (start + i < WINDOW) sound[start + i]! += v
    })
  }
  // Matched at every fourth sample, which finds the peak within a millisecond
  // and keeps this quick.
  const out = new Float32Array(WINDOW)
  for (let n = 0; n < WINDOW; n += 4) {
    let sum = 0
    for (let k = 0; k < match.length && k <= n; k++)
      sum += match[k]! * sound[n - k]!
    out.fill(sum, n, n + 4)
  }
  return out
}

describe('the delay of an input', () => {
  it('is read from a sweep that comes back under louder noise', () => {
    for (const trip of [0.07, 0.245, 0.38])
      expect(tripOf(matched(trip, 0.01), RATE, SINCE)).toBeCloseTo(trip, 2)
  })

  it('is not known for an input that does not hear the sweep', () => {
    expect(tripOf(matched(null, 0.01), RATE, SINCE)).toBeNull()
    expect(tripOf(new Float32Array(WINDOW), RATE, SINCE)).toBeNull()
  })

  it('is timed with a sweep too quiet to notice', () => {
    const loudest = Math.max(...sweepOf(RATE))
    expect(loudest).toBeLessThan(0.005)
    expect(loudest).toBeGreaterThan(0.004)
  })
})
