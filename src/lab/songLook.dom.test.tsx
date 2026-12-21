import { describe, expect, it } from 'vitest'

import { songScore } from '../core/signal/songscore'
import { SONG_SCORE } from './scores'
import { songLook, songParts } from './songLook'
import { STORIES } from './stories'

const FOUR = [0, 4, 8, 12]

// A song from runs of bars, each a kick, a clap or neither.
const song = (runs: readonly ['kick' | 'claps' | 'none', number][]) => {
  const bars = runs.flatMap(([kind, n]) => Array<string>(n).fill(kind))
  const on = (kind: string, steps: readonly number[]) =>
    bars.flatMap((k, bar) => (k === kind ? steps.map(n => bar * 16 + n) : []))
  return songScore({
    bpm: 128,
    steps: bars.length * 16,
    kick: on('kick', FOUR),
    backbeat: on('claps', [4, 12]),
  })
}

const named = (score: ReturnType<typeof song>) =>
  songParts(score).map(p => `${p.kind} ${p.bar}+${p.bars}`)

describe('the parts of a song', () => {
  it('splits a break into its claps and its build', () => {
    expect(
      named(
        song([
          ['kick', 8],
          ['claps', 4],
          ['none', 8],
          ['kick', 8],
        ]),
      ),
    ).toEqual(['kick 0+8', 'claps 8+4', 'build 12+8', 'kick 20+8'])
  })

  it('holds the look through a bar or two with no kick', () => {
    expect(
      named(
        song([
          ['kick', 6],
          ['none', 2],
          ['kick', 8],
        ]),
      ),
    ).toEqual(['kick 0+8', 'kick 8+8'])
  })

  it('builds into the kick at the end of a long break full of claps', () => {
    expect(
      named(
        song([
          ['kick', 8],
          ['claps', 24],
          ['kick', 8],
        ]),
      ),
    ).toEqual(['kick 0+8', 'claps 8+16', 'build 24+8', 'kick 32+8'])
  })

  it('gives each eight bars of kick its own look', () => {
    const parts = songParts(
      song([
        ['kick', 16],
        ['none', 8],
        ['kick', 16],
      ]),
    ).filter(p => p.kind === 'kick')
    expect(parts.map(p => p.knock)).toEqual([0, 1, 2, 3])
  })
})

describe('the song’s look', () => {
  it('opens the camera loop through a build and clears it on the kick', () => {
    const [build, kick] = songParts(
      song([
        ['none', 8],
        ['kick', 8],
      ]),
    )
    const mix = (bars: number) => songLook(build!, bars).patch.fbMix!
    expect(mix(7)).toBeGreaterThan(mix(1) + 0.25)
    expect(songLook(kick!, 0).patch.fbMix).toBeLessThan(0.2)
  })

  it('writes only controls the audio experiment owns', () => {
    const { owns } = STORIES.find(s => s.id === 'audioglitch')!
    const owned = (key: string) =>
      owns.some(o =>
        o.endsWith('*') ? key.startsWith(o.slice(0, -1)) : o === key,
      )
    const looks = [0, 1, 2, 3].flatMap(knock => [
      songLook({ kind: 'kick', bar: 0, bars: 8, knock }, 0),
    ])
    for (const part of songParts(SONG_SCORE)) looks.push(songLook(part, 0))
    looks.push(songLook({ kind: 'claps', bar: 0, bars: 4, knock: 0 }, 0))
    const keys = looks.flatMap(look => Object.keys(look.patch))
    expect(keys.filter(key => !owned(key))).toEqual([])
  })
})
