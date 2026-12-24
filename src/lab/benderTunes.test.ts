import { describe, expect, test, vi } from 'vitest'

import { tuneOf } from './bender/player.js'
import { BENDER_TUNES, reportPlayer } from './benderTunes'

import type { Report } from './bender/player'

describe('the tunes', () => {
  test.each(BENDER_TUNES)(
    '$id is named as bender names it',
    ({ id, name, across, up, start }) => {
      expect(tuneOf(id)).toMatchObject({ id, name, across, up, start })
    },
  )

  // The routings are the experiment's own, so a tune that reused an id would
  // drop one of them.
  test.each(BENDER_TUNES)('$id gives each routing an id', ({ look }) => {
    const ids = (look(0.5, 0.5).mod ?? []).map(m => m.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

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

const bench = (rewinds: boolean) => {
  const engine = {
    fireMod: vi.fn<(id?: number, level?: number) => void>(),
    rewind: vi.fn<(r: { seconds: number }) => void>(),
  }
  return { engine, play: reportPlayer(engine, rewinds) }
}

describe('playing the picture from a report', () => {
  test('sags the set as far as the cells have run down, and lets it back', () => {
    const { engine, play } = bench(false)
    play(report({ rail: 0.3 }))
    const flat = engine.fireMod.mock.calls.map(([, level]) => level)
    expect(flat).toEqual([0.7, 0.7].map(v => expect.closeTo(v) as number))
    engine.fireMod.mockClear()
    play(null)
    expect(engine.fireMod.mock.calls.map(([, level]) => level)).toEqual([0, 0])
  })

  test('fires on a clap and on a snare', () => {
    const { engine, play } = bench(false)
    play(report())
    const quiet = engine.fireMod.mock.calls.length
    play(report({ hits: ['clap'] }))
    play(report({ hits: ['snare', 'hat'] }))
    expect(engine.fireMod.mock.calls.length).toBe(quiet * 3 + 2)
  })

  test('jumps the picture back as far as the disc went', () => {
    const { engine, play } = bench(true)
    play(report({ laps: 4, lapSecs: 0.2 }))
    expect(engine.rewind).not.toHaveBeenCalled()
    play(report({ at: 1, laps: 5, lapSecs: 0.2 }))
    expect(engine.rewind).toHaveBeenLastCalledWith({ seconds: 0.2 })
  })

  test('takes a buzz a few frames at a time', () => {
    const { engine, play } = bench(true)
    play(report())
    for (let i = 1; i <= 60; i++)
      play(report({ at: i / 60, laps: i * 6, lapSecs: 0.003 }))
    const { length } = engine.rewind.mock.calls
    expect(length).toBeGreaterThan(8)
    expect(length).toBeLessThan(16)
  })

  test('leaves the picture running on for a tune with no disc in it', () => {
    const { engine, play } = bench(false)
    play(report())
    play(report({ at: 1, laps: 1, lapSecs: 0.2 }))
    expect(engine.rewind).not.toHaveBeenCalled()
  })
})
