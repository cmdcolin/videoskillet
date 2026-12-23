import { describe, expect, it } from 'vitest'

import { Strikes } from './strikes'

const FRAME = 1000 / 60

// Frames the control held `drive(n)` for, and the ones that struck.
const struck = (
  frames: number,
  drive: (n: number) => number,
  perS = 0,
  strikes = new Strikes(),
) =>
  Array.from({ length: frames }, (_, n) => n).filter(n =>
    strikes.step(n * FRAME, drive(n), perS),
  )

// A kick through the modulation bay, on a resting level.
const kicks =
  (every: number, rest = 0) =>
  (n: number) =>
    Math.min(1, rest + 0.82 ** (n % every))

describe('strikes', () => {
  it('comes once for each kick', () => {
    expect(struck(90, kicks(30))).toEqual([0, 30, 60])
  })

  it('comes for a kick that lands on a control already up', () => {
    expect(struck(90, kicks(30, 0.4))).toEqual([0, 30, 60])
  })

  it('counts a kick that climbs over a few frames as one', () => {
    expect(struck(30, n => Math.min(1, n * 0.3))).toEqual([1])
  })

  it('ignores a control at rest and one that drifts up', () => {
    expect(struck(120, () => 0, 4)).toEqual([])
    expect(struck(60, n => n * 0.002)).toEqual([])
  })

  it('repeats while the control is held, faster the further up it is', () => {
    expect(struck(120, () => 0.2, 4)).toHaveLength(1)
    expect(struck(120, () => 1, 4.01)).toHaveLength(8)
  })

  it('starts again when the clock runs backwards', () => {
    const strikes = new Strikes()
    strikes.step(5000, 1, 0)
    expect(strikes.step(0, 1, 0)).toBe(true)
    expect(strikes.ageS(500)).toBeCloseTo(0.5)
  })
})
