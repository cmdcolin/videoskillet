import { expect, test } from 'vitest'

import { headAt, startOf, stripsRead } from './tapeTracks'

test('the strips cover the picture from top to bottom with no gaps', () => {
  for (const pull of [0, 0.5, 2, 5, 14, 50, 62])
    for (const whole of [0, 0.42, 1]) {
      const strips = stripsRead(pull, whole)
      expect(strips[0]!.top).toBeCloseTo(0)
      expect(strips.at(-1)!.bottom).toBeCloseTo(1)
      for (const [i, strip] of strips.entries()) {
        expect(strip.bottom).toBeGreaterThan(strip.top)
        if (i > 0) expect(strip.top).toBeCloseTo(strips[i - 1]!.bottom)
      }
    }
})

test('the head is on the track each strip came from', () => {
  for (const { track, top, bottom } of stripsRead(14, 0.42))
    for (const share of [0.01, 0.99])
      expect(
        Math.round(headAt(14, 0.42, top + share * (bottom - top))) + 0,
      ).toBe(track)
})

test('a harder pull crosses more tracks, and none crosses one', () => {
  expect(stripsRead(0, 0.42)).toHaveLength(1)
  expect(stripsRead(5, 0.42).length).toBeLessThan(stripsRead(14, 0.42).length)
})

test('the part that stays whole starts on time and the others within half', () => {
  expect(startOf(0)).toBe(0)
  for (let track = -62; track <= 62; track++)
    expect(Math.abs(startOf(track))).toBeLessThanOrEqual(0.5)
})
