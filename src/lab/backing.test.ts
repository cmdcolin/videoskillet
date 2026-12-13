import { describe, expect, test } from 'vitest'

import { backingOf } from './backing'

const W = 40
const H = 30

const frame = (
  edge: readonly [number, number, number],
  middle: readonly [number, number, number],
) => {
  const rgba = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const inside = x > 8 && x < W - 8 && y > 8
      const [r, g, b] = inside ? middle : edge
      rgba.set([r, g, b, 255], (y * W + x) * 4)
    }
  }
  return rgba
}

describe('the backing read off the edges of a frame', () => {
  test('lands a pure green screen where the keyer expects green', () => {
    const backing = backingOf(frame([0, 255, 0], [255, 220, 180]), W, H)
    expect(backing.hueDeg).toBe(241)
    expect(backing.saturation).toBeCloseTo(0.59, 2)
  })

  test('ignores a subject standing in the middle and at the bottom', () => {
    const blue = backingOf(frame([0, 0, 255], [255, 0, 0]), W, H)
    expect(blue.hueDeg).toBe(347)
  })

  test('sets the clip at half the backing saturation', () => {
    const backing = backingOf(frame([0, 255, 0], [0, 0, 0]), W, H)
    expect(backing.clip).toBeCloseTo(backing.saturation / 2, 6)
  })

  test('keeps a grey wall above a floor that stops noise keying', () => {
    expect(backingOf(frame([128, 128, 128], [0, 0, 0]), W, H).clip).toBe(0.01)
  })
})
