import { BAR } from '../core/signal/songscore'
import { TUBE_CAMERA, WEAK_SUPPLY, WORN_TAPE, wobble } from './looks'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Score, Voice } from '../core/signal/songscore'
import type { Look } from './looks'

// Plays the picture from the parts of a song. While the kick plays, each one
// knocks the picture or clears a loop that has grown over it. Where the kick
// drops out, the clap throws the picture round a magnet, and then the camera's
// loop grows stripes until the kick comes back.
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

export function fireOn(engine: Engine, { fires }: SongLook, voice: Voice) {
  for (const [id, by] of Object.entries(fires ?? {}))
    if (by === voice) engine.fireMod(Number(id))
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

const punch = (swing: number) =>
  swung(PUNCH, 'crtZoom', 'hit', swing, [0.25, 12])

// The camera's image orthicon rings every highlight with dark, so the loop
// grows stripes that follow the picture's outlines.
const STRIPES: Partial<Controls> = {
  ...WORN_TAPE,
  ...WEAK_SUPPLY,
  ...TUBE_CAMERA,
  hvSagUs: 5,
  fbMix: 0.55,
  fbGain: 1.22,
  fbZoom: 1.004,
  fbShiftX: 0.006,
  fbFocus: 3,
  fbBlack: 0.04,
  fbKnee: 1,
  fbVign: 0.2,
  fbHalo: 1.35,
  fbHaloPx: 17,
  chromaGain: 1.5,
  crtSat: 1.3,
}

// A magnet on the glass turns each lap of the loop a little round it, so the
// trails swirl.
const SWIRL: Partial<Controls> = {
  ...WORN_TAPE,
  ...WEAK_SUPPLY,
  ...TUBE_CAMERA,
  hvSagUs: 6,
  noiseIre: 2,
  chromaNoiseIre: 5,
  magField: 1,
  magX: 0.45,
  magY: 0.45,
  magPull: 0.025,
  magStain: 0,
  magReach: 0.24,
  fbMix: 0.72,
  fbGain: 1.15,
  fbZoom: 1.003,
  fbShiftX: -0.012,
  fbFocus: 0.3,
  fbBlack: 0.05,
  fbKnee: 0.9,
  fbVign: 0.3,
  chromaGain: 1.4,
  crtSat: 1.2,
}

// What the kick does, eight bars at a time. Each one punches in. Over a loop it
// also knocks the loop off the screen, so the bare picture lurches out and the
// loop grows back over it before the next kick.
const KNOCKS: readonly SongLook[] = [
  // The high-voltage supply sags, so the raster pulls sideways and springs
  // back, and the tape wows on the backbeat.
  {
    patch: { ...TAPE, ...WEAK_SUPPLY, dropoutRate: 8, dropoutLenUs: 9 },
    mod: [
      punch(0.55),
      swung(FAULT, 'hvSagUs', 'hit', 34, [-100, 100]),
      swung(ANSWER, 'tbWowNs', 'trig', 2600, [0, 10000], 9),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
  // The tape sticks to the head drum and lets go, which tears the picture, and
  // the raster pulls the other way on the backbeat.
  {
    patch: { ...TAPE, ...WEAK_SUPPLY, chromaGain: 1.6 },
    mod: [
      punch(0.45),
      swung(FAULT, 'tbStickNs', 'hit', 9000, [0, 15000]),
      swung(TRAILS, 'fbMix', 'hit', 0.4, [0, 1]),
      swung(ANSWER, 'hvSagUs', 'trig', -28, [-100, 100], 9),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
  // The backbeat turns the magnet over, so the swirl kicks back the other way.
  {
    patch: SWIRL,
    mod: [
      punch(0.5),
      swung(FAULT, 'hvSagUs', 'hit', 24, [-100, 100]),
      swung(TRAILS, 'fbMix', 'hit', -0.6, [0, 1]),
      swung(ANSWER, 'magField', 'trig', -4, [-4, 4], 5),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
  {
    patch: STRIPES,
    mod: [
      punch(0.5),
      swung(FAULT, 'hvSagUs', 'hit', 38, [-100, 100]),
      swung(TRAILS, 'fbMix', 'hit', -0.55, [0, 1]),
      swung(ANSWER, 'hvSagUs', 'trig', -22, [-100, 100], 9),
    ],
    fires: { [ANSWER]: 'backbeat' },
  },
]

// With the kick out, the clap takes the punch. It opens the camera's trails,
// throws them round a magnet on the glass and pulls the raster the other way.
const CLAPS: SongLook = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    ...TUBE_CAMERA,
    hvSagUs: 5,
    magField: 1,
    magX: 0.6,
    magY: 0.4,
    magPull: 0.012,
    magStain: 0,
    magReach: 0.3,
    fbMix: 0.3,
    fbGain: 1.25,
    fbZoom: 1.004,
    fbKnee: 0.9,
    chromaGain: 1.7,
    crtSat: 1.3,
  },
  mod: [
    swung(PUNCH, 'crtZoom', 'trig', 0.4, [0.25, 12], 8),
    swung(FAULT, 'hvSagUs', 'trig', -40, [-100, 100], 7),
    swung(TRAILS, 'magPull', 'trig', 0.4, [0, 0.5], 5),
    swung(ANSWER, 'fbMix', 'trig', 0.45, [0, 1], 3),
  ],
  fires: {
    [PUNCH]: 'backbeat',
    [FAULT]: 'backbeat',
    [TRAILS]: 'backbeat',
    [ANSWER]: 'backbeat',
  },
}

const between = (from: number, to: number, at: number, curve = 1) =>
  from + (to - from) * at ** curve

// The camera loop at `at` of the way through a build, from 0 to 1. Its stripes
// grow in broad and faint, and get finer and harder until the kick clears them.
const build = (at: number): SongLook => ({
  patch: {
    ...STRIPES,
    fbMix: between(0.25, 0.66, at, 0.8),
    fbGain: between(1.1, 1.3, at),
    fbZoom: between(1.002, 1.01, at, 1.4),
    fbHalo: between(0.5, 1.7, at, 0.7),
    fbHaloPx: between(26, 13, at),
    chromaGain: between(1.4, 1.8, at),
  },
  mod: [
    swung(PUNCH, 'crtZoom', 'trig', 0.25, [0.25, 12], 7),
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
