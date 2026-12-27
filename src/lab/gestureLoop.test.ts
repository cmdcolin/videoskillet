import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { CYCLE_MS, KICK_HOLD_MS } from './cycle'
import { createGestureLoop, LONGEST_MS } from './gestureLoop'

let clock = 0
const frames: FrameRequestCallback[] = []

beforeEach(() => {
  clock = 0
  frames.length = 0
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    frames.push(f)
    return frames.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames.length = 0
  })
})

afterEach(() => vi.unstubAllGlobals())

const tick = (ms: number) => {
  clock += ms
  const due = frames.splice(0)
  for (const f of due) f(clock)
}

const recorded = () => {
  const loop = createGestureLoop(() => clock)
  const seen: { x: number; y: number }[] = []
  loop.drive(at => seen.push(at))
  loop.toggle()
  loop.hand({ x: 0, y: 0 })
  clock += 100
  loop.hand({ x: 1, y: 0.5 })
  loop.toggle()
  return { loop, seen }
}

describe('the move recorder', () => {
  test('arms, records the hand and plays the move back', () => {
    const { loop, seen } = recorded()
    expect(loop.state).toBe('playing')
    tick(50)
    expect(seen.at(-1)?.x).toBeCloseTo(0.5)
    expect(seen.at(-1)?.y).toBeCloseTo(0.25)
  })

  test('plays the move round again after its last point', () => {
    const { seen } = recorded()
    tick(160)
    expect(seen.at(-1)?.x).toBeCloseTo(0.2)
  })

  test('lets the hand take the control back from the loop', () => {
    const { loop, seen } = recorded()
    loop.hand({ x: 0.3, y: 0.3 })
    expect(loop.state).toBe('idle')
    tick(50)
    expect(seen).toHaveLength(0)
  })

  test('stops on the button', () => {
    const { loop } = recorded()
    loop.toggle()
    expect(loop.state).toBe('idle')
  })

  test('goes back to idle when nothing was recorded', () => {
    const loop = createGestureLoop(() => clock)
    loop.toggle()
    loop.toggle()
    expect(loop.state).toBe('idle')
  })

  test('starts playing by itself when a recording runs too long', () => {
    const loop = createGestureLoop(() => clock)
    loop.toggle()
    loop.hand({ x: 0, y: 0 })
    clock += LONGEST_MS
    loop.hand({ x: 1, y: 1 })
    expect(loop.state).toBe('playing')
  })
})

describe('a cycle', () => {
  const cycling = (from = { x: 0.9, y: 0.5 }) => {
    const loop = createGestureLoop(() => clock)
    const seen: { x: number; y: number }[] = []
    loop.drive(to => seen.push(to))
    loop.cycle(from)
    return { loop, seen }
  }

  test('starts where the control stands and comes round to it', () => {
    const { seen } = cycling()
    tick(0)
    expect(seen.at(-1)).toEqual({ x: 0.9, y: 0.5 })
    tick(CYCLE_MS / 4)
    expect(seen.at(-1)?.x).toBeCloseTo(0.5)
    expect(seen.at(-1)?.y).toBeCloseTo(0.1)
    tick((CYCLE_MS * 3) / 4)
    expect(seen.at(-1)?.x).toBeCloseTo(0.9)
    expect(seen.at(-1)?.y).toBeCloseTo(0.5)
  })

  test('takes a wide circle from the middle, and stays on the surface from a corner', () => {
    for (const from of [
      { x: 0.5, y: 0.5 },
      { x: 1, y: 1 },
    ]) {
      const { loop, seen } = cycling(from)
      for (let i = 0; i < 60; i++) tick(CYCLE_MS / 30)
      const lap = seen.slice(30)
      const across = lap.map(to => to.x)
      expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.55)
      for (const { x, y } of lap) {
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0)
        expect(Math.max(x, y)).toBeLessThanOrEqual(1)
      }
      loop.stop()
    }
  })

  test('stops on its button and under the hand', () => {
    const { loop, seen } = cycling()
    expect(loop.running).toBe(true)
    loop.cycle({ x: 0, y: 0 })
    expect(loop.state).toBe('idle')
    loop.cycle({ x: 0, y: 0 })
    loop.hand({ x: 0.2, y: 0.2 })
    expect(loop.state).toBe('idle')
    tick(50)
    expect(seen).toHaveLength(0)
  })

  test('gives way to a recording', () => {
    const { loop, seen } = cycling()
    loop.toggle()
    expect(loop.state).toBe('recording')
    tick(50)
    expect(seen).toHaveLength(0)
  })

  test('jumps on a kick, holds there, and goes on by itself after a break', () => {
    const { loop, seen } = cycling()
    tick(CYCLE_MS / 4)
    const before = seen.at(-1)!
    loop.kick()
    const thrown = seen.at(-1)!
    expect(
      Math.hypot(thrown.x - before.x, thrown.y - before.y),
    ).toBeGreaterThan(0.7)
    tick(500)
    expect(seen.at(-1)).toEqual(thrown)
    loop.kick()
    expect(seen.at(-1)).not.toEqual(thrown)
    const next = seen.at(-1)!
    tick(KICK_HOLD_MS)
    expect(seen.at(-1)).toEqual(next)
    tick(200)
    expect(seen.at(-1)).not.toEqual(next)
  })

  test('leaves a control that is not cycling alone on a kick', () => {
    const { loop, seen } = recorded()
    loop.kick()
    loop.stop()
    loop.kick()
    expect(seen).toHaveLength(0)
  })
})
