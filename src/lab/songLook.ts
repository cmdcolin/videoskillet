import { BAR } from '../core/signal/songscore'
import { wobble } from './looks'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { Score, Voice } from '../core/signal/songscore'
import type { Look } from './looks'

// Plays the picture from the parts of a song. While the kick plays, the
// picture rests on a worn tape and each kick knocks it. Where the kick drops
// out, the camera films its own screen and the loop opens until the kick comes
// back and clears it.
export type PartKind = 'kick' | 'claps' | 'build'

export interface SongPart {
  kind: PartKind
  // The part's first bar and how many it runs for.
  bar: number
  bars: number
  // For a part with a kick, which of the kick's looks it wears.
  knock: number
}

// A kick that rests for a bar or two is a fill, and the look holds through it.
const SHORTEST_BREAK = 3
// A break is read in phrases of four bars, so one stray clap in a build is
// no part of its own.
const PHRASE = 4
// How long before the kick comes back a long break starts to build.
const BUILD_BARS = 8
// The kick's look changes on the downbeat of each eight bars.
const KNOCK_BARS = 8

// The voices that fire a look's one-shot routings, by routing.
export interface SongLook extends Look {
  fires?: Readonly<Record<number, Voice>>
}

const swung = (
  id: number,
  target: ControlKey,
  source: ModSlot['source'],
  swing: number,
  range: readonly [number, number],
  rateHz = 1,
) => wobble(id, target, source, rateHz, swing / (range[1] - range[0]), range)

const TAPE: Partial<Controls> = {
  noiseIre: 3,
  colorUnderMix: 1,
  headSwitchNoise: 1,
  tbJitterNs: 40,
  chromaGain: 1.4,
  crtSat: 1.2,
  hHold: 0.3,
  fbMix: 0.12,
  fbGain: 0.98,
  fbZoom: 1.004,
}

const PUNCH = 1
const FAULT = 2
const TRAILS = 3
const ANSWER = 4
const EXTRA = 5

const punch = (swing: number) =>
  swung(PUNCH, 'crtZoom', 'hit', swing, [0.25, 12])

