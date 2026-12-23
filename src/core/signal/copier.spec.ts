import { describe, expect, it } from 'vitest'

import { CopierClock, PASSES } from './copier'

const FRAME = 1000 / 60
const KNOBS = { sweepS: 0.25, inkS: 0.35, hueDeg: 120 }

describe('the copier', () => {
  it('sends the lamp down on a kick and is done once the ink has gone', () => {
    const clock = new CopierClock()
    expect(clock.step(0, 0, KNOBS)).toEqual([])
    expect(clock.step(100, 1, KNOBS)).toHaveLength(1)
    expect(clock.step(200, 0, KNOBS)[0]?.ageS).toBeCloseTo(0.1)
    expect(clock.step(1000, 0, KNOBS)).toEqual([])
  })

  it('prints each pass in the next ink, youngest first', () => {
    const clock = new CopierClock()
    clock.step(0, 1, KNOBS)
    clock.step(200, 0, KNOBS)
    const passes = clock.step(400, 1, KNOBS)
    expect(passes.map(p => p.ageS)).toEqual([0, 0.4])
    expect(passes[0]!.hue - passes[1]!.hue).toBeCloseTo(1 / 3)
  })

  it('keeps going while it is held, and never holds too many passes', () => {
    const clock = new CopierClock()
    let started = 0
    for (let n = 0; n < 240; n++) {
      const passes = clock.step(n * FRAME, 1, { ...KNOBS, inkS: 2 })
      expect(passes.length).toBeLessThanOrEqual(PASSES)
      if (passes[0]?.ageS === 0) started += 1
    }
    expect(started).toBeGreaterThan(8)
  })
})
