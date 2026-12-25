import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { FAILING_SET } from './looks'

import type { Controls } from '../core/controls'
import type { Codec } from './hashParams'
import type { PadAxis } from './XYPad'

// Several circuits running at once over one keyed dancer. Alone each is an
// experiment of its own; together a loop feeds on the dancer and a fault bends
// the whole screen.

// A circuit the page can switch in, and the two controls its joystick turns.
export interface Circuit {
  slug: string
  name: string
  patch: Partial<Controls>
  x: PadAxis
  y: PadAxis
  // It takes over how the set finds its sync. Two of these at once mostly leave
  // a black or a white screen, so Randomize draws one at the most.
  sync?: true
  // It breaks the picture well only where a preset has tuned it, so Randomize
  // leaves it out.
  tuned?: true
}

// In the order they go onto the board. Several set the same few controls of the
// set, and the later one wins.
export const CIRCUITS: readonly Circuit[] = [
  {
    // The keyer fills round the dancer from a frame store that records her a few
    // times a second, so she leaves copies.
    slug: 'ghosts',
    name: 'Ghosts',
    patch: {
      bKeyFill: 2,
      bKeyFillFraming: 1,
      bKeyFillHueDeg: 20,
      cfbHold: 29,
    },
    x: {
      key: 'cfbHold',
      low: 'few',
      high: 'many',
      min: 59,
      max: 3,
      step: 2,
    },
    y: {
      key: 'bKeyFillHueDeg',
      low: 'one colour',
      high: 'colour turns',
      min: 0,
      max: 45,
      step: 1,
    },
  },
  {
    // A tube camera films the set. Its orthicon rings each highlight with dark.
    slug: 'camera',
    name: 'Camera loop',
    patch: {
      fbMix: 0.66,
      fbGain: 1.3,
      fbZoom: 1.01,
      fbRotateDeg: 2,
      fbFocus: 0.3,
      fbBlack: 0.05,
      fbKnee: 0.6,
      fbVign: 0.4,
      fbHalo: 1.6,
      fbHaloPx: 18,
      fbLag: 0.5,
      fbComet: 0.5,
      crtBloom: 0.5,
      crtHalation: 0.4,
      scanBloom: 0.4,
    },
    x: {
      key: 'fbRotateDeg',
      low: 'spins left',
      high: 'spins right',
      min: -12,
      max: 12,
      step: 0.1,
    },
    y: {
      key: 'fbZoom',
      low: 'falls in',
      high: 'bursts out',
      min: 0.92,
      max: 1.1,
      step: 0.002,
    },
  },
  {
    slug: 'enhancer',
    name: 'Bent enhancer',
    patch: {
      enhPeakMHz: 3.5,
      enhPeakQ: 0.77,
      enhPeakBoost: 0.7,
      enhScrapeMHz: 0.3,
    },
    x: {
      key: 'enhPeakMHz',
      low: 'broad',
      high: 'fine',
      min: 3.4,
      max: 3.62,
      step: 0.01,
    },
    y: {
      key: 'enhPeakBoost',
      low: 'soft',
      high: 'hard',
      min: 0.5,
      max: 1.3,
      step: 0.01,
    },
  },
  {
    // An oscillator sweeps a delay line in the backdrop's cable, and the set
    // takes its sync from there. The set keeps a plain sync circuit, because a
    // slower one straightens the sway.
    slug: 'sway',
    name: 'Sway',
    sync: true,
    patch: {
      syncSlicer: 0,
      hHold: 0.35,
      agc: 0,
      synthDelayUs: 12,
      synthAHz: 60,
      synthShape: 2,
      synthJitterUs: 8,
      synthDriftPct: 3,
    },
    x: {
      key: 'synthAHz',
      low: 'one bend',
      high: 'many bends',
      min: 40,
      max: 200,
      step: 1,
    },
    y: {
      key: 'synthDelayUs',
      low: 'sways',
      high: 'swings',
      min: 5,
      max: 15,
      step: 0.1,
    },
  },
  {
    // The tape has been eaten: its creases stick to the drum and jump free. The
    // sync separator follows the peak and the gain is fixed, for the reason
    // stories/vhs.tsx gives.
    slug: 'tape',
    name: 'Chewed tape',
    sync: true,
    patch: {
      tbWowNs: 2500,
      tbStickNs: 9000,
      headSwitchShiftUs: 8,
      headSwitchNoise: 1,
      dropoutRate: 10,
      dropoutLenUs: 40,
      shuttleX: 0.25,
      agc: 0,
      syncSlicer: 1,
      accLagLines: 30,
      afpcLagLines: 40,
    },
    x: {
      key: 'shuttleX',
      low: 'review',
      high: 'cue',
      min: -0.5,
      max: 2,
      step: 0.05,
    },
    y: {
      key: 'tbStickNs',
      low: 'creased',
      high: 'eaten',
      min: 2000,
      max: 12000,
      step: 100,
    },
  },
  {
    slug: 'scrambler',
    name: 'Scrambler',
    sync: true,
    tuned: true,
    patch: {
      scramble: 1,
      scrambleMode: 3,
      decoderDb: 10,
      decoderSkewUs: -2.5,
      decoderKeyKHz: 260,
      syncSlicer: 2,
      hHold: 0.08,
      agc: 1,
      accLagLines: 30,
      afpcLagLines: 40,
    },
    x: {
      key: 'decoderKeyKHz',
      low: 'below the key',
      high: 'above the key',
      min: -200,
      max: 260,
      step: 5,
    },
    y: {
      key: 'decoderSkewUs',
      low: 'gate early',
      high: 'gate on time',
      min: -4,
      max: 0,
      step: 0.1,
    },
  },
  {
    slug: 'roll',
    name: 'Lost hold',
    sync: true,
    patch: {
      hHold: 0.15,
      vHold: 0.15,
      vFreqHz: 60.9,
      syncBendUs: 7,
      hvSagUs: 22,
      hDetuneHz: 120,
      agc: 0,
      abl: 0.3,
      chromaGain: 2.2,
    },
    x: {
      key: 'hDetuneHz',
      low: 'leans left',
      high: 'leans right',
      min: 160,
      max: -160,
      step: 10,
    },
    y: {
      key: 'vFreqHz',
      low: 'rolls down',
      high: 'rolls up',
      min: 62.5,
      max: 57.5,
      step: 0.05,
    },
  },
  {
    // The high voltage sags under whatever is bright, so the dancer drags her
    // own lines sideways.
    slug: 'supply',
    name: 'Weak supply',
    patch: { hvSagUs: 45, hvRing: 0.6 },
    x: {
      key: 'hvSagUs',
      low: 'leans',
      high: 'wraps round',
      min: 14,
      max: 75,
      step: 1,
    },
    y: {
      key: 'hvRing',
      low: 'smooth',
      high: 'ripples',
      min: 0.2,
      max: 1,
      step: 0.02,
    },
  },
  {
    slug: 'dish',
    name: 'Bad dish',
    sync: true,
    patch: { dishOn: 1, dishOffMHz: 3.2, dishSnow: 0.2 },
    x: {
      key: 'dishOffMHz',
      low: 'eats shadows',
      high: 'eats highlights',
      min: -4.5,
      max: 4.5,
      step: 0.05,
    },
    y: {
      key: 'dishSnow',
      low: 'strong',
      high: 'weak',
      min: 0,
      max: 0.7,
      step: 0.01,
    },
  },
  {
    // Past a pull of about 0.3 every dancer comes out as the same rainbow comma.
    slug: 'magnet',
    name: 'Magnet',
    patch: {
      magField: 1.2,
      magPull: 0.14,
      magStain: 1.4,
      magReach: 0.32,
      magHold: 0.6,
      magX: 0.5,
      magY: 0.45,
    },
    x: {
      key: 'magPull',
      low: 'tugs',
      high: 'swallows',
      min: 0.03,
      max: 0.26,
      step: 0.005,
    },
    y: {
      key: 'magStain',
      low: 'bends',
      high: 'rainbows',
      min: 0.2,
      max: 2.4,
      step: 0.02,
    },
  },
]

