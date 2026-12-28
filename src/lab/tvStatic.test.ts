import { expect, test } from 'vitest'

import { rngFor } from '../core/rng'
import { paintStatic, SHEET_H, SHEET_W } from './tvStatic'

const px = new Uint8ClampedArray(SHEET_W * SHEET_H * 4)
paintStatic(px, rngFor(1))

const luma = Float32Array.from(
  { length: SHEET_W * SHEET_H },
  (_, n) =>
    0.299 * px[n * 4]! + 0.587 * px[n * 4 + 1]! + 0.114 * px[n * 4 + 2]!,
)
const mean = luma.reduce((sum, v) => sum + v, 0) / luma.length
const moment = (power: number) =>
  luma.reduce((sum, v) => sum + (v - mean) ** power, 0) / luma.length

// How alike two samples are, `step` samples apart in the sheet.
const alike = (step: number) => {
  let sum = 0
  for (let n = 0; n + step < luma.length; n++)
    sum += (luma[n]! - mean) * (luma[n + step]! - mean)
  return sum / (luma.length - step) / moment(2)
}

test('has bright specks over a dark floor, and no even spread', () => {
  expect(moment(3) / moment(2) ** 1.5).toBeGreaterThan(0.3)
})

test('runs along the lines and starts afresh on each one', () => {
  expect(alike(1)).toBeGreaterThan(0.5)
  expect(Math.abs(alike(SHEET_W))).toBeLessThan(0.1)
})
