import { describe, expect, test } from 'vitest'

import { createReceiver, formatAt, samplesIn, writeSound } from './soundPicture'

const FORMAT = formatAt(48_000)
const { wide, high, line } = FORMAT
const FRAME = samplesIn(FORMAT)

type Rgb = readonly [red: number, green: number, blue: number]

const picture = (at: (x: number, y: number) => Rgb) => {
  const rgba = new Uint8ClampedArray(wide * high * 4)
  for (let y = 0; y < high; y++)
    for (let x = 0; x < wide; x++)
      rgba.set([...at(x / wide, y / high), 255], (y * wide + x) * 4)
  return rgba
}

// A bright square off the middle of a blue ground with a red floor, so a
// picture out of place in either direction shows.
const SCENE = picture((x, y) =>
  x > 0.2 && x < 0.5 && y > 0.15 && y < 0.4
    ? [240, 240, 240]
    : y > 0.75
      ? [200, 40, 40]
      : [40, 60, 160],
)

const soundOf = (rgba: Uint8ClampedArray, frames: number) => {
  const one = { l: new Float32Array(FRAME), r: new Float32Array(FRAME) }
  writeSound(FORMAT, rgba, one.l, one.r)
  const l = new Float32Array(FRAME * frames)
  const r = new Float32Array(FRAME * frames)
  for (let f = 0; f < frames; f++) {
    l.set(one.l, f * FRAME)
    r.set(one.r, f * FRAME)
  }
  return { l, r }
}

// Mean difference from `want`, 0 to 255, leaving out the frame's edges, which
// the line and the colour above soften.
const off = (got: Uint8Array, want: Uint8ClampedArray) => {
  let sum = 0
  let n = 0
  for (let y = 2; y < high - 2; y++)
    for (let x = 2; x < wide - 2; x++)
      for (let c = 0; c < 3; c++) {
        const at = (y * wide + x) * 4 + c
        sum += Math.abs(got[at]! - want[at]!)
        n++
      }
  return sum / n
}

const receive = (
  { l, r }: { l: Float32Array; r: Float32Array },
  from = 0,
  receiver = createReceiver(FORMAT),
) => {
  for (let at = from; at < l.length; at += 1024)
    receiver.take(l.subarray(at, at + 1024), r.subarray(at, at + 1024))
  return receiver
}

describe('a picture sent as sound', () => {
  test('fits several frames a second in an ordinary sound, at any rate', () => {
    for (const rate of [44_100, 48_000, 96_000]) {
      const format = formatAt(rate)
      expect(rate / samplesIn(format)).toBeGreaterThan(7)
      expect(format.wide).toBeGreaterThan(75)
    }
  })

  test('comes back as it was, in its own colours', () => {
    const receiver = receive(soundOf(SCENE, 4))
    expect(receiver.locked()).toBe(true)
    expect(off(receiver.rgba, SCENE)).toBeLessThan(3)
  })

  test('is found again from any place in the sound', () => {
    const sound = soundOf(SCENE, 24)
    for (const from of [37, line * 20 + 50, line * 41 + 7]) {
      const receiver = receive(sound, from)
      expect(off(receiver.rgba, SCENE), `from ${from}`).toBeLessThan(3)
    }
  })

  test('rolls for a while after a jump, and then catches', () => {
    const sound = soundOf(SCENE, 40)
    const receiver = receive({
      l: sound.l.subarray(0, FRAME * 3),
      r: sound.r.subarray(0, FRAME * 3),
    })
    const from = FRAME * 3 + line * 30
    const next = (frames: number, start: number) => ({
      l: sound.l.subarray(start, start + FRAME * frames),
      r: sound.r.subarray(start, start + FRAME * frames),
    })
    receive(next(2, from), 0, receiver)
    expect(off(receiver.rgba, SCENE)).toBeGreaterThan(20)
    receive(next(20, from + FRAME * 2), 0, receiver)
    expect(off(receiver.rgba, SCENE)).toBeLessThan(3)
  })

  test('keeps its place and its brightness at a third of the level', () => {
    const sound = soundOf(SCENE, 24)
    const receiver = receive({
      l: sound.l.map(v => v / 3),
      r: sound.r.map(v => v / 3),
    })
    expect(receiver.locked()).toBe(true)
    expect(off(receiver.rgba, SCENE)).toBeLessThan(5)
  })

  test('leaves the picture alone in silence', () => {
    const receiver = receive(soundOf(SCENE, 4))
    const silence = new Float32Array(FRAME * 4)
    receive({ l: silence, r: silence }, 0, receiver)
    expect(receiver.locked()).toBe(false)
    expect(receiver.rgba.every(Number.isFinite)).toBe(true)
  })
})