// The places the dancers stand in chromakeyClips.ts.
const RIBBON = 0
const FLAMENCO = 1
const ICE = 2
const DERVISH = 3
const DANCERS = [RIBBON, FLAMENCO, ICE, DERVISH]

export const anyDancer = () =>
  DANCERS[Math.floor(Math.random() * DANCERS.length)]!

// A circuit named here is on, with these settings over its own.
export type On = Readonly<Record<string, Partial<Controls>>>

export interface Stack {
  slug: string
  name: string
  dancer: number
  on: On
}

// A camera loop hot enough to grow stripes from the dancer's outline alone.
const HOT_CAMERA = {
  fbMix: 0.8,
  fbGain: 1.5,
  fbBlack: 0.04,
  fbVign: 0.3,
  fbHalo: 1.8,
  fbHaloPx: 20,
  fbLag: 0.4,
}

export const STACKS: readonly Stack[] = [
  {
    slug: 'spiral',
    name: 'Ribbon spiral',
    dancer: RIBBON,
    on: { ghosts: {}, camera: {}, supply: {}, magnet: { magPull: 0.12 } },
  },
  {
    slug: 'zebra',
    name: 'Zebra lift',
    dancer: ICE,
    on: { camera: { ...HOT_CAMERA, fbRotateDeg: -5, fbZoom: 1.06 } },
  },
  {
    slug: 'liquid',
    name: 'Liquid ribbon',
    dancer: RIBBON,
    on: {
      ghosts: { cfbHold: 13, bKeyFillHueDeg: 32 },
      camera: { fbRotateDeg: 2.7, fbZoom: 1.04 },
      roll: { hDetuneHz: 80, vFreqHz: 60 },
      supply: { hvSagUs: 27, hvRing: 0.95 },
    },
  },
  {
    slug: 'stolen',
    name: 'Stolen channel',
    dancer: RIBBON,
    on: { ghosts: {}, camera: {}, scrambler: {} },
  },
  {
    slug: 'echo',
    name: 'Dervish echo',
    dancer: DERVISH,
    on: { camera: { ...HOT_CAMERA, fbRotateDeg: 9, fbZoom: 0.95 } },
  },
  {
    slug: 'neon',
    name: 'Neon wobble',
    dancer: FLAMENCO,
    on: { ghosts: {}, enhancer: {}, sway: {} },
  },
  {
    slug: 'halo',
    name: 'Acid halo',
    dancer: RIBBON,
    on: { ghosts: {}, enhancer: {}, magnet: { magPull: 0.1, magReach: 0.3 } },
  },
  {
    slug: 'eaten',
    name: 'Eaten tape',
    dancer: FLAMENCO,
    on: {
      ghosts: {},
      camera: { fbMix: 0.72, fbGain: 1.12, fbZoom: 1.02, fbRotateDeg: 3 },
      tape: {},
    },
  },
  {
    slug: 'melt',
    name: 'Melting dervish',
    dancer: DERVISH,
    on: {
      ghosts: {},
      camera: {},
      magnet: { magPull: 0.22, magReach: 0.4, magField: 1.4, magY: 0.35 },
    },
  },
  {
    slug: 'star',
    name: 'Rolling star',
    dancer: FLAMENCO,
    on: { ghosts: {}, roll: {} },
  },
  {
    slug: 'burning',
    name: 'Burning lift',
    dancer: ICE,
    on: {
      camera: { fbRotateDeg: -0.7, fbZoom: 0.92 },
      tape: { shuttleX: 1.1, tbStickNs: 7800 },
    },
  },
  {
    slug: 'split',
    name: 'Split skirt',
    dancer: DERVISH,
    on: { ghosts: {}, camera: {}, supply: { hvSagUs: 60, hvRing: 0.9 } },
  },
]

