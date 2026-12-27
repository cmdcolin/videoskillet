import { describe, expect, test } from 'vitest'

import { createBeltedSet } from './beltedSet'
import { formatAt, samplesIn, writeSound } from './soundPicture'

import type { BeltedSet } from './beltedSet'

const RATE = 48_000
const FORMAT = formatAt(RATE)
const { wide, high } = FORMAT
const FRAME = samplesIn(FORMAT)
const PIECE = 1024
const STEPS = 8

// Red on the left and blue on the right, over a grey that says which frame.
const frameOf = (grey: number) => {
  const rgba = new Uint8ClampedArray(wide * high * 4).fill(255)
  for (let i = 0; i < wide * high; i++) {
    const x = i % wide
    rgba.set(
      x < wide / 3
        ? [200, 40, 40]
        : x > (2 * wide) / 3
          ? [40, 40, 200]
          : [grey, grey, grey],
      i * 4,
    )
  }
  return rgba
}

const cut = (greys: readonly number[]) => {
  const l = new Float32Array(FRAME * greys.length)
  const r = new Float32Array(FRAME * greys.length)
  greys.forEach((grey, i) =>
    writeSound(
      FORMAT,
      frameOf(grey),
      l.subarray(i * FRAME, (i + 1) * FRAME),
      r.subarray(i * FRAME, (i + 1) * FRAME),
    ),
  )
  return { l, r }
}

// Plays a record at `speed` from the needle's place, for about so many frames of
// time, and gives the place it has reached.
const play = (
  set: BeltedSet,
  record: ReturnType<typeof cut>,
  from: number,
  speed: number,
  frames: number,
) => {
  const { length } = record.l
  const pieces = Math.round((frames * FRAME) / PIECE)
  for (let p = 0; p < pieces; p++) {
    const start = from + p * PIECE * speed
    const l = new Float32Array(PIECE)
    const r = new Float32Array(PIECE)
    for (let i = 0; i < PIECE; i++) {
      const place = Math.floor(start + i * speed) % length
      l[i] = record.l[(place + length) % length]!
      r[i] = record.r[(place + length) % length]!
    }
    const step = (PIECE / STEPS) * speed
    set.take(
      l,
      r,
      Float64Array.from({ length: STEPS + 1 }, (_, k) => start + k * step),
    )
  }
  return from + pieces * PIECE * speed
}

const at = (rgba: Uint8Array, across: number, down = 0.5) => {
  const i = (Math.floor(down * high) * wide + Math.floor(across * wide)) * 4
  return [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!] as const
}
const near = (colour: readonly number[]) =>
  colour.map(v => expect.closeTo(v, -1.2) as unknown as number)

describe('a set that runs off a turntable', () => {
  test.each([
    ['as it was cut', 1],
    ['backwards', -1],
    ['at half its speed', 0.5],
    ['at 45', 1.35],
  ])('draws a record the right way round %s', (_, speed) => {
    const set = createBeltedSet(FORMAT, RATE)
    play(set, cut([128]), 0, speed, 5)
    const { rgba } = set
    expect([at(rgba, 0.15), at(rgba, 0.5), at(rgba, 0.85)]).toEqual([
      near([200, 40, 40]),
      near([128, 128, 128]),
      near([40, 40, 200]),
    ])
  })

  test('goes back through the frames as the record is dragged back', () => {
    const record = cut([40, 120, 200])
    const set = createBeltedSet(FORMAT, RATE)
    const end = play(set, record, 0, 1, 2.9)
    expect(at(set.rgba, 0.5)).toEqual(near([200, 200, 200]))
    play(set, record, end, -1, 1.6)
    expect(at(set.rgba, 0.5)).toEqual(near([120, 120, 120]))
  })

  test('holds the picture of a record that is held still', () => {
    const set = createBeltedSet(FORMAT, RATE)
    const end = play(set, cut([128]), 0, 1, 3)
    // The beam swings a few lines past before it comes to rest.
    const still = new Float32Array(PIECE)
    const held = new Float64Array(STEPS + 1).fill(end)
    const hold = () => {
      for (let i = 0; i < 20; i++) set.take(still, still, held)
      return set.rgba.slice()
    }
    const before = hold()
    expect(hold()).toEqual(before)
    expect(at(before, 0.15, 0.1)).toEqual(near([200, 40, 40]))
  })

  test('bends the picture when the record is pulled back, and more on a loose belt', () => {
    // How far the picture is off, a third of a frame after it is pulled.
    const offBy = (hz: number) => {
      const set = createBeltedSet(FORMAT, RATE)
      set.tighten(hz)
      const record = cut([128])
      const end = play(set, record, 0, 1, 2.5)
      const before = set.rgba.slice()
      play(set, record, end, -1, 0.35)
      return before.reduce((sum, v, i) => sum + Math.abs(v - set.rgba[i]!), 0)
    }
    expect(offBy(60)).toBeGreaterThan(0)
    expect(offBy(12)).toBeGreaterThan(offBy(60) * 1.5)
  })
})
