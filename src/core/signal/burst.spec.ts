import { describe, expect, it } from 'vitest'

import { BurstLoop, LAP_HZ, MAX_LAPS } from './burst'

import type { BurstKnobs, Lap } from './burst'

const KNOBS: BurstKnobs = {
  loop: 0,
  frames: 1,
  reach: 3,
  turnDeg: 0,
  hueHz: 5,
  lifeS: 0.7,
}
const FRAME = 1000 / LAP_HZ

// Runs the loop at 60 frames a second and returns the outlines on the last one.
const run = (
  loop: BurstLoop,
  faders: readonly number[],
  knobs: Partial<BurstKnobs> = {},
  from = 0,
) => {
  faders.forEach((f, i) => loop.step(from + i * FRAME, f, KNOBS.hueHz))
  return loop.laps(from + (faders.length - 1) * FRAME, { ...KNOBS, ...knobs })
}

const open = (n: number) => Array.from({ length: n }, () => 1)
const shut = (n: number) => Array.from({ length: n }, () => 0)

describe('BurstLoop', () => {
  it('throws nothing while the fader is shut', () => {
    expect(run(new BurstLoop(), shut(30))).toEqual([])
  })

  it('throws an outline on every lap the fader is open', () => {
    const laps = run(new BurstLoop(), [...open(5), ...shut(5)])
    expect(laps).toHaveLength(5)
    expect(laps.map(l => l.last)).toEqual([true, false, false, false, false])
  })

  it('grows and wears the older outlines further', () => {
    const laps = run(new BurstLoop(), open(12))
    const zooms = laps.map(l => l.zoom)
    expect(zooms).toEqual(zooms.toSorted((a, b) => a - b))
    const worn = laps.map(l => l.worn)
    expect(worn).toEqual(worn.toSorted((a, b) => a - b))
  })

  it('throws the first outline clear of the subject on the kick', () => {
    const [first] = run(new BurstLoop(), [1])
    expect(first!.zoom).toBeGreaterThan(1.1)
    expect(first!.ageS).toBe(0)
  })

  it('lets every outline go once its life is over', () => {
    expect(run(new BurstLoop(), [...open(5), ...shut(60)])).toEqual([])
  })

  it('reaches the size asked for at the end of an outline’s life', () => {
    const laps = run(new BurstLoop(), [1, ...shut(42)])
    expect(laps[0]!.zoom).toBeCloseTo(1 + KNOBS.reach)
  })

  it('spaces the outlines by the loop’s delay', () => {
    const laps = run(new BurstLoop(), open(12), { frames: 3 })
    expect(laps).toHaveLength(4)
    expect(laps.every(l => !l.last)).toBe(true)
  })

  it('throws the same outlines at half the frame rate', () => {
    const slow = new BurstLoop()
    for (let i = 0; i <= 10; i += 2) slow.step(i * FRAME, 1, KNOBS.hueHz)
    const rounded = (laps: Lap[]) =>
      laps.map(l => ({ ...l, hue: Math.round(l.hue * 1e6) }))
    expect(rounded(slow.laps(10 * FRAME, KNOBS))).toEqual(
      rounded(run(new BurstLoop(), open(11))),
    )
  })

  it('keeps the hue of an outline in flight when the oscillator is turned', () => {
    const loop = new BurstLoop()
    // Minutes in, a small change of rate is many turns of a clock-based phase.
    const at = 300_000
    loop.step(at, 1, 5)
    const [before] = loop.laps(at, KNOBS)
    loop.step(at + FRAME, 1, 5.1)
    const [next, after] = loop.laps(at + FRAME, { ...KNOBS, hueHz: 5.1 })
    expect(after!.hue).toBeCloseTo(before!.hue)
    expect((next!.hue - after!.hue + 1) % 1).toBeCloseTo(5.1 / LAP_HZ)
  })

  it('gives a fader part way open a worn outline', () => {
    const [half] = run(new BurstLoop(), [0.5])
    const [full] = run(new BurstLoop(), [1])
    expect(half!.worn).toBeGreaterThan(full!.worn)
  })

  it('never hands over more outlines than the shader has room for', () => {
    const laps = run(new BurstLoop(), open(200), { lifeS: 3 })
    expect(laps).toHaveLength(MAX_LAPS)
  })

  it('starts again when the clock runs backwards', () => {
    const loop = new BurstLoop()
    run(loop, open(30), {}, 5000)
    expect(run(loop, [0])).toEqual([])
  })
})