// The dancer keyed over the nebula with a bright border, on a worn tape and a
// tired set. A clean signal makes the faults look computed.
const KEYED: Partial<Controls> = {
  ...FAILING_SET,
  hvSagUs: 14,
  chromaGain: 1.9,
  crtSat: 1.3,
  bKey: 1,
  bGain: 1,
  bGenlock: 1,
  bKeyHueDeg: 252,
  bKeyAcceptDeg: 40,
  bKeySpill: 0.8,
  bKeyEdge: 1,
  bKeyEdgeUs: 0.5,
  bKeyEdgeY: 0.7,
  bKeyEdgeHueDeg: 167,
  bKeyEdgeSat: 0.6,
}

// The whole board, so nothing another experiment left on it shows through.
export const boardOf = (on: On): Controls =>
  CIRCUITS.reduce<Controls>(
    (board, { slug, patch }) =>
      on[slug] === undefined ? board : { ...board, ...patch, ...on[slug] },
    { ...DEFAULT_CONTROLS, ...KEYED },
  )

export const namesOn = (on: On) =>
  CIRCUITS.filter(c => c.slug in on).map(c => c.name)

export const stackHash = ({ slug }: Stack) => `#story=stack&preset=${slug}`

// A random stack over a random dancer. The dancer comes with the preset, so the
// link names one of hers.
export const anyStackHash = () => {
  const dancer = anyDancer()
  const { slug } = STACKS.find(s => s.dancer === dancer)!
  return `#${new URLSearchParams({ story: 'stack', preset: slug, on: onCodec.write(anyOn()) })}`
}

