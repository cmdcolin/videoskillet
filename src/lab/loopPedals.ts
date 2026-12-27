// bender's pedals for a picture on a tape loop, which goes through them again on
// every lap. A lap multiplies whatever a pedal does, so each is turned far lower
// than in `picturePedals.ts`. Every pad goes from a slow rot at the bottom to a
// fast one at the top.

import { between, SOCKETS, sweep } from './picturePedals'

import type { PicturePedal } from './picturePedals'

const ROT = ['slow rot', 'fast rot'] as const

// The record head makes up for what a lap loses, or the picture would fade to
// black before a pedal got anywhere with it.
export const LOOP_BOARD = { ...SOCKETS, loopHold: 1 }

export const LOOP_PEDALS: readonly PicturePedal[] = [
  {
    id: 'boing',
    name: 'Boing',
    kind: 'spring reverb',
    across: ['short', 'long'],
    up: ROT,
    start: [0.6, 0.35],
    patch: (x, y) => ({
      revMix: between(0.04, 0.25, y),
      revDecayS: sweep(0.5, 4, x),
    }),
  },
  {
    id: 'reel',
    name: 'Old reel',
    kind: 'tape going dull',
    across: ['quiet', 'hissy'],
    up: ROT,
    start: [0.4, 0.4],
    patch: (x, y) => ({
      loopWear: between(0.1, 0.6, y),
      loopHiss: between(0, 0.6, x),
    }),
  },
  {
    id: 'tape',
    name: 'Tape machine',
    kind: 'worn tape',
    across: ['steady', 'warped'],
    up: ROT,
    start: [0.4, 0.4],
    patch: (x, y) => ({
      tapeMix: between(0.3, 1, y),
      tapeWow: between(0.05, 0.6, x),
      tapeDrop: between(0.1, 0.7, y),
    }),
  },
  {
    id: 'wraith',
    name: 'Wraith',
    kind: 'tape echo',
    across: ['soon', 'late'],
    up: ROT,
    start: [0.35, 0.4],
    patch: (x, y) => ({
      delayMs: sweep(21, 137, x),
      dlyFb: 0.25,
      dlyMix: between(0.06, 0.35, y),
    }),
  },
  {
    id: 'comb',
    name: 'Comb',
    kind: 'comb filter',
    across: ['wide', 'tight'],
    up: ROT,
    start: [0.4, 0.35],
    patch: (x, y) => ({
      combHz: sweep(180, 1400, x),
      combFb: 0.6,
      combMix: between(0.05, 0.3, y),
    }),
  },
  {
    id: 'screech',
    name: 'Screech',
    kind: 'resonant filter',
    across: ['fat stripes', 'fine stripes'],
    up: ROT,
    start: [0.4, 0.35],
    patch: (x, y) => ({
      filtHz: sweep(600, 3600, x),
      filtRes: 0.9,
      filtMix: between(0.05, 0.25, y),
    }),
  },
  {
    id: 'tv',
    name: 'TV',
    kind: 'a second television',
    across: ['one picture', 'two pictures'],
    up: ROT,
    start: [0.2, 0.35],
    patch: (x, y) => ({
      tvMix: between(0.05, 0.25, y),
      tvLine: between(76, 302, x),
      tvTear: 0.3,
    }),
  },
  {
    id: 'gnash',
    name: 'Gnash',
    kind: 'distortion',
    across: ['smooth', 'harsh'],
    up: ROT,
    start: [0.5, 0.3],
    patch: (x, y) => ({
      stompMix: between(0.05, 0.3, y),
      // bender's screamer, muff and rat circuits.
      stompCircuit: [0, 2, 1][Math.min(Math.floor(x * 3), 2)]!,
      stompTone: between(0.4, 0.8, x),
      stompDrive: 16,
      stompLevel: -4,
    }),
  },
]
