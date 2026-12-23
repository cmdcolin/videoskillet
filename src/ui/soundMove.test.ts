import { expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { MOVE_WITH_SOUND, takenBack, TAPE_WEAR } from './soundMove'

const before = { ...DEFAULT_CONTROLS, chromaGain: 1.4 }
const added = { ...MOVE_WITH_SOUND, ...TAPE_WEAR }
const moved = { ...before, ...added }

test('the board is as it was once the sound is off', () => {
  expect({ ...moved, ...takenBack({ added, before }, moved) }).toEqual(before)
})

test('a slider moved since then stays where it was put', () => {
  const board = { ...moved, audioTear: 90, tintDeg: 20 }
  expect({ ...board, ...takenBack({ added, before }, board) }).toEqual({
    ...before,
    audioTear: 90,
    tintDeg: 20,
  })
})

test('a preset picked since then keeps the wear it shares with the sound', () => {
  const preset = { ...DEFAULT_CONTROLS, ...TAPE_WEAR }
  expect(takenBack({ added, before }, preset)).toEqual({})
})
