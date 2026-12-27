import { beforeEach, describe, expect, test, vi } from 'vitest'

import { benderOn } from './bender'

import type { AudioState } from '../core/signal/audiostate'
import type { Player, Report } from './bender/player'

type TakeSound = (l: Float32Array, r: Float32Array) => void

let hear: (report: Report) => void = () => {}
let kicks = true
let ear: TakeSound | null = null
const player = {
  node: { connect: vi.fn() },
  load: vi.fn(),
  move: vi.fn(),
  put: vi.fn(),
  film: vi.fn(),
  noFilm: vi.fn(),
  listen: (take: TakeSound) => {
    ear = take
    return () => {
      ear = null
    }
  },
  run: vi.fn(),
  strike: vi.fn(),
  hold: vi.fn(() => () => {}),
  kicks: () => kicks,
  hash: () => 'p=abc',
}

vi.mock('./bender/player.js', () => ({
  createPlayer: (_ctx: unknown, to: (report: Report) => void) => {
    hear = to
    return player as unknown as Player
  },
}))

const report = (over: Partial<Report> = {}): Report => ({
  at: 0,
  hits: [],
  steps: 0,
  stepSecs: 0.12,
  note: null,
  rail: 1,
  laps: 0,
  lapSecs: 0,
  ...over,
})

