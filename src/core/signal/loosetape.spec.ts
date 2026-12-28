import { expect, test } from 'vitest'

import { SAMPLE_RATE, SAMPLES_PER_LINE } from './constants'
import {
  LAP_FRAMES,
  looseValues,
  RunClock,
  servoSwing,
  SlipClock,
  TAPE_TRACKS,
  tracksBack,
  tripValues,
} from './loosetape'

const loose = {
  pull: 40,
  at: 0.5,
  skewUs: 0,
  unevenUs: 0,
  tint: 0,
  old: 0.8,
  lap: 4,
  slipNs: 350,
  roll: 0,
}
const looseAt = (knobs: typeof loose, frame: number, ran: number) =>
  looseValues(knobs, frame, ran, { turn: -1, slide: 1 })
const trip = {
  reachIre: 85,
  noiseIre: 3,
  lap: 2,
  lines: 1,
  slipNs: 350,
  self: 0,
}

test('the clock counts from the frame a box is patched in', () => {
  const run = new RunClock()
  expect([4, 5, 6].map(f => run.step(false, f))).toEqual([0, 0, 0])
  expect([7, 8, 9].map(f => run.step(true, f))).toEqual([0, 1, 2])
  run.step(false, 10)
  expect(run.step(true, 11)).toBe(0)
})

test('a frame counter that jumps starts the recording over', () => {
  const run = new RunClock()
  for (let f = 0; f < 200; f++) run.step(true, f)
  expect(run.step(true, 0)).toBe(0)
  expect(run.step(true, 1)).toBe(1)
  expect(run.step(true, 900)).toBe(0)
})

// Every even frame lays a track down, so track k back is frame 2 * (f / 2 - k).
test('the heads never reach a track from before the tape was in', () => {
  for (const from of [0, 1, 6, 131])
    for (let ran = 0; ran < 200; ran++) {
      const f = from + ran
      const back = tracksBack(f, ran)
      if (back > 0)
        expect(2 * (Math.floor(f / 2) - back)).toBeGreaterThanOrEqual(from)
      expect(back).toBeLessThan(TAPE_TRACKS)
    }
  expect(tracksBack(300, 299)).toBe(TAPE_TRACKS - 1)
})

test('an old recording waits for its first lap', () => {
  expect(looseAt(loose, 103, 3).looseOld).toBe(0)
  expect(looseAt(loose, 104, 4).looseOld).toBe(0.8)
  expect(tripValues(trip, 101, 1).tripLevel).toBeGreaterThan(150)
  expect(tripValues(trip, 102, 2).tripLevel).toBe(45)
})

test('a lap is read from the frame that recorded it', () => {
  for (let f = 0; f < 3 * LAP_FRAMES; f++)
    expect(looseAt(loose, f + 4, 99).looseSlot).toBe(f % LAP_FRAMES)
})

test('a copy lands a line down and a whole sample along', () => {
  expect(looseAt(loose, 9, 9).looseBack).toBe(SAMPLES_PER_LINE + 5)
})

test('a wire lands whole cycles of the subcarrier along, at any spacing', () => {
  const along = (slipNs: number) =>
    tripValues({ ...trip, lines: -2, slipNs }, 9, 9).tripBack +
    2 * SAMPLES_PER_LINE
  expect(along(560)).toBe(8)
  expect(along(-560)).toBe(-8)
  for (let ns = -2240; ns <= 2240; ns += 35)
    expect(Math.abs(along(ns) % 4)).toBe(0)
})

test('a slant moves by whole cycles of the subcarrier', () => {
  for (const skewUs of [0.1, 0.28, 1, 2.9])
    expect(looseAt({ ...loose, skewUs }, 9, 9).looseSkew % 4).toBe(0)
})

test('uneven strips spread over the samples that fit in the time given', () => {
  expect(looseAt(loose, 9, 9).looseUneven).toBe(0)
  const { looseUneven } = looseAt({ ...loose, unevenUs: 28 }, 9, 9)
  expect(looseUneven).toBe(Math.round(28e-6 * SAMPLE_RATE))
})

// The envelope a kick leaves, falling by a fifth each frame.
const kicksAt = (frames: readonly number[], n: number) =>
  Array.from({ length: n }, (_, f) =>
    Math.max(0, ...frames.filter(k => k <= f).map(k => 0.82 ** (f - k))),
  )

test('strips slip once for each kick', () => {
  const clock = new SlipClock()
  const turns = kicksAt([5, 35, 65], 90).map(hit => clock.step(true, hit).turn)
  expect([0, 4, 5, 34, 35, 64, 65, 89].map(f => turns[f])).toEqual([
    0, 0, 1, 1, 2, 2, 3, 3,
  ])
})

test.each([20, 30, 60])('kicks on sixteenths all count at %i fps', fps => {
  const clock = new SlipClock()
  const kicks = Array.from({ length: 12 }, (_, k) => k * 0.11)
  let turn = 0
  for (let f = 0; f < 2 * fps; f++) {
    const t = f / fps
    const since = t - Math.max(-Infinity, ...kicks.filter(k => k <= t))
    turn = clock.step(true, 0.82 ** (60 * since)).turn
  }
  expect(turn).toBe(12)
})

test('a slip cut off by the other mode does not finish later', () => {
  const clock = new SlipClock()
  clock.step(true, 1)
  clock.step(false, 0.82)
  expect(clock.step(true, 0.67)).toEqual({ turn: 1, slide: 1 })
})

test('a slip is most of the way in two frames and settles', () => {
  const clock = new SlipClock()
  const slides = kicksAt([5], 120).map(hit => clock.step(true, hit).slide)
  expect(slides[4]).toBe(1)
  expect(slides[5]).toBeGreaterThan(0.5)
  expect(slides[6]).toBeGreaterThan(0.8)
  for (const slide of slides.slice(20)) expect(slide).toBeCloseTo(1, 1)
  expect(slides[119]).toBe(1)
  expect(Math.max(...slides)).toBeLessThan(1.25)
  expect(servoSwing(40)).toBeCloseTo(1, 3)
})

test('strips on their own time leave the kick alone', () => {
  const clock = new SlipClock()
  for (const hit of kicksAt([5], 20))
    expect(clock.step(false, hit)).toEqual({ turn: -1, slide: 1 })
})
