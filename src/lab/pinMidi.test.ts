import { describe, expect, test } from 'vitest'

import { noteName, readPinMidi } from './pinMidi'

describe('the pin matrix over MIDI', () => {
  test('toggles cells in reading order from C2', () => {
    expect(readPinMidi([0x90, 36, 100], 5, 8)).toEqual({
      kind: 'toggle',
      source: 0,
      knob: 0,
    })
    expect(readPinMidi([0x99, 42, 1], 5, 8)).toEqual({
      kind: 'toggle',
      source: 1,
      knob: 1,
    })
    expect(readPinMidi([0x90, 35, 100], 5, 8)).toBeNull()
    expect(readPinMidi([0x90, 76, 100], 5, 8)).toBeNull()
  })

  test('ignores a note off and a note on at no velocity', () => {
    expect(readPinMidi([0x80, 36, 100], 5, 8)).toBeNull()
    expect(readPinMidi([0x90, 36, 0], 5, 8)).toBeNull()
  })

  test('sets the rates from CC 0 to 3 and the depth from CC 4', () => {
    expect(readPinMidi([0xb0, 2, 127], 5, 8)).toEqual({
      kind: 'rate',
      index: 2,
      amount: 1,
    })
    expect(readPinMidi([0xb3, 4, 0], 5, 8)).toEqual({
      kind: 'depth',
      amount: 0,
    })
    expect(readPinMidi([0xb0, 7, 64], 5, 8)).toBeNull()
  })

  test('names notes as pad controllers do', () => {
    expect(noteName(36)).toBe('C2')
    expect(noteName(61)).toBe('C#4')
  })
})
