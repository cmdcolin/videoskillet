import { describe, expect, it } from 'vitest'

import { ArcClock } from './staticarc'

const FRAME = 1000 / 60

describe('static on the film', () => {
  it('runs out to its reach over a few frames, then fades and is gone', () => {
    const clock = new ArcClock()
    expect(clock.step(0, 0, 0.15)).toBeNull()
    const reach = [1, 2, 3, 4, 5].map(
      n => clock.step(n * FRAME, 1, 0.15)?.reach ?? 0,
    )
    expect(reach[0]).toBeLessThan(0.5)
    expect(reach.at(-1)).toBe(1)
    expect(clock.step(12 * FRAME, 0, 0.15)?.light).toBeLessThan(1)
    expect(clock.step(3000, 0, 0.15)).toBeNull()
  })

  it('lays out a new sheet and changes colour on every kick', () => {
    const clock = new ArcClock()
    const arcs = Array.from({ length: 60 }, (_, n) =>
      clock.step(n * FRAME, 0.82 ** (n % 30), 0.15),
    )
    expect(arcs.flatMap((a, n) => (a?.fresh ? [n] : []))).toEqual([0, 30])
    expect(arcs[0]?.hue).not.toBe(arcs[30]?.hue)
  })

  it('crawls while it is held, without starting again', () => {
    const clock = new ArcClock()
    clock.step(0, 0.3, 0.15)
    const a = clock.step(500, 0.3, 0.15)
    const b = clock.step(600, 0.3, 0.15)
    expect(a?.fresh).toBe(false)
    expect(b?.seed).toBeGreaterThan(a?.seed ?? Infinity)
    // The search for new ways across is shorter once the sheet is laid out.
    expect(b?.steps).toBeLessThan(clock.step(1000, 1, 0.15)?.steps ?? 0)
  })
})
