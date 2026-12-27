import { describe, expect, test } from 'vitest'

import { createTubeCamera, mixIn } from './tubeCamera'

import type { Aim } from './tubeCamera'

const WIDE = 108
const HIGH = 88

const STRAIGHT: Aim = {
  zoom: 1,
  turn: 0,
  detail: 0,
  hue: 0,
  colour: 1,
  negative: false,
  mirror: false,
}

const still = () => 0.5

const paint = (
  colour: (x: number, y: number) => readonly [number, number, number],
) => {
  const rgba = new Uint8Array(WIDE * HIGH * 4).fill(255)
  for (let y = 0; y < HIGH; y++)
    for (let x = 0; x < WIDE; x++) rgba.set(colour(x, y), (y * WIDE + x) * 4)
  return rgba
}

const at = (rgba: ArrayLike<number>, x: number, y: number) => {
  const i = (y * WIDE + x) * 4
  return [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!] as const
}

const meanOf = (rgba: ArrayLike<number>) => {
  let sum = 0
  for (let i = 0; i < rgba.length; i++) if (i % 4 !== 3) sum += rgba[i]!
  return sum / (WIDE * HIGH * 3)
}

// A white block left of the middle.
const block = paint((x, y) =>
  x > 20 && x < 40 && y > 30 && y < 58 ? [255, 255, 255] : [0, 0, 0],
)

describe('a camera on the set', () => {
  test('sees what is there, and the other way about in negative', () => {
    const seen = createTubeCamera(WIDE, HIGH, still)(block, STRAIGHT)
    expect(at(seen, 30, 44)[1]).toBeGreaterThan(at(seen, 80, 44)[1] + 80)
    const other = createTubeCamera(
      WIDE,
      HIGH,
      still,
    )(block, {
      ...STRAIGHT,
      negative: true,
    })
    expect(at(other, 30, 44)[1]).toBeLessThan(at(other, 80, 44)[1] - 80)
  })

  test('turns the set half way round, and mirrors its left half', () => {
    const turned = createTubeCamera(
      WIDE,
      HIGH,
      still,
    )(block, {
      ...STRAIGHT,
      turn: 180,
    })
    expect(at(turned, 77, 44)[1]).toBeGreaterThan(at(turned, 30, 44)[1] + 80)
    const both = createTubeCamera(
      WIDE,
      HIGH,
      still,
    )(block, {
      ...STRAIGHT,
      mirror: true,
    })
    expect(at(both, 77, 44)).toEqual(at(both, 30, 44))
  })

  test('turns the set without squashing it', () => {
    // As tall as a quarter of the screen, and a little to the right of the
    // middle, which a quarter turn puts under or over it.
    const seen = createTubeCamera(
      WIDE,
      HIGH,
      still,
    )(
      paint(x => (x > 68 && x < 76 ? [255, 255, 255] : [0, 0, 0])),
      { ...STRAIGHT, turn: 90 },
    )
    const lit = Array.from({ length: HIGH }, (_, y) => at(seen, 54, y)[1])
    const row = lit.indexOf(Math.max(...lit))
    const across = ((72 - (WIDE - 1) / 2) / WIDE) * 4
    expect((Math.abs(row - (HIGH - 1) / 2) / HIGH) * 3).toBeCloseTo(across, 0)
  })

  test('fringes an edge with colour, because its tubes are not one size', () => {
    const seen = createTubeCamera(
      WIDE,
      HIGH,
      still,
    )(
      paint(x => (x > 96 ? [255, 255, 255] : [0, 0, 0])),
      STRAIGHT,
    )
    const spread = Array.from({ length: WIDE }, (_, x) => {
      const rgb = at(seen, x, 44)
      return Math.max(...rgb) - Math.min(...rgb)
    })
    expect(Math.max(...spread)).toBeGreaterThan(40)
    expect(spread[54]).toBeLessThan(2)
  })

  test.each([0, 255])(
    'opens or shuts its iris on a set that is all %i, until something grows',
    level => {
      let seed = 1
      const random = () => {
        seed = (seed * 1_664_525 + 1_013_904_223) % 2 ** 32
        return seed / 2 ** 32
      }
      const look = createTubeCamera(WIDE, HIGH, random)
      let rgba: ArrayLike<number> = paint(() => [level, level, level])
      for (let lap = 0; lap < 40; lap++)
        rgba = look(rgba, { ...STRAIGHT, zoom: 0.93, turn: 5, colour: 1.5 })
      expect(meanOf(rgba)).toBeGreaterThan(40)
      expect(meanOf(rgba)).toBeLessThan(200)
      const levels = Array.from(rgba).filter((_, i) => i % 4 === 1)
      expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(120)
    },
  )
})

test('mixes a share of a picture in', () => {
  const seen = new Uint8ClampedArray([0, 100, 200, 255])
  const picture = new Uint8ClampedArray([100, 100, 100, 255])
  expect([...mixIn(seen, picture, 0)]).toEqual([...seen])
  expect([...mixIn(seen, picture, 0.5)]).toEqual([50, 100, 150, 255])
})
