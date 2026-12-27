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

  test('keeps time from when the move began, and holds its last point to the end of a lap', () => {
    const loop = createGestureLoop(() => clock, {
      lapOf: ms => Math.ceil(ms / 400) * 400,
    })
    const seen: number[] = []
    loop.drive(({ x }) => seen.push(x))
    loop.toggle()
    loop.hand({ x: 0, y: 0 })
    clock += 100
    loop.hand({ x: 1, y: 0 })
    clock += 50
    loop.toggle()
    tick(200)
    expect(seen).toEqual([])
    tick(100)
    tick(300)
    tick(100)
    expect(seen).toEqual([expect.closeTo(0.5), 1, expect.closeTo(0.5)])
  })

  test('keeps each point until the next when it is stepped', () => {
    const loop = createGestureLoop(() => clock, { stepped: true })
    const seen: number[] = []
    loop.drive(({ x }) => seen.push(x))
    loop.toggle()
    loop.hand({ x: 0, y: 0 })
    clock += 100
    loop.hand({ x: 1, y: 0 })
    loop.toggle()
    tick(99)
    tick(1)
    expect(seen).toEqual([0, 1])
  })

  test('says when it stops playing, and not when it never began', () => {
    const loop = createGestureLoop(() => clock)
    const stopped = vi.fn()
    loop.drive(() => {}, stopped)
    loop.toggle()
    loop.stop()
    expect(stopped).not.toHaveBeenCalled()
    loop.toggle()
    loop.hand({ x: 0, y: 0 })
    clock += 100
    loop.hand({ x: 1, y: 0 })
    loop.toggle()
    expect(stopped).not.toHaveBeenCalled()
    loop.hand({ x: 0, y: 0 })
    expect(stopped).toHaveBeenCalledTimes(1)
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
