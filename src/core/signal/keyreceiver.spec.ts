import { describe, expect, it } from 'vitest'

import { KEY_FLAT_KHZ, KEY_LOST_KHZ, keyMiss } from './keyreceiver'

describe('keyMiss', () => {
  it('hears every pulse inside the flat top, either side', () => {
    expect(keyMiss(0)).toBe(0)
    expect(keyMiss(KEY_FLAT_KHZ)).toBe(0)
    expect(keyMiss(-KEY_FLAT_KHZ)).toBe(0)
  })

  it('misses more pulses the further off it is tuned, and all past the skirt', () => {
    const half = (KEY_FLAT_KHZ + KEY_LOST_KHZ) / 2
    expect(keyMiss(half)).toBeCloseTo(0.5)
    expect(keyMiss(half + 20)).toBeGreaterThan(keyMiss(half))
    expect(keyMiss(KEY_LOST_KHZ)).toBe(1)
    expect(keyMiss(-400)).toBe(1)
  })
})
