import { describe, expect, it, vi } from 'vitest'

import { NOTE_TOP, scorePlayer, songScore } from './songscore'

import type { Voice } from './songscore'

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
    expect(notes.slice(0, 5)).toEqual([0, null, NOTE_TOP / 2, NOTE_TOP, null])
    expect(notes).toHaveLength(32)
  })

  it('refuses a step outside the song and a tempo of 0', () => {
    expect(() => songScore({ ...song, kick: [32] })).toThrow(/outside/)
    expect(() => songScore({ ...song, hat: [1.5] })).toThrow(/outside/)
    expect(() => songScore({ ...song, bpm: 0 })).toThrow(/tempo/)
  })
})

describe('scorePlayer', () => {
  const score = songScore({
    bpm: 150,
    start: -0.2,
    steps: 32,
    kick: [0, 4, 16],
    hat: [2],
    notes: [0, 12],
  })
  const audio = () => ({
    strike: vi.fn(),
    holdDetector: vi.fn(),
    phrase: null as number | null,
    note: null as number | null,
  })

  it('strikes once for each kick the sound reaches, however late the frame', () => {
    const a = audio()
    const heard: Voice[] = []
    const play = scorePlayer(a, voice => heard.push(voice))
    play(score, -0.2)
    play(score, -0.15)
    expect(a.strike).toHaveBeenCalledTimes(1)
    // Three steps on in one frame, past the hat to the next kick.
    play(score, 0.2)
    expect(a.strike).toHaveBeenCalledTimes(2)
    expect(heard).toEqual(['kick', 'backbeat', 'hat', 'kick'])
  })

  it('plays only the step it lands on after a seek or a hidden tab', () => {
    const a = audio()
    const play = scorePlayer(a)
    play(score, 0)
    play(score, 1.45)
    expect(a.strike).toHaveBeenCalledTimes(1)
  })

  it('waits for the first sixteenth', () => {
    const a = audio()
    scorePlayer(a)({ ...score, start: 1 }, 0.5)
    expect(a.strike).not.toHaveBeenCalled()
  })
})
