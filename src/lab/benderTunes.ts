// bender's combinations as the lab plays them, each beside the fault in the
// picture's own path that does to the picture what the bend does to the sound.
// One pad turns both: `x` and `y` run from 0 to 1 over bender's own pad.

import { BOXED_SET, FAILING_SET, wobble } from './looks'

import type { Engine } from '../core/gpu/pipeline'
import type { BenderBoard } from './bender'
import type { Report } from './bender/player'
import type { Look } from './looks'

export interface BenderTune {
  // bender's id for the combination, with its name and what its pad does as
  // bender has them. A test holds these to the bundled engine.
  id: string
  name: string
  across: string
  up: string
  start: readonly [x: number, y: number]
  // What gives way in the picture, for the line under the names.
  picture: string
  look: (x: number, y: number) => Look
  // The picture jumps back each time bender's disc player does.
  rewinds?: boolean
}

// Routings the reports fire. The kick needs none: it strikes the engine's own
// onset envelope, which the `hit` source reads.
const CLAP = 20
const SKIP = 21
const SAG = 30
const SHRINK = 31

const between = (from: number, to: number, t: number) => from + (to - from) * t

// A clap or a snare knocks the colour crystal off frequency for a moment.
const claps = (depth: number) =>
  wobble(CLAP, 'scDetuneKHz', 'trig', 7, depth, [-200, 200])

// The set runs off bender's cells. An envelope that never fades holds how far
// they have run down, and the raster slumps and shrinks by that much.
const ON_THE_CELLS = [
  wobble(SAG, 'hvSagUs', 'trig', 0, 0.35, [-100, 100]),
  wobble(SHRINK, 'vSize', 'trig', 0, -0.12, [0.01, 4]),
]

