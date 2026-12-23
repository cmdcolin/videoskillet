import { expect, test } from 'vitest'

import { FSC, SAMPLE_RATE } from './constants'
import { misfireValues } from './misfire'

const STOCK = {
  mode: 1,
  levelIre: 55,
  noiseIre: 15,
  dashUs: 1.7,
  wanderUs: 2.8,
  pull: 0,
  edgeIre: 40,
  edgeNoiseIre: 6,
}

test('the detector fires above the level on bright and below it on dark', () => {
  expect(misfireValues(STOCK).misfireSide).toBe(1)
  expect(misfireValues({ ...STOCK, mode: 2 }).misfireSide).toBe(-1)
})

test('the detector stays tripped for a sample at least', () => {
  expect(misfireValues({ ...STOCK, dashUs: 0 }).misfireDash).toBe(1)
})

test('wander is in samples, four to a turn of the subcarrier', () => {
  const cycleUs = 1e6 / FSC
  expect(
    misfireValues({ ...STOCK, wanderUs: cycleUs }).misfireWander,
  ).toBeCloseTo(SAMPLE_RATE / FSC, 9)
})
