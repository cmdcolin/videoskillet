import { beforeEach, describe, expect, test, vi } from 'vitest'

import { benderOn } from './bender'

import type { AudioState } from '../core/signal/audiostate'
import type { Player, Report } from './bender/player'

let hear: (report: Report) => void = () => {}
let kicks = true
const player = {
  load: vi.fn(),
  move: vi.fn(),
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
  const audio = {
    context: () => ({ audioWorklet: { addModule: () => Promise.resolve() } }),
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
    until: (seconds: number) => {
      now = seconds
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  kicks = true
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
