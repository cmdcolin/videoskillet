// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import { playPicture } from './picturePlayer'
import { fedAt, formatAt, samplesIn, stillAt } from './soundPicture'
import { watchPicture } from './watch'

import type { Bender } from './bender'
import type { FakeEngine } from './fakeEngine'
import type { Camera, PlayerEvents } from './picturePlayer'
import type { Picture } from './useLabEngine'

const FORMAT = formatAt(48_000)
const { wide, high } = FORMAT
const SLAB = 1024

type Rgb = readonly [red: number, green: number, blue: number]
const RED: Rgb = [220, 40, 40]
const BLUE: Rgb = [40, 60, 200]

// What the canvas reads off each picture, and how it was asked to crop it.
const colours = new Map<unknown, Rgb | 'kept back'>()
const drawImage = vi.fn<(source: unknown, ...at: number[]) => void>()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] })
  let drawn: Rgb | 'kept back' = RED
  drawImage.mockImplementation(source => {
    drawn = colours.get(source) ?? 'kept back'
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        drawImage,
        getImageData: (_x: number, _y: number, w: number, h: number) => {
          if (drawn === 'kept back') throw new DOMException('', 'SecurityError')
          const data = new Uint8ClampedArray(w * h * 4)
          for (let i = 0; i < w * h; i++) data.set([...drawn, 255], i * 4)
          return { data }
        },
      }) as never,
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  colours.clear()
  watchPicture(null)
})

const still = (colour: Rgb | 'kept back', w = 400, h = 300): Picture => {
  const bitmap = { width: w, height: h } as ImageBitmap
  colours.set(bitmap, colour)
  return { kind: 'image', bitmap }
}

const clip = (colour: Rgb) => {
  const el = {
    videoWidth: 640,
    videoHeight: 360,
    readyState: 4,
    currentTime: 0,
  }
  colours.set(el, colour)
  return { el, picture: { kind: 'video', el } as unknown as Picture }
}

// A bender with no pedals on: it plays the film round and hands it straight back.
const bench = (
  picture: Picture | null,
  engine: FakeEngine = fakeEngine(),
  events: Pick<PlayerEvents, 'onLap' | 'camera'> = {},
) => {
  watchPicture(picture)
  let ear: ((l: Float32Array, r: Float32Array) => void) | null = null
  let film: { l: Float32Array; r: Float32Array } | null = null
  let at = 0
  const bender = {
    film: vi.fn(
      (
        length: number,
        fill: (l: Float32Array, r: Float32Array) => void,
        _print?: boolean,
      ): void => {
        if (film?.l.length !== length) at = 0
        film = { l: new Float32Array(length), r: new Float32Array(length) }
        fill(film.l, film.r)
      },
    ),
    noFilm: vi.fn(() => {
      film = null
    }),
    listen: (take: typeof ear) => {
      ear = take
      return () => {
        ear = null
      }
    },
  }
  const cues = new Set<() => void>()
  const audio = engine.audioState
  audio.context.mockReturnValue({ sampleRate: 48_000 })
  audio.onFrame = cue => {
    cues.add(cue)
    return () => cues.delete(cue)
  }
  const onRefused = vi.fn()
  const onSound = vi.fn<(l: Float32Array) => void>()
  const { stop, take } = playPicture(
    asEngine(engine),
    bender as unknown as Bender,
    {
      report: () => {},
      onRefused,
      onSound,
      ...events,
    },
  )
  return {
    take,
    engine,
    bender,
    stop,
    onRefused,
    onSound,
    frame: () => {
      vi.advanceTimersByTime(17)
      for (const cue of cues) cue()
    },
    // Pieces of sound, with silence for as long as there is no film on.
    hear: (pieces: number) => {
      for (let p = 0; p < pieces; p++) {
        const l = new Float32Array(SLAB)
        const r = new Float32Array(SLAB)
        if (film !== null)
          for (let i = 0; i < SLAB; i++) {
            l[i] = film.l[at]!
            r[i] = film.r[at]!
            at = (at + 1) % film.l.length
          }
        ear?.(l, r)
      }
    },
  }
}

const FRAMES = (n: number) => Math.ceil((n * samplesIn(FORMAT)) / SLAB)

