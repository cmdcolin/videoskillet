import { describe, expect, it } from 'vitest'

import { LIQUID_HZ, LiquidClock } from './liquid'

const FRAME = 1000 / 60

describe('the liquid', () => {
  it('rests until it is stirred, runs back, and rests again', () => {
    const clock = new LiquidClock()
    expect(clock.step(0, 0, 0.05)).toBeNull()
    expect(clock.step(FRAME, 1, 0.05)?.push).not.toBe(0)
    const after = clock.step(2 * FRAME, 0, 0.05)
    expect(Math.abs(after?.push ?? 1)).toBe(0)
    expect(after?.keep).toBeLessThan(1)
    expect(clock.step(2000, 0, 0.05)).toBeNull()
  })

  it('turns the other way on the next kick', () => {
    const clock = new LiquidClock()
    const first = clock.step(0, 1, 0.05)?.push ?? 0
    clock.step(200, 0, 0.05)
    const second = clock.step(400, 1, 0.05)?.push ?? 0
    expect(Math.sign(second)).toBe(-Math.sign(first))
  })

  it('does not run back while the hand is all the way down', () => {
    expect(new LiquidClock().step(0, 1, 0.05)?.keep).toBe(1)
  })

  it('takes the same steps a second at any frame rate', () => {
    for (const hz of [30, 60, 144]) {
      const clock = new LiquidClock()
      clock.step(0, 1, 0.05)
      let steps = 0
      for (let n = 1; n <= hz; n++)
        steps += clock.step((n * 1000) / hz, 1, 0.05)?.steps ?? 0
      expect(Math.abs(steps - LIQUID_HZ)).toBeLessThan(4)
    }
  })
})
