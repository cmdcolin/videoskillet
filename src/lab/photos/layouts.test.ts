import { describe, expect, test } from 'vitest'

import {
  DECODER_KNOB,
  DECODER_SIZE,
  DIMMER_HANDLE,
  DIMMER_PADDLE,
  DIMMER_SIZE,
  MIXER_GAIN_DOT,
  MIXER_GAIN_KNOB,
  MIXER_SIZE,
  MIXER_TBAR,
  REMOTE_KEYS,
  REMOTE_SIZE,
} from './layouts'

import type { Box, PhotoSize } from '../PhotoDevice'

const overlap = (a: Box, b: Box) =>
  Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0 &&
  Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0

const inside = (
  [left, top, right, bottom]: Box,
  { width, height }: PhotoSize,
) => left >= 0 && top >= 0 && right <= width && bottom <= height

const layouts: readonly (readonly [string, PhotoSize, Record<string, Box>])[] =
  [
    ['remote', REMOTE_SIZE, REMOTE_KEYS],
    ['dimmer paddle', DIMMER_SIZE, { paddle: DIMMER_PADDLE }],
    ['mixer', MIXER_SIZE, { gain: MIXER_GAIN_KNOB }],
  ]

describe('the click targets measured on each device photo', () => {
  for (const [name, size, keys] of layouts) {
    describe(name, () => {
      const entries = Object.entries(keys)

      test('keeps every target inside the photo', () => {
        for (const [key, box] of entries)
          expect([key, inside(box, size)]).toEqual([key, true])
      })

      test('gives every target some area', () => {
        for (const [key, [left, top, right, bottom]] of entries)
          expect([key, right > left && bottom > top]).toEqual([key, true])
      })

      test('lets no two targets overlap', () => {
        const clashes = entries.flatMap(([a, boxA], i) =>
          entries
            .slice(i + 1)
            .filter(([, boxB]) => overlap(boxA, boxB))
            .map(([b]) => `${a} and ${b}`),
        )
        expect(clashes).toEqual([])
      })
    })
  }

  test('keeps the dimmer handle on its plate at both ends of its travel', () => {
    const { left, width, height, topAtFull, topAtOff } = DIMMER_HANDLE
    expect(left + width).toBeLessThanOrEqual(DIMMER_SIZE.width)
    expect(topAtFull).toBeLessThan(topAtOff)
    expect(topAtOff + height).toBeLessThanOrEqual(DIMMER_PADDLE[1])
  })

  test('keeps the T-bar and the gain dot on the mixer at both ends', () => {
    const { handle, arm, travel } = MIXER_TBAR
    const { centre, radius } = MIXER_GAIN_DOT
    expect(handle.left).toBeGreaterThanOrEqual(0)
    expect(handle.left + handle.width).toBeLessThanOrEqual(MIXER_SIZE.width)
    expect(handle.top + travel + handle.height / 2).toBeLessThan(arm.foot)
    expect(arm.foot).toBeLessThanOrEqual(MIXER_SIZE.height)
    expect(centre.x + radius).toBeLessThanOrEqual(MIXER_SIZE.width)
    expect(centre.y - radius).toBeGreaterThanOrEqual(0)
  })

  test('puts the gain dot inside the GAIN knob target, clear of the T-bar', () => {
    const { centre, radius } = MIXER_GAIN_DOT
    const [left, top, right, bottom] = MIXER_GAIN_KNOB
    expect(centre.x - radius).toBeGreaterThan(left)
    expect(centre.x + radius).toBeLessThan(right)
    expect(centre.y - radius).toBeGreaterThan(top)
    expect(centre.y + radius).toBeLessThan(bottom)
    expect(bottom).toBeLessThan(MIXER_TBAR.handle.top)
  })

  test('keeps the decoder knob on its photo', () => {
    const { centre, diameter } = DECODER_KNOB
    expect(centre.x + diameter / 2).toBeLessThanOrEqual(DECODER_SIZE.width)
    expect(centre.y + diameter / 2).toBeLessThanOrEqual(DECODER_SIZE.height)
    expect(centre.x - diameter / 2).toBeGreaterThanOrEqual(0)
    expect(centre.y - diameter / 2).toBeGreaterThanOrEqual(0)
  })
})
