import { expect, test } from 'vitest'

import { isBad, toggledMode } from './contactMode'

import type { Contact } from './contactMode'

test.each([
  [0, true, false],
  [1, false, true],
  [2, true, true],
  [3, false, false],
  [4, false, false],
])('mode %i marks the pin %s and the shield %s', (mode, pin, shield) => {
  expect(isBad(mode, 'pin')).toBe(pin)
  expect(isBad(mode, 'shield')).toBe(shield)
})

test.each<[number, Contact, number]>([
  [0, 'shield', 2],
  [1, 'pin', 2],
  [2, 'pin', 1],
  [2, 'shield', 0],
  [0, 'pin', 0],
  [1, 'shield', 1],
  [3, 'pin', 0],
  [4, 'shield', 1],
])('pressing from mode %i on the %s gives mode %i', (mode, contact, next) => {
  expect(toggledMode(mode, contact)).toBe(next)
})
