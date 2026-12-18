import { expect, test } from 'vitest'

import { genlockPhase } from './uniforms'

test('the genlock phase steps in whole subcarrier cycles and line pairs', () => {
  for (const us of [-31.7, -3.3, 0.1, 2.5, 17.9]) {
    for (const lines of [-191, -2, 1, 7, 240]) {
      const { bLockH, bLockRows } = genlockPhase(us, lines)
      expect(Math.abs(bLockH % 4)).toBe(0)
      expect(Math.abs(bLockRows % 2)).toBe(0)
    }
  }
  expect(genlockPhase(0, 0)).toEqual({ bLockH: 0, bLockRows: 0 })
})
