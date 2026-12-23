import { describe, expect, it } from 'vitest'

import { BURN_HZ, BurnClock } from './filmburn'

const FRAME = 1000 / 60

describe('the film burn', () => {
  it('shows the true print until the lamp is turned up', () => {
    const clock = new BurnClock()
    expect(clock.step(0, 0)).toBeNull()
    expect(clock.step(FRAME, 1)).toMatchObject({ print: 1, catching: true })
    expect(clock.step(200, 0)).toMatchObject({ print: 1, catching: false })
  })

  it('burns through to a new print on every kick', () => {
    const clock = new BurnClock()
    const prints = Array.from(
      { length: 90 },
      (_, n) => clock.step(n * FRAME, 0.82 ** (n % 30))?.print,
    )
    expect([...new Set(prints)]).toEqual([1, 2, 3])
  })

  it('puts the true print back once the lamp has been out a while', () => {
    const clock = new BurnClock()
    clock.step(0, 1)
    let last = clock.step(FRAME, 0)
    expect(last?.print).toBe(1)
    const prints = new Set<number>()
    for (let t = 2 * FRAME; t < 6000; t += FRAME) {
      last = clock.step(t, 0)
      if (last !== null) prints.add(last.print)
    }
    expect([...prints]).toEqual([1, 2])
    expect(last).toBeNull()
  })

  it('takes the same steps a second at any frame rate', () => {
    for (const hz of [30, 60, 144]) {
      const clock = new BurnClock()
      clock.step(0, 1)
      let steps = 0
      for (let n = 1; n <= hz; n++)
        steps += clock.step((n * 1000) / hz, 1)?.steps ?? 0
      expect(Math.abs(steps - BURN_HZ)).toBeLessThan(8)
    }
  })
})
