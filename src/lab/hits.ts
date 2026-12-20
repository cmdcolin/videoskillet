// One-shot hits played over the board: each knocks the set once and lets it
// settle back within a second or two, and the board keeps nothing. They are
// the app's own one-shot presets of the same names (src/ui/presets.ts), kept
// here because the lab builds on src/core alone.

import { PULLS } from '../core/signal/modstate'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { ModSource } from '../core/signal/modstate'
import type { ShotPlan } from '../core/signal/shot'

interface Routing {
  target: ControlKey
  source: ModSource
  rateHz: number
  // A share of the control's travel, as in the app's presets.
  depth: number
  // The control's slider range, from src/ui/controls.ts.
  range: readonly [number, number]
}

export interface Hit {
  slug: string
  name: string
  patch: Partial<Controls>
  mod: readonly Routing[]
}

export const HITS: readonly Hit[] = [
  {
    slug: 'punch',
    name: 'punch in',
    patch: { hHold: 0.5, bendPeriod: 40, noiseIre: 1.5, lumaMHz: 3.2 },
    mod: [
      {
        target: 'hHold',
        source: 'trig',
        rateHz: 4,
        depth: 0.35,
        range: [0.02, 2],
      },
      {
        target: 'bendUs',
        source: 'trig',
        rateHz: 1.1,
        depth: 0.3,
        range: [-120, 120],
      },
    ],
  },
  {
    slug: 'channel',
    name: 'channel change',
    patch: { vFreqHz: 58 },
    mod: [
      { target: 'rfSnow', source: 'trig', rateHz: 3, depth: 1, range: [0, 1] },
      {
        target: 'rfMistuneMHz',
        source: 'trig',
        rateHz: 2.5,
        depth: 0.3,
        range: [-1, 4],
      },
      {
        target: 'vHold',
        source: 'pull',
        rateHz: 1.2,
        depth: 0.85,
        range: [0, 1],
      },
      {
        target: 'hHold',
        source: 'pull',
        rateHz: 2,
        depth: 0.16,
        range: [0.02, 2],
      },
    ],
  },
  {
    slug: 'lightning',
    name: 'lightning',
    patch: { agc: 0.6, hvRing: 0.3 },
    mod: [
      {
        target: 'strikeRate',
        source: 'trig',
        rateHz: 0.9,
        depth: 0.5,
        range: [0, 20],
      },
      {
        target: 'impulseRate',
        source: 'trig',
        rateHz: 1.4,
        depth: 0.5,
        range: [0, 24],
      },
      {
        target: 'rfSnow',
        source: 'trig',
        rateHz: 1,
        depth: 0.3,
        range: [0, 1],
      },
      {
        target: 'hvSagUs',
        source: 'trig',
        rateHz: 1.5,
        depth: 0.06,
        range: [-100, 100],
      },
    ],
  },
  {
    slug: 'degauss',
    name: 'degauss',
    patch: {
      crtPurityX: 0.5,
      crtPurityY: 0.5,
      crtPuritySize: 1.2,
      bendShape: 2,
      crtBloom: 0.3,
    },
    mod: [
      {
        target: 'crtPurity',
        source: 'ring',
        rateHz: 4,
        depth: 0.5,
        range: [-3, 3],
      },
      {
        target: 'crtPurityX',
        source: 'ring',
        rateHz: 2.5,
        depth: 0.35,
        range: [0, 1],
      },
      {
        target: 'crtPurityY',
        source: 'ring',
        rateHz: 1.7,
        depth: 0.3,
        range: [0, 1],
      },
      {
        target: 'crtConverge',
        source: 'ring',
        rateHz: 5,
        depth: 0.3,
        range: [-12, 12],
      },
      {
        target: 'vSize',
        source: 'ring',
        rateHz: 7,
        depth: 0.04,
        range: [0.01, 4],
      },
      {
        target: 'bendUs',
        source: 'ring',
        rateHz: 9,
        depth: 0.02,
        range: [-120, 120],
      },
    ],
  },
  {
    slug: 'knock',
    name: 'knocked set',
    patch: { bendShape: 1 },
    mod: [
      {
        target: 'bendUs',
        source: 'ring',
        rateHz: 5,
        depth: 0.12,
        range: [-120, 120],
      },
      {
        target: 'vSize',
        source: 'ring',
        rateHz: 8,
        depth: 0.04,
        range: [0.01, 4],
      },
    ],
  },
]

// Switches a hit flips for its length, rather than easing toward.
const SWITCHES: ReadonlySet<ControlKey> = new Set<ControlKey>(['bendShape'])

// Ids clear of the board's own routings.
const FIRST_ID = 200

export function shotOf(hit: Hit, level = 1): ShotPlan {
  const slots = hit.mod.map((r, i): ModSlot => ({
    id: FIRST_ID + i,
    source: r.source,
    rateHz: r.rateHz,
    depth: r.depth * (PULLS.has(r.source) ? -1 : 1),
    target: r.target,
    min: r.range[0],
    max: r.range[1],
  }))
  return {
    slots,
    setup: hit.patch,
    level,
    switchKeys: SWITCHES,
    // Every key a hit sets is live on the lab's set.
    inert: () => false,
  }
}

export const hitBySlug = (slug: string) => HITS.find(h => h.slug === slug)