const bench = () => {
  let now = 0
  const unplug = vi.fn()
  const volume = {
    gain: { value: 1, setTargetAtTime: vi.fn() },
    context: { currentTime: 5 },
  }
  const audio = {
    context: () => ({
      audioWorklet: { addModule: () => Promise.resolve() },
      createGain: () => volume,
    }),
    playNode: vi.fn(() => unplug),
    nodeTime: () => now,
    strike: vi.fn(),
    holdDetector: vi.fn(),
    phrase: null as number | null,
    note: null as number | null,
  }
  const bender = benderOn(audio as unknown as AudioState, {
    tune: 'tornacid',
    at: { x: 0.1, y: 0.2 },
  })
  return {
    audio,
    bender,
    unplug,
    volume,
    until: (seconds: number) => {
      now = seconds
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  kicks = true
  ear = null
})

describe('bender as a sound', () => {
  test('strikes the picture once the room has heard the kick', async () => {
    const { audio, bender, until } = bench()
    await bender.start()
    hear(report({ at: 1, hits: ['kick'] }))
    until(0.99)
    bender.follow(() => {})
    expect(audio.strike).not.toHaveBeenCalled()
    until(1)
    bender.follow(() => {})
    bender.follow(() => {})
    expect(audio.strike).toHaveBeenCalledTimes(1)
  })

  test('tells the lab of the claps, hats and bars it plays', async () => {
    const { bender, until } = bench()
    await bender.start()
    hear(report({ at: 1, steps: 15.9, hits: ['clap'] }))
    hear(report({ at: 2, steps: 16.1, hits: ['kick', 'open hat'] }))
    hear(report({ at: 3, steps: 32, hits: ['snare'] }))
    until(3)
    const voices: string[] = []
    bender.follow(voice => voices.push(voice))
    expect(voices).toEqual([
      'backbeat',
      'bar',
      'kick',
      'hat',
      'bar',
      'phrase',
      'backbeat',
    ])
  })

  test('hands over the bass note and the place in the phrase', async () => {
    const { audio, bender, until } = bench()
    await bender.start()
    hear(report({ at: 1, steps: 40, note: -0.5 }))
    hear(report({ at: 2, steps: 48 }))
    until(2)
    bender.follow(() => {})
    expect(audio.note).toBe(-0.5)
    expect(audio.phrase).toBe(0.5)
  })

  test('leaves a pattern with no kick to the detector', async () => {
    const { audio, bender } = bench()
    await bender.start()
    bender.follow(() => {})
    expect(audio.holdDetector).toHaveBeenCalledTimes(1)
    kicks = false
    bender.follow(() => {})
    expect(audio.holdDetector).toHaveBeenCalledTimes(1)
  })

  test('a stop while it loads keeps it silent', async () => {
    const { audio, bender } = bench()
    const started = bender.start()
    bender.stop()
    await started
    expect(audio.playNode).not.toHaveBeenCalled()
    expect(player.run).not.toHaveBeenCalledWith(true)
  })

  test('plays a drum struck while it loads, once it has begun', async () => {
    const { bender } = bench()
    const started = bender.start()
    bender.strike('clap')
    bender.strike('clap')
    expect(player.strike).not.toHaveBeenCalled()
    await started
    expect(player.strike.mock.calls).toEqual([['clap']])
    bender.strike('kick')
    expect(player.strike).toHaveBeenLastCalledWith('kick')
  })

  test('a stop while it loads forgets the drum struck', async () => {
    const { bender } = bench()
    const first = bender.start()
    bender.strike('clap')
    bender.stop()
    const second = bender.start()
    await Promise.all([first, second])
    expect(player.strike).not.toHaveBeenCalled()
    expect(player.load).toHaveBeenCalledTimes(1)
  })

  test('a stop unplugs it, and tells whoever is listening', async () => {
    const { bender, unplug, until } = bench()
    const heard = vi.fn()
    bender.onReport(heard)
    await bender.start()
    hear(report({ at: 1 }))
    bender.stop()
    until(2)
    bender.follow(() => {})
    expect(unplug).toHaveBeenCalledTimes(1)
    expect(heard.mock.calls).toEqual([[null]])
  })

  test('loads another tune and only moves the pad on the same one', async () => {
    const { bender } = bench()
    await bender.start()
    player.load.mockClear()
    bender.put({ tune: 'tornacid', at: { x: 0.5, y: 0.6 } })
    expect(player.move).toHaveBeenLastCalledWith(0.5, 0.6)
    expect(player.load).not.toHaveBeenCalled()
    bender.put({ tune: 'station', at: { x: 0, y: 1 } })
    expect(player.load).toHaveBeenLastCalledWith('station', 0, 1)
  })

  test('keeps only the last two seconds for a tab that draws no frames', async () => {
    const { bender, until } = bench()
    await bender.start()
    for (let i = 0; i < 6000; i++) hear(report({ at: i / 60, hits: ['hat'] }))
    until(1000)
    const voices: string[] = []
    bender.follow(voice => voices.push(voice))
    expect(voices.length).toBeLessThanOrEqual(120)
  })

  test('links to the board as it stands', async () => {
    const { bender } = bench()
    await bender.start()
    expect(bender.link()).toBe('https://cmdcolin.github.io/bender/app/#p=abc')
  })
})

const PATCH = { revMix: 0.5 }
const piece = (level: number) => new Float32Array(4).fill(level)

describe('bender with a page’s own sound going through it', () => {
  test('puts settings on a board with no tune, in place of the tune', async () => {
    const { bender } = bench()
    bender.put({ patch: PATCH })
    await bender.start()
    expect(player.put).toHaveBeenLastCalledWith(PATCH)
    expect(player.load).not.toHaveBeenCalled()
    bender.put({ patch: { revMix: 0.7 } })
    expect(player.put).toHaveBeenLastCalledWith({ revMix: 0.7 })
    const tune = { tune: 'tornacid', at: { x: 0.1, y: 0.2 } }
    bender.put(tune)
    expect(player.load).toHaveBeenLastCalledWith('tornacid', 0.1, 0.2)
    expect(bender.board()).toBe(tune)
  })

  test('plays a film while it runs, and takes it off with a stop', async () => {
    const { bender } = bench()
    const fill = () => {}
    bender.film(64, fill)
    expect(player.film).not.toHaveBeenCalled()
    await bender.start()
    bender.film(64, fill)
    expect(player.film).toHaveBeenLastCalledWith(64, fill, false)
    bender.stop()
    expect(player.noFilm).toHaveBeenCalledTimes(1)
    await bender.start()
    bender.stop()
    expect(player.noFilm).toHaveBeenCalledTimes(1)
  })

  test('hands over what comes out once the room has heard it, in order', async () => {
    const { bender, until } = bench()
    await bender.start()
    const levels: number[] = []
    const stop = bender.listen(l => levels.push(l[0]!))
    hear(report({ at: 1 }))
    ear!(piece(0.25), piece(0))
    hear(report({ at: 2 }))
    ear!(piece(0.5), piece(0))
    until(1.5)
    bender.follow(() => {})
    expect(levels).toEqual([0.25])
    until(2)
    bender.follow(() => {})
    expect(levels).toEqual([0.25, 0.5])
    stop()
    expect(ear).toBe(null)
  })

  test('listens from the start to a page that asked before it', async () => {
    const { bender, until } = bench()
    const heard = vi.fn()
    bender.listen(heard)
    expect(ear).toBe(null)
    await bender.start()
    ear!(piece(0.5), piece(0))
    bender.stop()
    expect(ear).toBe(null)
    until(9)
    bender.follow(() => {})
    expect(heard).not.toHaveBeenCalled()
    await bender.start()
    expect(ear).not.toBe(null)
  })

  test('keeps a few seconds of sound for a tab that draws no frames', async () => {
    const { bender, until } = bench()
    await bender.start()
    const heard = vi.fn<(l: Float32Array, r: Float32Array) => void>()
    bender.listen(heard)
    for (let i = 0; i < 3000; i++) ear!(piece(i), piece(i))
    until(1000)
    bender.follow(() => {})
    expect(heard.mock.calls.length).toBeLessThanOrEqual(120)
    expect(heard.mock.lastCall![0][0]).toBe(2999)
  })

  test('turns down between the player and the speakers', async () => {
    const { audio, bender, volume } = bench()
    bender.setLoudness(0.3)
    await bender.start()
    expect(player.node.connect).toHaveBeenCalledWith(volume)
    expect(audio.playNode).toHaveBeenCalledWith(volume)
    expect(volume.gain.value).toBe(0.3)
    bender.setLoudness(0.8)
    expect(volume.gain.setTargetAtTime.mock.lastCall!.slice(0, 2)).toEqual([
      0.8, 5,
    ])
  })

  test('keeps the detector out, because a picture’s buzz has no beat in it', async () => {
    const { audio, bender } = bench()
    kicks = false
    bender.put({ patch: PATCH })
    await bender.start()
    bender.follow(() => {})
    expect(audio.holdDetector).toHaveBeenCalledTimes(1)
  })
})
