import { expect, it } from 'vitest'

import { LINES } from '../signal/constants'
import { vOscHz } from './uniforms'

const rollLines = (hz: number) => LINES * (60 / hz - 1)

it('keeps the vertical oscillator turning however far a kick pulls it', () => {
  for (let rest = 11; rest <= 180; rest += 0.5) {
    for (let pull = 0; pull <= 32; pull += 0.05) {
      expect(vOscHz(rest, pull)).toBeGreaterThanOrEqual(11)
    }
  }
})

it('leaves a pull that stays above the floor alone', () => {
  expect(vOscHz(60, 5)).toBe(55)
})

it('leaves a set resting under the floor at its own rate', () => {
  expect(vOscHz(10, 0)).toBe(10)
  expect(vOscHz(10, 10)).toBe(10)
})

it('rolls the picture at the floor instead of holding it still', () => {
  const turn = Math.abs(rollLines(vOscHz(20, 20))) % LINES
  expect(turn).toBeGreaterThan(20)
  expect(turn).toBeLessThan(LINES - 20)
})
