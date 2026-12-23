import { expect, test } from 'vitest'

import { ACTIVE_HEIGHT, FSC } from './constants'
import { lineLoopValues } from './lineloop'

// The turn line_loop.wgsl gives the colour on each lap, in degrees.
const turn = (delayNs: number) =>
  lineLoopValues({ gain: 1, feed: 0.1, delayNs, driftNs: 0 }).lineLoopDelay * 90

test('a nanosecond of delay turns the hue 1.3 degrees a line', () => {
  expect(turn(1)).toBeCloseTo(1.29, 2)
})

test('the hue comes back round one subcarrier cycle out, at 279 ns', () => {
  expect(turn(1e9 / FSC)).toBeCloseTo(360, 6)
  expect(turn(279.4) - 360).toBeLessThan(0.1)
})

test('the stock drift turns the hue more than a full circle down the picture', () => {
  const { lineLoopDrift } = lineLoopValues({
    gain: 1,
    feed: 0.1,
    delayNs: 0,
    driftNs: 2,
  })
  expect(lineLoopDrift * 90 * ACTIVE_HEIGHT).toBeGreaterThan(360)
})