export const BENDER_TUNES: readonly BenderTune[] = [
  {
    // The deck's dropout patcher fires where the disc player skips, and an
    // enhancer in a loop howls as the filter does.
    id: 'tornacid',
    name: 'The acid line tears',
    across: 'torn',
    up: 'screaming',
    start: [0.15, 0.2],
    picture: 'the tape deck patches holes that are not there',
    look: (x, y) => ({
      patch: {
        ...BOXED_SET,
        misfireMode: 2,
        misfireLevelIre: 0,
        misfireNoiseIre: 10,
        misfireWanderUs: between(3, 9, x),
        enhLoopUs: 7,
        noiseIre: 3,
        chromaGain: 1.9,
      },
      mod: [
        wobble(
          1,
          'misfireLevelIre',
          'hit',
          1,
          between(0.45, 0.75, x),
          [0, 110],
        ),
        wobble(SKIP, 'relockPull', 'trig', 5, between(0.2, 1, x), [0, 1]),
        wobble(2, 'enhLoopGain', 'hit', 1, between(0, 0.75, y), [0, 1.5]),
        wobble(3, 'hvSagUs', 'hit', 1, between(0.08, 0.2, x), [-100, 100]),
        claps(between(0.02, 0.12, y)),
        ...ON_THE_CELLS,
      ],
    }),
  },
  {
    // The picture sits in a frame store that jumps back as the disc does.
    id: 'rewind',
    name: 'The beat rewinds',
    across: 'rearranged',
    up: 'wound up',
    start: [0.2, 0.1],
    picture: 'the picture jumps back with the disc',
    rewinds: true,
    look: (x, y) => ({
      patch: {
        ...FAILING_SET,
        dropoutComp: 1,
        dropoutLenUs: 30,
        chromaGain: 2.2,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'tbStickNs', 'hit', 1, between(0.2, 0.35, x), [0, 15_000]),
        wobble(
          SKIP,
          'dropoutRate',
          'trig',
          4,
          between(0.15, 0.35, y),
          [0, 240],
        ),
        wobble(2, 'relockPull', 'hit', 1, between(0.1, 0.8, y), [0, 1]),
        claps(0.04),
        ...ON_THE_CELLS,
      ],
    }),
  },
  {
    // The cells that go flat under the toy are the set's as well.
    id: 'scratched',
    name: 'Scratched disc, flat cells',
    across: 'scratches',
    up: 'cells dying',
    start: [0.1, 0.1],
    picture: 'the TV runs down on the same batteries',
    rewinds: true,
    look: (x, y) => ({
      patch: {
        ...FAILING_SET,
        hvRing: 0.9,
        hHold: between(0.3, 0.12, y),
        vHold: between(1, 0.3, y),
        audioRoll: between(0, 12, y),
        audioSagUs: 20,
        chromaGain: 1.9,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'audioLoad', 'hit', 1, between(0.25, 0.7, y), [0, 12]),
        wobble(SKIP, 'dropoutRate', 'trig', 4, between(0.1, 1, x), [0, 240]),
        claps(0.03),
        ...ON_THE_CELLS,
      ],
    }),
  },
  {
    // The output goes round to the input in both: a camera at its own monitor.
    id: 'eatsitself',
    name: 'The board eats itself',
    across: 'fed back',
    up: 'climb',
    start: [0.1, 0.15],
    picture: 'a camera films its own monitor',
    look: (x, y) => ({
      patch: {
        ...FAILING_SET,
        fbMix: between(0.05, 0.3, x),
        fbGain: 1.15,
        fbZoom: 1.05,
        fbRotateDeg: between(0.3, 3, y),
        fbHalo: 1.2,
        fbHaloPx: 14,
        fbKnee: 1,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'fbMix', 'hit', 1, between(0.45, 0.6, x), [0, 1]),
        wobble(2, 'fbZoom', 'hit', 1, 0.1, [1, 2]),
        wobble(3, 'relockPull', 'hit', 1, between(0.3, 0.8, x), [0, 1]),
        wobble(4, 'hvSagUs', 'hit', 1, between(0.06, 0.15, x), [-100, 100]),
        claps(between(0.02, 0.1, y)),
        ...ON_THE_CELLS,
      ],
    }),
  },
  {
    // An echo of a broadcast is a ghost, later and louder as the tape's is.
    id: 'echotakesover',
    name: 'The echo takes over',
    across: 'echo',
    up: 'tape speed',
    start: [0.2, 0.05],
    picture: 'the station arrives twice',
    look: (x, y) => ({
      patch: {
        ...FAILING_SET,
        // A separator or a gain control that hunts takes the ghost's sync for
        // the station's, and the whole picture flashes white.
        agc: 0,
        syncSlicer: 0,
        ghostGain: between(0.1, 0.25, x),
        ghostDelayUs: between(12, 2.5, y),
        chromaGain: 1.9,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'ghostGain', 'hit', 1, between(0.12, 0.17, x), [-1, 1]),
        wobble(2, 'ghostDelayUs', 'hit', 1, 0.2, [0, 20]),
        wobble(3, 'relockPull', 'hit', 1, between(0.1, 0.6, x), [0, 1]),
        claps(0.05),
        ...ON_THE_CELLS,
      ],
    }),
  },
  {
    // Both go out by FM and lose the carrier. The picture's receiver is a dish.
    id: 'station',
    name: 'The drums steal the station',
    across: 'the rival',
    up: 'losing it',
    start: [0.15, 0.1],
    picture: 'the dish slips off its satellite',
    look: (x, y) => ({
      patch: {
        ...BOXED_SET,
        lumaMHz: 4.2,
        demodMHz: 0.8,
        dropoutRate: 2,
        syncSlicer: 1,
        abl: 0,
        agc: 0,
        dishOn: 1,
        dishOffMHz: 0.4,
        dishDevMHz: 9,
        dishWidthMHz: 5.6,
        dishSnow: between(0.2, 0.6, y),
      },
      mod: [
        wobble(1, 'dishOffMHz', 'hit', 1, between(0.12, 0.17, x), [-6, 6]),
        wobble(2, 'dishSnow', 'hit', 1, between(0.15, 0.3, y), [0, 1]),
        claps(0.03),
        ...ON_THE_CELLS,
      ],
    }),
  },
]

const [first] = BENDER_TUNES
export const FIRST_BOARD: BenderBoard = {
  tune: first!.id,
  at: { x: first!.start[0], y: first!.start[1] },
}

// The shortest stretch the picture jumps back over, about four frames.
const SHORTEST_LAP = 0.07

// Plays a tune's look from bender's reports.
export const reportPlayer = (
  engine: Pick<Engine, 'fireMod' | 'rewind'>,
  rewinds: boolean,
) => {
  let laps: number | null = null
  let busyTo = 0
  return (report: Report | null) => {
    const flat = report === null ? 0 : 1 - Math.min(Math.max(report.rail, 0), 1)
    engine.fireMod(SAG, flat)
    engine.fireMod(SHRINK, flat)
    if (report === null) {
      laps = null
      busyTo = 0
      return
    }
    if (report.hits.includes('clap') || report.hits.includes('snare'))
      engine.fireMod(CLAP)
    const skipped = laps !== null && report.laps !== laps
    laps = report.laps
    // A lap wound up into a buzz comes round faster than the picture can.
    if (skipped && report.at >= busyTo) {
      const seconds = Math.max(report.lapSecs, SHORTEST_LAP)
      busyTo = report.at + seconds
      engine.fireMod(SKIP)
      if (rewinds) engine.rewind({ seconds })
    }
  }
}
