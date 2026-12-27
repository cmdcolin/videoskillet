// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import {
  FRAMES,
  layered,
  loopFrame,
  PER_TURN,
  playRecord,
} from './recordPlayer'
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

test('does not cut under a hand or at another speed', () => {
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
  expect(places()).toEqual([])
  record.turn(1)
  reach(6)
  frame()
  expect(places()).toEqual([8])
})

describe('a loop', () => {
  // Cuts a frame of each level in turn, and gives the levels round the record
  // from the place after the last one.
  const cutting = () => {
    const rig = bench()
    const levels = Array.from({ length: FRAMES }, () => -1)
    rig.onCut.mockImplementation((place, image) => {
      levels[place] = image.data[0]!
    })
    let gone = 0
    level = 0
    rig.frame()
    return {
      ...rig,
      go: (frames: number) => {
        for (let i = 0; i < frames; i++) {
          level = gone + 1
          rig.reach(gone)
          rig.frame()
          gone++
        }
      },
      // `gone - 1 + 2` was the last place cut.
      after: (count: number) =>
        Array.from(
          { length: count },
          (_, i) => levels[(gone + 2 + i) % FRAMES],
        ),
    }
  }

  test('goes round on the last frames cut, and lets the clip back in', () => {
    const { go, after, frame, record, onCut } = cutting()
    go(20)
    record.loop({ frames: 3, bounce: false, layer: false })
    frame()
    expect(after(7)).toEqual([18, 19, 20, 18, 19, 20, 18])
    record.loop({ frames: 6, bounce: false, layer: false })
    expect(after(7)).toEqual([15, 16, 17, 18, 19, 20, 15])
    onCut.mockClear()
    go(4)
    expect(onCut).not.toHaveBeenCalled()
    record.loop(null)
    go(1)
    expect(onCut).toHaveBeenCalledTimes(1)
  })

  test('waits until there is as much on the record as it takes', () => {
    const { go, after, record } = cutting()
    record.loop({ frames: 6, bounce: false, layer: false })
    go(5)
    expect(new Set(after(30))).toContain(0)
    go(3)
    expect(new Set(after(FRAMES))).toEqual(new Set([1, 2, 3, 4, 5, 6]))
  })

  test('lays the clip over what is there on each pass', () => {
    const { go, after, frame, record } = cutting()
    go(20)
    record.loop({ frames: 1, bounce: false, layer: true })
    frame()
    expect(new Set(after(FRAMES))).toEqual(new Set([20]))
    go(1)
    expect(new Set(after(FRAMES))).toEqual(new Set([1]))
  })
})

test('a loop that goes back and forth turns round without a stop', () => {
  const shown = (frames: number, bounce: boolean) =>
    Array.from({ length: frames + 1 }, (_, i) =>
      loopFrame(i, { frames, bounce }),
    )
  expect(shown(6, false)).toEqual([0, 1, 2, 3, 4, 5, 0])
  expect(shown(6, true)).toEqual([4, 3, 2, 3, 4, 5, 4])
  expect(shown(1, true)).toEqual([0, 0])
  expect(loopFrame(-1, { frames: 6, bounce: false })).toBe(5)
})

test('a layer shows where it is unlike what is under it', () => {
  const under = new Uint8ClampedArray([10, 200, 90, 255])
  const over = new Uint8ClampedArray([200, 10, 90, 255])
  expect([...layered(under, over)]).toEqual([190, 190, 0, 255])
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
