// @vitest-environment jsdom

import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import { FRAMES, PER_TURN, playRecord } from './recordPlayer'
import { formatAt, samplesIn } from './soundPicture'
import { watchPicture } from './watch'

import type { Bender } from './bender'

const FORMAT = formatAt(48_000)
const FRAME = samplesIn(FORMAT)

let level = 100
beforeEach(() => {
  level = 100
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        drawImage: () => {},
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4).fill(level),
        }),
      }) as never,
  )
  vi.stubGlobal(
    'ImageData',
    class {
      constructor(readonly data: Uint8ClampedArray) {}
    },
  )
  watchPicture({
    kind: 'image',
    bitmap: { width: 400, height: 300 } as ImageBitmap,
  })
})
afterEach(() => {
  watchPicture(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const bench = () => {
  const engine = fakeEngine()
  const cues = new Set<() => void>()
  engine.audioState.context.mockReturnValue({ sampleRate: 48_000 })
  engine.audioState.onFrame = cue => {
    cues.add(cue)
    return () => cues.delete(cue)
  }
  let ear: Parameters<Bender['listen']>[0] | null = null
  const bender = {
    film: vi.fn<Bender['film']>(),
    noFilm: vi.fn(),
    turn: vi.fn<Bender['turn']>(),
    hand: vi.fn<Bender['hand']>(),
    listen: (take: typeof ear) => {
      ear = take
      return () => {
        ear = null
      }
    },
  }
  const onCut = vi.fn<(place: number, image: ImageData) => void>()
  const onTurn = vi.fn<(turns: number) => void>()
  const record = playRecord(asEngine(engine), bender as unknown as Bender, {
    report: () => {},
    onRefused: () => {},
    onCut,
    onTurn,
  })
  return {
    engine,
    bender,
    onCut,
    onTurn,
    record,
    frame: () => {
      for (const cue of cues) cue()
    },
    // The record has gone on to so many frames.
    reach: (frames: number) => {
      const quiet = new Float32Array(1024)
      ear?.(
        quiet,
        quiet,
        Float64Array.of((frames - 0.1) * FRAME, frames * FRAME),
      )
    },
    places: () => onCut.mock.calls.map(([place]) => place),
  }
}

test('cuts the first frame all the way round, then a little ahead of the needle', () => {
  const { bender, frame, reach, places, onCut, onTurn, engine } = bench()
  frame()
  expect(places()).toEqual(Array.from({ length: FRAMES }, (_, i) => i))
  expect(bender.film).toHaveBeenCalledTimes(1)
  expect(bender.film.mock.lastCall![0]).toBe(FRAMES * FRAME)
  expect(engine.setImagePixels).not.toHaveBeenCalled()
  onCut.mockClear()
  level = 200
  reach(PER_TURN / 2)
  expect(onTurn).toHaveBeenLastCalledWith(0.5)
  frame()
  frame()
  expect(places()).toEqual([PER_TURN / 2 + 2])
  expect(bender.film).toHaveBeenCalledTimes(2)
  expect(engine.setImagePixels).toHaveBeenCalled()
  reach(FRAMES - 1)
  frame()
  expect(places().at(-1)).toBe(1)
})

test('does not cut under a hand, at another speed, or once it is told not to', () => {
  const { bender, frame, reach, record, places, onCut } = bench()
  frame()
  onCut.mockClear()
  record.hand(0)
  reach(4)
  frame()
  record.hand(null)
  record.turn(-1)
  reach(5)
  frame()
  expect(bender.turn).toHaveBeenLastCalledWith(-1)
  record.turn(1)
  record.cut(false)
  reach(6)
  frame()
  expect(places()).toEqual([])
  record.cut(true)
  frame()
  expect(places()).toEqual([8])
})

test('tells bender of the hand at once as it goes on and off, and once a frame between', () => {
  const { bender, frame, record } = bench()
  frame()
  record.hand(0)
  expect(bender.hand.mock.calls).toEqual([[0]])
  record.hand(0.1)
  record.hand(0.2)
  record.hand(0.25)
  expect(bender.hand).toHaveBeenCalledTimes(1)
  frame()
  frame()
  expect(bender.hand.mock.calls.slice(1)).toEqual([[(FRAME * PER_TURN) / 4]])
  record.hand(null)
  expect(bender.hand).toHaveBeenLastCalledWith(null)
})

test('puts the picture back on A as it stops', () => {
  const { bender, engine, frame, reach, record } = bench()
  frame()
  reach(1)
  frame()
  record.stop()
  expect(bender.noFilm).toHaveBeenCalled()
  expect(engine.setImageSource).toHaveBeenCalledTimes(1)
})
