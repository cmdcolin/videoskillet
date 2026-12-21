import { describe, expect, it } from 'vitest'

import {
  ACID_TOP,
  BREAKBEAT_SCORE,
  FAST_SCORE,
  SONG_BARS,
  SONG_SCORE,
  songScore,
  TECHNO_SCORE,
} from './scores'

describe('the loops’ scores', () => {
  it('put a kick on every beat of the techno loop', () => {
    expect(TECHNO_SCORE.kick).toEqual(
      Array.from({ length: 16 }, (_, beat) => beat * 4),
    )
  })

  it('drop the fast loop’s kicks for the snare roll in its last half bar', () => {
    expect(FAST_SCORE.kick).toHaveLength(14)
    expect(FAST_SCORE.kick.at(-1)).toBe(52)
    expect(FAST_SCORE.backbeat.filter(n => n >= 56)).toHaveLength(8)
  })

  it('put the breakbeat’s snare on two and four', () => {
    expect(BREAKBEAT_SCORE.backbeat.slice(0, 2)).toEqual([4, 12])
  })

  it('give each loop four bars of sixteenths', () => {
    for (const score of [TECHNO_SCORE, FAST_SCORE, BREAKBEAT_SCORE])
      expect(score.steps).toBe(64)
  })

  it('open the song without a kick and bring it in on the third bar', () => {
    expect(SONG_BARS).toBe(20)
    expect(SONG_SCORE.steps).toBe(320)
    expect(SONG_SCORE.kick[0]).toBe(32)
  })

  it('take the song’s hats as the backbeat in a bar with no clap', () => {
    expect(SONG_SCORE.backbeat.filter(n => n < 16)).toEqual([2, 6, 10, 14])
    // The first drop claps on two and four.
    expect(SONG_SCORE.backbeat.filter(n => n >= 96 && n < 112)).toEqual([
      100, 108,
    ])
  })

  it('leave the break without a kick', () => {
    expect(SONG_SCORE.kick.filter(n => n >= 160 && n < 192)).toEqual([])
  })
})

describe('songScore', () => {
  const song = {
    bpm: 120,
    start: 0.25,
    steps: 32,
    kick: [0, 4, 8, 12, 16],
    hat: [2, 3, 6, 10],
    notes: [0, null, 12, 24],
  }

  it('times a song from its tempo and its first sixteenth', () => {
    const score = songScore(song)
    expect(score.stepSeconds).toBe(0.125)
    expect(score.start).toBe(0.25)
    expect(score.steps).toBe(32)
    expect(score.kick).toEqual([0, 4, 8, 12, 16])
  })

  it('answers the kick with the offbeat hats when the song has no backbeat', () => {
    expect(songScore(song).backbeat).toEqual([2, 6, 10])
    expect(songScore({ ...song, backbeat: [4, 12] }).backbeat).toEqual([4, 12])
  })

  it('scales the notes so the highest reaches the top of the swing', () => {
    const { notes } = songScore(song)
    expect(notes.slice(0, 5)).toEqual([0, null, ACID_TOP / 2, ACID_TOP, null])
    expect(notes).toHaveLength(32)
  })

  it('refuses a step outside the song and a tempo of 0', () => {
    expect(() => songScore({ ...song, kick: [32] })).toThrow(/outside/)
    expect(() => songScore({ ...song, hat: [1.5] })).toThrow(/outside/)
    expect(() => songScore({ ...song, bpm: 0 })).toThrow(/tempo/)
  })
})