const AXES = CIRCUITS.flatMap(({ x, y }) => [x, y])

export const limitsOf = ({ min, max }: PadAxis) =>
  [Math.min(min, max), Math.max(min, max)] as const

const own = (list: string) => {
  const settings: Partial<Controls> = {}
  for (const pair of list.split(',')) {
    const [name, raw = ''] = pair.split(':')
    const key = CONTROL_KEYS.find(k => k === name)
    const value = Number(raw)
    if (key === undefined || raw === '' || !Number.isFinite(value)) continue
    const axis = AXES.find(a => a.key === key)
    const [lo, hi] = axis === undefined ? [value, value] : limitsOf(axis)
    settings[key] = Math.min(hi, Math.max(lo, value))
  }
  return settings
}

// The circuits that are on, each with the settings of its own:
// `ghosts;magnet=magPull:0.12`.
export const onCodec: Codec<On> = {
  read: text => {
    const on: Record<string, Partial<Controls>> = {}
    for (const part of text === '' ? [] : text.split(';')) {
      const [slug = '', list = ''] = part.split('=')
      if (!CIRCUITS.some(c => c.slug === slug)) return null
      on[slug] = own(list)
    }
    return on
  },
  write: on =>
    CIRCUITS.flatMap(({ slug }) => {
      const settings = on[slug]
      if (settings === undefined) return []
      const list = Object.entries(settings)
        .map(([key, value]) => `${key}:${+value.toFixed(4)}`)
        .join(',')
      return [list === '' ? slug : `${slug}=${list}`]
    }).join(';'),
}

// On one of the axis's own steps, which keeps the frame store on odd frames.
const inside = ({ min, max, step }: PadAxis, roll: () => number) =>
  min + Math.round(((max - min) * roll()) / step) * step

// Two to four circuits thrown together, each joystick anywhere on its pad.
export const anyOn = (roll: () => number = Math.random): On => {
  const count = 2 + Math.floor(roll() * 3)
  let left = CIRCUITS.filter(c => !c.tuned)
  const drawn: Circuit[] = []
  while (drawn.length < count) {
    const next = left[Math.floor(roll() * left.length)]!
    drawn.push(next)
    left = left.filter(c => c !== next && !(next.sync && c.sync))
  }
  return Object.fromEntries(
    drawn.map(({ slug, x, y }) => [
      slug,
      { [x.key]: inside(x, roll), [y.key]: inside(y, roll) },
    ]),
  )
}