// The colour in the middle of the last picture put on A.
const shown = (engine: FakeEngine) => {
  const [rgba, w, h] = engine.setImagePixels.mock.lastCall!
  expect([w, h]).toEqual([wide, high])
  const middle = Math.floor(h / 2) * w + Math.floor(w / 2)
  return [...rgba.subarray(middle * 4, middle * 4 + 3)]
}

const near = (colour: Rgb) =>
  colour.map(v => expect.closeTo(v, -1) as unknown as number)

describe('a picture played as a sound', () => {
  test('comes back on A once its sound is heard', () => {
    const { engine, bender, frame, hear } = bench(still(RED))
    frame()
    expect(bender.film).toHaveBeenCalledTimes(1)
    expect(bender.film.mock.lastCall![0]).toBe(samplesIn(FORMAT))
    frame()
    expect(engine.setImagePixels).not.toHaveBeenCalled()
    hear(1)
    frame()
    // The first lines draw over the picture as it went in.
    expect(shown(engine)).toEqual([...RED])
    hear(FRAMES(3))
    frame()
    expect(shown(engine)).toEqual(near(RED))
  })

  test('is cropped to 4:3 from its middle', () => {
    const { frame } = bench(still(RED, 1600, 900))
    frame()
    expect(drawImage.mock.lastCall!.slice(1)).toEqual([
      200,
      0,
      1200,
      900,
      0,
      0,
      wide,
      high,
    ])
  })

  test('a still goes in once and is on A on every frame', () => {
    const { engine, bender, frame, hear } = bench(still(RED))
    frame()
    hear(2)
    for (let i = 0; i < 10; i++) frame()
    expect(bender.film).toHaveBeenCalledTimes(1)
    expect(engine.setImagePixels).toHaveBeenCalledTimes(10)
  })

  test('a clip sends each new frame, thirty a second at most', () => {
    const { el, picture } = clip(RED)
    const { bender, frame } = bench(picture)
    for (let i = 0; i < 60; i++) {
      el.currentTime += 1 / 60
      frame()
    }
    // The last one waits for its turn.
    frame()
    frame()
    const { length } = bender.film.mock.calls
    expect(length).toBeGreaterThan(25)
    expect(length).toBeLessThanOrEqual(31)
    for (let i = 0; i < 10; i++) frame()
    expect(bender.film).toHaveBeenCalledTimes(length)
  })

  test('waits for a clip that has no frame yet', () => {
    const { el, picture } = clip(RED)
    el.readyState = 1
    const { bender, frame } = bench(picture)
    frame()
    expect(bender.film).not.toHaveBeenCalled()
    el.readyState = 2
    frame()
    expect(bender.film).toHaveBeenCalledTimes(1)
  })

  test('follows a change of picture', () => {
    const { engine, bender, frame, hear } = bench(still(RED))
    frame()
    hear(FRAMES(2))
    watchPicture(still(BLUE))
    frame()
    expect(bender.film).toHaveBeenCalledTimes(2)
    hear(FRAMES(3))
    frame()
    expect(shown(engine)).toEqual(near(BLUE))
  })

  test('hands on the sound it draws, from the top of the first frame', () => {
    const { frame, hear, onSound } = bench(still(RED))
    hear(2)
    expect(onSound).not.toHaveBeenCalled()
    frame()
    hear(1)
    expect(onSound.mock.lastCall![0][0]).toBeCloseTo(-0.5)
  })
})

describe('a picture on a tape loop', () => {
  const lap = samplesIn(stillAt(48_000))
  beforeEach(() => {
    vi.stubGlobal(
      'ImageData',
      class {
        constructor(
          readonly data: Uint8ClampedArray,
          readonly width: number,
          readonly height: number,
        ) {}
      },
    )
  })
  const pieces = (laps: number) => Math.ceil((laps * lap) / SLAB)

  test('goes in once, printed, though the clip plays on', () => {
    const { el, picture } = clip(RED)
    const { bender, frame } = bench(picture, fakeEngine(), {
      onLap: () => {},
    })
    for (let i = 0; i < 60; i++) {
      el.currentTime += 1 / 60
      frame()
    }
    expect(bender.film.mock.calls).toEqual([[lap, expect.any(Function), true]])
  })

  test('hands over each lap, and takes one back', () => {
    const onLap = vi.fn<(image: ImageData) => void>()
    const { bender, frame, hear, take } = bench(still(RED), fakeEngine(), {
      onLap,
    })
    frame()
    hear(pieces(2))
    expect(onLap).toHaveBeenCalledTimes(2)
    const [first] = onLap.mock.calls[0]!
    const middle = (120 * first.width + 100) * 4
    expect([...first.data.subarray(middle, middle + 3)]).toEqual(near(RED))
    take(first)
    expect(bender.film).toHaveBeenCalledTimes(2)
    take()
    frame()
    expect(bender.film).toHaveBeenCalledTimes(3)
  })
})

