// bender's pedals in the cable between a camera and the set it points at, where
// the picture goes through them again on every lap. They are turned as low as on
// the tape loop, for the same reason.

import { LOOP_PEDALS } from './loopPedals'
import { between, sweep } from './picturePedals'

import type { PicturePedal } from './picturePedals'

const PULL = ['a nudge', 'a shove'] as const

// Old reel wears a tape, and there is none here.
const SHARED = ['boing', 'tape', 'wraith', 'comb', 'screech', 'gnash']

export const FEEDBACK_PEDALS: readonly PicturePedal[] = [
  ...LOOP_PEDALS.filter(pedal => SHARED.includes(pedal.id)).map(pedal => ({
    ...pedal,
    up: PULL,
  })),
  {
    id: 'tv',
    name: 'TV',
    kind: 'a second television',
    across: ['one picture', 'two pictures'],
    up: PULL,
    start: [0.2, 0.3],
    patch: (x, y) => ({
      tvMix: between(0.05, 0.25, y),
      // Its line rate, from half the set's to twice.
      tvLine: between(201, 802, x),
      tvTear: 0.3,
    }),
  },
  {
    id: 'chorale',
    name: 'Chorale',
    kind: 'chorus',
    across: ['slow', 'fast'],
    up: PULL,
    start: [0.3, 0.4],
    patch: (x, y) => ({
      ensMode: 1,
      ensMix: between(0.1, 0.6, y),
      ensDepth: between(0.2, 0.8, y),
      ensRate: sweep(0.15, 3, x),
    }),
  },
]
