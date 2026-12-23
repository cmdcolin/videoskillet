import { describe, expect, it } from 'vitest'

import { OIL_HZ, OilClock, oilDrag, oilPull, oilRests } from './oilfilm'

const FRAME = 1000 / 60

describe('the oil film', () => {
  it('lies flat until the beam pulls it', () => {
    const clock = new OilClock()
    expect(clock.step(0, 0, 0.1)).toBe(0)
    expect(clock.step(FRAME, 1, 0.1)).toBeGreaterThan(0)
  })

  it('takes the same steps a second at any frame rate', () => {
    for (const hz of [30, 60, 144]) {
      const clock = new OilClock()
      clock.step(0, 1, 0.1)
      let steps = 0
      for (let n = 1; n <= hz; n++) steps += clock.step((n * 1000) / hz, 1, 0.1)
      expect(Math.abs(steps - OIL_HZ)).toBeLessThan(8)
    }
  })

  it('goes on after a pull until the ripples have died, then rests', () => {
    const clock = new OilClock()
    clock.step(0, 1, 0.1)
    expect(clock.step(500, 0, 0.1)).toBeGreaterThan(0)
    expect(clock.step(oilRests(0.1) * 1000 + 1, 0, 0.1)).toBe(0)
  })

  it('takes a bounded number of steps after a long stall', () => {
    const clock = new OilClock()
    clock.step(0, 1, 0.1)
    expect(clock.step(5000, 1, 0.1)).toBeLessThanOrEqual(24)
  })

  it('dies away in the time asked for', () => {
    // One cell on a spring, stepped the way the shader steps the film.
    const settle = 0.2
    let height = 1
    let speed = 0
    let late = 0
    for (let n = 0; n < OIL_HZ * settle * 2; n++) {
      speed = (speed - 0.45 * height) * oilDrag(settle)
      height += speed
      if (n > OIL_HZ * settle * 2 - 20) late = Math.max(late, Math.abs(height))
    }
    expect(late).toBeGreaterThan(0.08)
    expect(late).toBeLessThan(0.2)
  })

  it('pulls far harder at full drive than at half', () => {
    expect(oilPull(1) / oilPull(0.5)).toBe(8)
    expect(oilPull(-1)).toBe(0)
  })
})
