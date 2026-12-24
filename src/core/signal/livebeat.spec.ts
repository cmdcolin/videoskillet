import { describe, expect, it } from 'vitest'

import { beatOf, liveBeat } from './livebeat'

import type { SongScore } from './songscore'

const BPM = 120
const STEP = 15 / BPM
const FOUR = [0, 4, 8, 12]

const score = (steps: readonly number[], bars = 8): SongScore => ({
  bpm: BPM,
  start: 0,
  steps: bars * 16,
  kick: Array.from({ length: bars }, (_, b) =>
    steps.map(n => b * 16 + n),
  ).flat(),
})

// A second of sound at a time, 60 frames of it, from `from` to `to`.
const listen = async (
  beat: ReturnType<typeof liveBeat>,
  from: number,
  to: number,
) => {
  const window = new Float32Array(4096)
  for (let s = from; s < to; s++) {
    for (let i = 0; i < 60; i++) beat.keep(window, 48000, s + i / 60)
    await Promise.resolve()
    await Promise.resolve()
  }
}

describe('the bar a kick has been playing', () => {
  it('is read from the last four bars, whatever played before them', () => {
    const early = score([0, 8], 4)
    const late = score(FOUR, 4).kick.map(n => n + 64)
    const beat = beatOf(
      { ...early, steps: 128, kick: [...early.kick, ...late] },
      3,
      19,
    )!
    expect(beat.start).toBe(3)
    expect(beat.kick.flatMap((on, n) => (on ? [n] : []))).toEqual(FOUR)
  })

  it('expects a swung kick where it plays', async () => {
    const swung = { ...score([0, 3]), swing: [0, 0, 0, -0.04] }
    const beat = liveBeat(() => Promise.resolve(swung))
    await listen(beat, 0, 16)
    expect(beat.due(16 + 3 * STEP - 0.06)).toBe('off')
    expect(beat.due(16 + 3 * STEP - 0.03)).toBe('due')
  })

  it('goes on with the last beat of a sound that changed', async () => {
    const song = {
      ...score(FOUR),
      stretches: [{ from: 6, to: 20, score: score([2, 6, 10, 14]) }],
    }
    const beat = liveBeat(() => Promise.resolve(song))
    await listen(beat, 0, 16)
    expect(beat.due(16.02)).toBe('off')
    expect(beat.due(16.02 + 2 * STEP)).toBe('due')
  })

  it('is nothing in a break', () => {
    expect(beatOf(score([]), 0, 16)).toBeNull()
  })
})

describe('a beat learned as the sound plays', () => {
  it('knows nothing until it has heard enough, then says when a kick is due', async () => {
    const beat = liveBeat(() => Promise.resolve(score(FOUR)))
    await listen(beat, 0, 10)
    expect(beat.due(10)).toBe('unknown')
    await listen(beat, 10, 16)
    expect(beat.due(16.02)).toBe('due')
    expect(beat.due(16.02 + 2 * STEP)).toBe('off')
  })

  it('is less sure where a kick will not play when the bars keep changing', async () => {
    const bars = [
      [0, 6, 10],
      [0, 3, 8],
      [0, 6, 11],
      [0, 8, 13],
    ]
    const changing = {
      ...score([]),
      kick: Array.from({ length: 8 }, (_, b) =>
        bars[b % 4]!.map(n => b * 16 + n),
      ).flat(),
    }
    const beat = liveBeat(() => Promise.resolve(changing))
    await listen(beat, 0, 16)
    expect(beat.due(16.02)).toBe('due')
    expect(beat.due(16.02 + 5 * STEP)).toBe('unlikely')
  })

  it('says where no kick has played, and leaves open where one has', async () => {
    const once = { ...score(FOUR), kick: [...score(FOUR).kick, 6] }
    const beat = liveBeat(() => Promise.resolve(once))
    await listen(beat, 0, 16)
    expect(beat.due(16.02 + 2 * STEP)).toBe('off')
    expect(beat.due(16.02 + 6 * STEP)).toBe('unknown')
  })

  it('gives one kick step one strike', async () => {
    const beat = liveBeat(() => Promise.resolve(score(FOUR)))
    await listen(beat, 0, 16)
    expect(beat.due(16.02)).toBe('due')
    beat.kicked()
    expect(beat.due(16.03)).toBe('off')
    expect(beat.due(16.02 + 4 * STEP)).toBe('due')
  })

  it('strikes once for a kick that is about to sound, if the last one came', async () => {
    const beat = liveBeat(() => Promise.resolve(score(FOUR)))
    await listen(beat, 0, 16)
    expect(beat.lead(16)).toBe(false)
    beat.due(16.02)
    expect(beat.kicked()).toBe(true)
    const next = 16 + 4 * STEP
    expect(beat.lead(next - 0.01)).toBe(false)
    expect(beat.lead(next + 0.01)).toBe(true)
    expect(beat.lead(next + 0.03)).toBe(false)
    beat.due(next + 0.02)
    expect(beat.kicked()).toBe(false)
  })

  it('stops striking ahead when a kick does not come, until one does', async () => {
    const beat = liveBeat(() => Promise.resolve(score(FOUR)))
    await listen(beat, 0, 16)
    const at = (kick: number) => 16.005 + kick * 4 * STEP
    beat.due(at(0) + 0.02)
    beat.kicked()
    expect(beat.lead(at(1))).toBe(true)
    beat.due(at(1) + 0.02)
    beat.due(at(1) + 0.2)
    expect(beat.lead(at(2))).toBe(false)
    beat.due(at(2) + 0.02)
    expect(beat.kicked()).toBe(true)
    expect(beat.lead(at(3))).toBe(true)
  })

  it('leaves a kick it is late for to the detector', async () => {
    const beat = liveBeat(() => Promise.resolve(score(FOUR)))
    await listen(beat, 0, 16)
    beat.due(16.02)
    beat.kicked()
    expect(beat.lead(16 + 4 * STEP + 0.08)).toBe(false)
  })

  it('does not strike a kick again when the beat is learned anew', async () => {
    let bpm = BPM
    const beat = liveBeat(() => Promise.resolve({ ...score(FOUR), bpm }))
    await listen(beat, 0, 16)
    beat.due(16.02)
    beat.kicked()
    expect(beat.lead(16.005 + 4 * STEP)).toBe(true)
    bpm = BPM * 1.0001
    await listen(beat, 16, 25)
    expect(beat.lead(16 + 4 * STEP + 0.02)).toBe(false)
  })

  it('lets a beat go when its kicks stop coming', async () => {
    const beat = liveBeat(() => Promise.resolve(score(FOUR)))
    await listen(beat, 0, 16)
    const said = Array.from({ length: 12 }, (_, i) =>
      beat.due(16.02 + i * 4 * STEP),
    )
    expect(said[0]).toBe('due')
    expect(said.at(-1)).toBe('unknown')
  })

  it('starts over after a long gap or a new sound', async () => {
    const beat = liveBeat(() => Promise.resolve(score(FOUR)))
    await listen(beat, 0, 16)
    await listen(beat, 30, 31)
    expect(beat.due(31.02)).toBe('unknown')
  })

  it('goes on without a beat when the sound cannot be heard', async () => {
    const beat = liveBeat(() => Promise.reject(new Error('no worker')))
    await listen(beat, 0, 16)
    expect(beat.due(16.02)).toBe('unknown')
  })
})