// What the kick does, eight bars at a time. Each one punches in, and then
// breaks a different part of the chain.
const KNOCKS: readonly SongLook[] = [
  // The high-voltage supply sags, so the raster pulls sideways and springs
  // back, and the tape wows on the backbeat.
  {
    patch: TAPE,
    mod: [
      punch(0.4),
      swung(FAULT, 'hvSagUs', 'hit', 34, [-100, 100]),
      swung(ANSWER, 'tbWowNs', 'trig', 1900, [0, 10000], 9),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
  // The camera's own trails flood the screen and drain before the next kick.
  {
    patch: { ...TAPE, fbRotateDeg: 0.6, chromaGain: 1.7 },
    mod: [
      punch(0.65),
      swung(TRAILS, 'fbMix', 'hit', 0.75, [0, 1]),
      swung(FAULT, 'fbZoom', 'hit', 0.12, [0.2, 4]),
      swung(ANSWER, 'fbRotateDeg', 'trig', 3, [-180, 180], 8),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
  // The tape sticks to the head drum and lets go, which tears the picture, and
  // the raster pulls the other way on the backbeat.
  {
    patch: { ...TAPE, chromaGain: 1.6 },
    mod: [
      punch(0.45),
      swung(FAULT, 'tbStickNs', 'hit', 9000, [0, 15000]),
      swung(TRAILS, 'fbMix', 'hit', 0.4, [0, 1]),
      swung(ANSWER, 'hvSagUs', 'trig', -28, [-100, 100], 9),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
  // Both at once: the raster pulls one way on the kick and the other way on
  // the backbeat, through trails that turn over each two bars.
  {
    patch: { ...TAPE, chromaGain: 1.8 },
    mod: [
      punch(0.5),
      swung(FAULT, 'hvSagUs', 'hit', 40, [-100, 100]),
      swung(TRAILS, 'fbMix', 'hit', 0.6, [0, 1]),
      swung(ANSWER, 'tbWowNs', 'trig', 2600, [0, 10000], 8),
      swung(EXTRA, 'fbRotateDeg', 'climb', 3, [-180, 180]),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
]

// With the kick out, the clap takes its punch and tears the picture the other
// way.
const CLAPS: SongLook = {
  patch: { ...TAPE, fbMix: 0.35, fbZoom: 1.006 },
  mod: [
    swung(PUNCH, 'crtZoom', 'trig', 0.32, [0.25, 12], 8),
    swung(FAULT, 'hvSagUs', 'trig', -45, [-100, 100], 7),
    swung(ANSWER, 'fbShiftY', 'trig', 0.012, [-1, 1], 10),
  ],
  fires: { [PUNCH]: 'backbeat', [FAULT]: 'backbeat', [ANSWER]: 'hat' },
}

const between = (from: number, to: number, at: number, curve = 1) =>
  from + (to - from) * at ** curve

// The camera loop at `at` of the way through a build, from 0 to 1. It stays
// just short of running away, turning slowly, until the kick clears it.
const build = (at: number): SongLook => ({
  patch: {
    ...TAPE,
    fbMix: between(0.35, 0.93, at, 0.8),
    fbGain: between(0.99, 1.05, at),
    fbZoom: between(1, 1.022, at, 1.4),
    fbRotateDeg: between(0, 1.6, at, 1.6),
    chromaGain: between(1.4, 2.1, at),
  },
  mod: [
    swung(PUNCH, 'crtZoom', 'trig', 0.12, [0.25, 12], 7),
    swung(ANSWER, 'fbShiftY', 'trig', 0.01, [-1, 1], 6),
  ],
  fires: { [PUNCH]: 'backbeat', [ANSWER]: 'hat' },
})

// The look at a place in a part, in bars from the part's start.
export const songLook = (part: SongPart, bars: number): SongLook =>
  part.kind === 'kick'
    ? KNOCKS[part.knock]!
    : part.kind === 'claps'
      ? CLAPS
      : build(Math.min(1, Math.max(0, bars / part.bars)))

const kindOfBar = (score: Score, bar: number): PartKind => {
  const has = (steps: readonly number[], n?: number) =>
    steps.some(
      s => Math.floor(s / BAR) === bar && (n === undefined || s % BAR === n),
    )
  return has(score.kick)
    ? 'kick'
    : has(score.backbeat, 4) && has(score.backbeat, 12)
      ? 'claps'
      : 'build'
}

// The parts of a song, from its score.
export const songParts = (score: Score): SongPart[] => {
  const runs: { kind: PartKind; bar: number; bars: number }[] = []
  const add = (kind: PartKind, bar: number, bars: number) => {
    const last = runs.at(-1)
    if (last?.kind === kind) last.bars += bars
    else runs.push({ kind, bar, bars })
  }
  const all = Math.ceil(score.steps / BAR)
  const kinds = Array.from({ length: all }, (_, bar) => kindOfBar(score, bar))
  for (let bar = 0; bar < all;) {
    const kicks = kinds[bar] === 'kick'
    let end = bar
    while (end < all && (kinds[end] === 'kick') === kicks) end++
    const fill = !kicks && end - bar < SHORTEST_BREAK && bar > 0 && end < all
    if (kicks || fill) add('kick', bar, end - bar)
    else
      for (let from = bar; from < end;) {
        const to = Math.min(end, (Math.floor(from / PHRASE) + 1) * PHRASE)
        const phrase = kinds.slice(from, to)
        const claps = phrase.filter(kind => kind === 'claps').length
        // A long break opens the loop over its last bars, whatever claps play.
        const last =
          end - bar > BUILD_BARS && end < all && from >= end - BUILD_BARS
        add(
          claps * 2 > phrase.length && !last ? 'claps' : 'build',
          from,
          to - from,
        )
        from = to
      }
    bar = end
  }
  let knock = -1
  return runs.flatMap(({ kind, bar, bars }): SongPart[] =>
    kind === 'kick'
      ? Array.from({ length: Math.ceil(bars / KNOCK_BARS) }, (_, n) => ({
          kind,
          bar: bar + n * KNOCK_BARS,
          bars: Math.min(KNOCK_BARS, bars - n * KNOCK_BARS),
          knock: ++knock % KNOCKS.length,
        }))
      : [{ kind, bar, bars, knock: 0 }],
  )
}
