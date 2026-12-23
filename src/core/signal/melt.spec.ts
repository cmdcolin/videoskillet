import { describe, expect, it } from 'vitest'

import { MELT_HZ, MeltClock } from './melt'

const FRAME = 1000 / 60

describe('the melting film', () => {
  it('is set until it is heated, draws back up, and sets again', () => {
    const clock = new MeltClock()
    expect(clock.step(0, 0, 0.04)).toBeNull()
    expect(clock.step(FRAME, 1, 0.04)?.fall).toBeGreaterThan(0)
    const after = clock.step(2 * FRAME, 0, 0.04)
    expect(after?.fall).toBe(0)
    expect(after?.keep).toBeLessThan(1)
    expect(clock.step(2000, 0, 0.04)).toBeNull()
  })

  it('runs other strings on the next kick', () => {
    const clock = new MeltClock()
    const first = clock.step(0, 1, 0.04)?.seed
    clock.step(200, 0, 0.04)
    expect(clock.step(400, 1, 0.04)?.seed).not.toBe(first)
  })

  it('takes the same steps a second at any frame rate', () => {
    for (const hz of [30, 60, 144]) {
      const clock = new MeltClock()
      clock.step(0, 1, 0.04)
      let steps = 0
      for (let n = 1; n <= hz; n++)
        steps += clock.step((n * 1000) / hz, 1, 0.04)?.steps ?? 0
      expect(Math.abs(steps - MELT_HZ)).toBeLessThan(5)
    }
  })
})
