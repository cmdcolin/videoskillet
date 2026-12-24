import { describe, expect, it, vi } from 'vitest'

import { NOTE_TOP, scorePlayer, songScore, stepAt } from './songscore'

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

  it('plays a stretch with a beat of its own from its own score', () => {
    const own = { bpm: 100, start: 2.05, steps: 32, kick: [0, 4, 8] }
    const song = songScore({
      bpm: 150,
      steps: 64,
      kick: [0, 4, 8, 12, 48],
      stretches: [{ from: 2, to: 4, score: own }],
    })
    const a = audio()
    const play = scorePlayer(a)
    const struck: number[] = []
    for (let frame = 0; frame < 330; frame++) {
      const before = a.strike.mock.calls.length
      play(song, frame / 60)
      if (a.strike.mock.calls.length > before) struck.push(frame / 60)
    }
    const kicks = [0, 0.4, 0.8, 1.2, 2.05, 2.65, 3.25, 4.8]
    expect(struck).toHaveLength(kicks.length)
    struck.forEach((at, i) => {
      expect(at).toBeGreaterThanOrEqual(kicks[i]! - 1e-9)
      expect(at - kicks[i]!).toBeLessThan(1 / 60 + 1e-9)
    })
  })

  it('carries on from its step when the loop is edited as it plays', () => {
    const a = audio()
    const heard: Voice[] = []
    const play = scorePlayer(a, voice => heard.push(voice))
    play(score, 1.35)
    play(score, 1.42)
    expect(heard).toEqual(['bar', 'kick'])
    // The same loop written again, half a step into the kick, then a frame later
    // at the bar.
    const edited = { ...score, hat: [2, 18] }
    play(edited, 1.45)
    expect(a.strike).toHaveBeenCalledTimes(1)
    play({ ...edited }, 1.65)
    expect(heard.filter(v => v === 'hat')).toHaveLength(1)
  })

  it('waits for the first sixteenth', () => {
    const a = audio()
    scorePlayer(a)({ ...score, start: 1 }, 0.5)
    expect(a.strike).not.toHaveBeenCalled()
  })
})

describe('stepAt', () => {
  it('starts a swung sixteenth when it plays, early or late', () => {
    const score = songScore({
      bpm: 150,
      steps: 32,
      kick: [0],
      swing: [0, 0.03, 0, -0.03],
    })
    const at = (seconds: number) => stepAt(score, seconds)
    expect([0.12, 0.131].map(at)).toEqual([0, 1])
    expect([0.199, 0.201].map(at)).toEqual([1, 2])
    expect([0.269, 0.271, 0.31, 0.399].map(at)).toEqual([2, 3, 3, 3])
    expect([-0.01, 0, 0.401].map(at)).toEqual([null, 0, 4])
  })
})
