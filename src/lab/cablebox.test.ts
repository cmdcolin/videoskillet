import { describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { boxControls, decodesLook } from './cablebox'
import { SCRAMBLED, SCRAMBLED_INVERTED, SCRAMBLED_ROLLING } from './looks'

describe('the decoder box', () => {
  test('decodes the carrier-gate system and no other', () => {
    expect(decodesLook(SCRAMBLED.patch)).toBe(true)
    expect(decodesLook(SCRAMBLED_INVERTED.patch)).toBe(false)
    expect(decodesLook(SCRAMBLED_ROLLING.patch)).toBe(false)
    expect(decodesLook({})).toBe(false)
  })

  test('gives the set its lock back once it decodes', () => {
    const on = boxControls(true, 2, SCRAMBLED.patch)
    expect(on.decoderDb).toBeGreaterThan(0)
    expect(on.hvSagUs).toBe(DEFAULT_CONTROLS.hvSagUs)
    expect(on.syncSlicer).toBe(DEFAULT_CONTROLS.syncSlicer)
    expect(on.hHold).toBe(DEFAULT_CONTROLS.hHold)
  })

  test('puts the lock trouble back when switched off', () => {
    const off = boxControls(false, 2, SCRAMBLED.patch)
    expect(off.decoderDb).toBe(0)
    expect(off.hvSagUs).toBe(SCRAMBLED.patch.hvSagUs)
    expect(off.syncSlicer).toBe(SCRAMBLED.patch.syncSlicer)
  })

  test('leaves the lock of a channel it cannot decode alone', () => {
    const on = boxControls(true, 2, SCRAMBLED_INVERTED.patch)
    expect(on).not.toHaveProperty('hvSagUs')
    expect(on).not.toHaveProperty('syncSlicer')
    expect(on.decoderDb).toBe(0)
  })
})
