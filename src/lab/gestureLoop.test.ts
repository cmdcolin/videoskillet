import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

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

  test('holds its last point to the end of a lap that is longer', () => {
    const loop = createGestureLoop(
      () => clock,
      ms => Math.ceil(ms / 400) * 400,
    )
    const seen: number[] = []
    loop.drive(({ x }) => seen.push(x))
    loop.toggle()
    loop.hand({ x: 0, y: 0 })
    clock += 100
    loop.hand({ x: 1, y: 0 })
    loop.toggle()
    tick(350)
    tick(100)
    expect(seen).toEqual([1, expect.closeTo(0.5)])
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
