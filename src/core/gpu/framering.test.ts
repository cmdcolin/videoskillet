import { describe, expect, it } from 'vitest'

import { RING_FRAMES, RingClock } from './framering'

// Runs the clock at 60 frames a second from `from` to `to` ms and returns what
// was shown on each frame, as the time the shown ring frame was recorded.
const taken = new WeakMap<RingClock, Map<number, number>>()
function run(clock: RingClock, from: number, to: number) {
  const stamps = taken.get(clock) ?? new Map<number, number>()
  taken.set(clock, stamps)
  const shown: (number | null)[] = []
  for (let now = from; now < to; now += 1000 / 60) {
    const at = clock.record(now)
    if (at !== null) stamps.set(at, now)
    const s = clock.show(now)
    shown.push(s === null ? null : stamps.get(s)!)
  }
  return shown
}

describe('RingClock', () => {
  it('records at 30 Hz under a 60 Hz clock', () => {
    const clock = new RingClock()
    let n = 0
    for (let f = 0; f < 60; f++) if (clock.record((f * 1000) / 60) !== null) n++
    expect(n).toBe(30)
  })

  it('shows the live picture until a rewind starts', () => {
    const clock = new RingClock()
    expect(run(clock, 0, 1000).every(s => s === null)).toBe(true)
  })

  it('plays the last half second again and returns to live', () => {
    const clock = new RingClock()
    run(clock, 0, 1000)
    clock.play(1000, { seconds: 0.5 })
    const shown = run(clock, 1000, 1600)
    const played = shown.filter(s => s !== null)
    expect(played[0]).toBeGreaterThan(430)
    expect(played[0]).toBeLessThan(530)
    expect(played.at(-1)).toBeGreaterThan(900)
    expect(played.at(-1)).toBeLessThan(1000)
    expect(played.toSorted((a, b) => a - b)).toEqual(played)
    expect(played.length).toBeGreaterThanOrEqual(29)
    expect(played.length).toBeLessThanOrEqual(31)
    expect(shown.at(-1)).toBeNull()
  })

  it('plays backwards from the present', () => {
    const clock = new RingClock()
    run(clock, 0, 1000)
    clock.play(1000, { seconds: 0.5, reverse: true })
    const played = run(clock, 1000, 1500).filter(s => s !== null)
    expect(played[0]).toBeGreaterThan(950)
    expect(played.toSorted((a, b) => b - a)).toEqual(played)
  })

  it('steps evenly through a stretch on a clock of exact frames', () => {
    const clock = new RingClock()
    const at = (f: number) => (f * 1000) / 60
    const frameIn = new Map<number, number>()
    for (let f = 0; f <= 90; f++) {
      const slot = clock.record(at(f))
      if (slot !== null) frameIn.set(slot, f)
    }
    for (let f = 40; f <= 90; f++)
      expect(frameIn.get(clock.at(at(90) - at(90 - f)))).toBe(f - (f % 2))
  })

  it('repeats the stretch', () => {
    const clock = new RingClock()
    run(clock, 0, 1000)
    clock.play(1000, { seconds: 0.25, repeats: 3 })
    const shown = run(clock, 1000, 1800)
    const played = shown.filter(s => s !== null)
    expect(played.length).toBeGreaterThanOrEqual(44)
    expect(played.length).toBeLessThanOrEqual(46)
    expect(Math.min(...played)).toBeGreaterThan(700)
  })

  it('keeps recording under a rewind, so the next one goes over new frames', () => {
    const clock = new RingClock()
    run(clock, 0, 1000)
    clock.play(1000, { seconds: 0.25 })
    run(clock, 1000, 1500)
    clock.play(1500, { seconds: 0.25 })
    const played = run(clock, 1500, 1700).filter(s => s !== null)
    expect(played[0]).toBeGreaterThan(1200)
  })

  it('goes back no further than it has recorded', () => {
    const clock = new RingClock()
    run(clock, 0, 300)
    clock.play(300, { seconds: 2 })
    const played = run(clock, 300, 500).filter(s => s !== null)
    expect(played[0]).toBe(0)
    clock.clear()
    clock.play(500, { seconds: 1 })
    expect(clock.show(500)).toBeNull()
  })

  it('holds two seconds', () => {
    const clock = new RingClock()
    run(clock, 0, 5000)
    clock.play(5000, { seconds: 10 })
    const played = run(clock, 5000, 5100).filter(s => s !== null)
    expect(played[0]).toBeGreaterThan(5000 - (RING_FRAMES + 2) * (1000 / 30))
  })
})
