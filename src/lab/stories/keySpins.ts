import { DEFAULT_CONTROLS } from '../../core/controls'

import type { ControlKey, Controls, ModSlot } from '../../core/controls'
import type { ModSource } from '../../core/signal/modstate'
import type { Moving } from '../story'

export interface WheelHome {
  // The backing's hue, and how wide a slice cuts it cleanly.
  hue: number
  width: number
  // The hue of the outline round the key.
  edge: number
}

export const wrapped = (deg: number) => ((deg % 360) + 360) % 360

const trim = (deg: number) => wrapped(deg + 180) - 180

export const homeOf = ({ hue, width, edge }: WheelHome) => ({
  bHueDeg: DEFAULT_CONTROLS.bHueDeg,
  bKeyHueDeg: hue,
  bKeyAcceptDeg: width,
  bKeyEdgeHueDeg: edge,
})

const swing = (turns: number) => Math.sin(2 * Math.PI * turns)

interface Spin {
  slug: string
  name: string
  // Seconds a turn takes at speed 1. Left off for the wheel that moves on the
  // kick and rests between kicks.
  lap?: number
  at: (turns: number, home: WheelHome) => Partial<Controls>
}

// B's hue trim carries the backing round the wheel and the key goes with it, so
// the cut holds while B and its outline run through every colour.
const colours: Spin['at'] = (turns, { hue, edge }) => ({
  bHueDeg: trim(turns * 360),
  bKeyHueDeg: wrapped(hue + turns * 360),
  bKeyEdgeHueDeg: wrapped(edge + turns * 360),
})

// How far one kick turns the colours. This share of a turn lands every kick far
// from the few before it.
export const KICK_TURN = 0.382

// How far rock swings either side of the backing, and how wide the slice opens.
const ROCK = 55
const WIDEST = 160

// Each spin gives the wheel's controls after so many turns. The controls it
// leaves out stay where the hand put them.
export const SPINS: readonly Spin[] = [
  { slug: 'still', name: 'still', lap: 1, at: () => ({}) },
  { slug: 'colours', name: 'cycle colours', lap: 4, at: colours },
  { slug: 'kick', name: 'on the kick', at: colours },
  // The key alone goes round, slowly past the backing and quickly past the
  // hues that cut little.
  {
    slug: 'round',
    name: 'full turn',
    lap: 5,
    at: (turns, { hue }) => ({
      bKeyHueDeg: wrapped(hue + turns * 360 - 50 * swing(turns)),
    }),
  },
  {
    slug: 'rock',
    name: 'rock',
    lap: 2.4,
    at: (turns, { hue }) => ({
      bKeyHueDeg: wrapped(hue + ROCK * swing(turns)),
    }),
  },
  {
    slug: 'fan',
    name: 'open and close',
    lap: 2.6,
    at: (turns, { width }) => ({
      bKeyAcceptDeg:
        width + (WIDEST - width) * (0.5 - 0.5 * swing(turns + 0.25)),
    }),
  },
]

// Each spin as the app's own routings, which the engine runs. The app hears no
// kick in a board that has just opened, so the kick's colours go round there at
// a steady rate.
const slot = (
  id: number,
  target: ControlKey,
  source: ModSource,
  rateHz: number,
  depth: number,
  [min, max]: readonly [number, number],
): ModSlot => ({ id, target, source, rateHz, depth, min, max })

const ROUND = [0, 360] as const

const roundTogether = (rateHz: number) => [
  slot(901, 'bHueDeg', 'turn', rateHz, 1, [-180, 180]),
  slot(902, 'bKeyHueDeg', 'turn', rateHz, 1, ROUND),
  slot(903, 'bKeyEdgeHueDeg', 'turn', rateHz, 1, ROUND),
]

export const movingIn = (
  slug: string,
  speed: number,
  home: WheelHome,
): Moving | null => {
  const from = homeOf(home)
  const { lap = 4 } = SPINS.find(s => s.slug === slug) ?? {}
  const rateHz = speed / lap
  switch (slug) {
    case 'colours':
    case 'kick':
      return { from, slots: roundTogether(rateHz) }
    case 'round':
      return {
        from,
        slots: [slot(902, 'bKeyHueDeg', 'turn', rateHz, 1, ROUND)],
      }
    case 'rock':
      return {
        from,
        slots: [slot(902, 'bKeyHueDeg', 'sine', rateHz, ROCK / 360, ROUND)],
      }
    case 'fan': {
      const half = (WIDEST - home.width) / 2
      return {
        from: { ...from, bKeyAcceptDeg: home.width + half },
        slots: [
          slot(904, 'bKeyAcceptDeg', 'sine', rateHz, half / 180, [0, 180]),
        ],
      }
    }
    default:
      return null
  }
}

export const STILL = 0
export const ON_KICK = SPINS.findIndex(s => s.slug === 'kick')