describe('a camera on the set', () => {
  const lap = samplesIn(fedAt(48_000))
  const pieces = (laps: number) => Math.ceil((laps * lap) / SLAB)
  const grey = (v: number) => {
    const { wide: w, high: h } = fedAt(48_000)
    return new Uint8ClampedArray(w * h * 4).fill(v)
  }

  test('starts from black with nothing on A, and makes each lap of the last', () => {
    const levels: number[] = []
    const camera = vi.fn<Camera>(set => {
      levels.push(set[(40 * 108 + 50) * 4]!)
      return grey(200)
    })
    const { bender, engine, frame, hear, take } = bench(null, fakeEngine(), {
      camera: () => camera,
    })
    frame()
    frame()
    expect(bender.film.mock.calls).toEqual([[lap, expect.any(Function), false]])
    hear(pieces(4))
    frame()
    expect(camera).toHaveBeenCalledTimes(4)
    expect(bender.film).toHaveBeenCalledTimes(5)
    expect(levels[0]).toBe(0)
    expect(levels[3]).toBeGreaterThan(180)
    expect(engine.setImagePixels).toHaveBeenCalled()
    take()
    frame()
    expect(bender.film).toHaveBeenCalledTimes(6)
    expect(engine.setImagePixels.mock.lastCall![0][0]).toBe(0)
  })

  test('reads the picture on A when it asks, and says so once if it may not', () => {
    const seen: (number | undefined)[] = []
    const { frame, hear, onRefused } = bench(still(RED), fakeEngine(), {
      camera: () => (_set, picture) => {
        seen.push(picture()?.[0])
        return grey(100)
      },
    })
    frame()
    hear(pieces(1))
    watchPicture(still('kept back'))
    hear(pieces(2))
    expect(seen).toEqual([RED[0], undefined, undefined])
    expect(onRefused).toHaveBeenCalledTimes(1)
  })
})

describe('the picture itself', () => {
  test('is back on A when it stops', () => {
    const picture = still(RED)
    const { engine, bender, frame, hear, stop } = bench(picture)
    frame()
    hear(2)
    frame()
    stop()
    expect(bender.noFilm).toHaveBeenCalled()
    expect(engine.setImageSource).toHaveBeenCalledWith(
      picture.kind === 'image' ? picture.bitmap : null,
      4 / 3,
    )
    engine.setImagePixels.mockClear()
    frame()
    expect(engine.setImagePixels).not.toHaveBeenCalled()
  })

  test('was never off A when no sound has come', () => {
    const { engine, frame, stop } = bench(still(RED))
    frame()
    stop()
    expect(engine.setImageSource).not.toHaveBeenCalled()
  })

  test('is left to the engine that takes over from a lost one', () => {
    const { engine, frame, hear, stop } = bench(still(RED))
    frame()
    hear(2)
    frame()
    Object.assign(engine, { stopFault: { kind: 'lost', message: '' } })
    stop()
    expect(engine.setImageSource).not.toHaveBeenCalled()
  })

  test('says so when the browser keeps its pixels back, and shows it whole', () => {
    const { engine, bender, frame, hear, onRefused } = bench(still(RED))
    frame()
    hear(2)
    frame()
    const guarded = still('kept back')
    watchPicture(guarded)
    engine.setImagePixels.mockClear()
    frame()
    frame()
    expect(onRefused).toHaveBeenCalledTimes(1)
    expect(bender.noFilm).toHaveBeenCalledTimes(1)
    expect(engine.setImagePixels).not.toHaveBeenCalled()
    expect(engine.setImageSource).toHaveBeenCalledTimes(1)
    watchPicture(still(BLUE))
    frame()
    hear(FRAMES(1))
    frame()
    expect(shown(engine)).toEqual(near(BLUE))
  })
})
