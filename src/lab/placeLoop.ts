import { createGestureLoop, useDriven } from './gestureLoop'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Axles } from './cycle'
import type { GestureLoop, HandAt } from './gestureLoop'

// What a hand drags over the picture moves on the stage and has its buttons on
// the panel, so the two share one recorder per engine.
const loops = new WeakMap<Engine, GestureLoop>()

export const placeLoopFor = (engine: Engine) => {
  const found = loops.get(engine)
  if (found !== undefined) return found
  const made = createGestureLoop()
  loops.set(engine, made)
  return made
}

// The stage's end of it. Each place is a share of the picture, up from its foot.
export function usePlaceLoop(engine: Engine, onMove: (to: HandAt) => void) {
  const loop = placeLoopFor(engine)
  useDriven(loop, onMove)
  return loop
}

export const magnetPlace = ({ magX, magY }: Controls): HandAt => ({
  x: magX,
  y: 1 - magY,
})

export const MAGNET_AXLES: Axles = [
  { key: 'magX', at: x => x },
  { key: 'magY', at: y => 1 - y },
]

export const magnetTo = ({ x, y }: HandAt): Partial<Controls> => ({
  magX: Math.min(1, Math.max(0, x)),
  magY: Math.min(1, Math.max(0, 1 - y)),
})

// Deck B at rest is in the middle.
export const ACTIVE_US = 52.66
export const ACTIVE_LINES = 480

export const deckPlace = ({ bHPosUs, bVPosLines }: Controls): HandAt => ({
  x: 0.5 + bHPosUs / ACTIVE_US,
  y: 0.5 - bVPosLines / ACTIVE_LINES,
})

export const DECK_AXLES: Axles = [
  { key: 'bHPosUs', at: x => (x - 0.5) * ACTIVE_US },
  { key: 'bVPosLines', at: y => (0.5 - y) * ACTIVE_LINES },
]

export const deckTo = ({ x, y }: HandAt): Partial<Controls> => ({
  bHPosUs: (x - 0.5) * ACTIVE_US,
  bVPosLines: Math.round((0.5 - y) * ACTIVE_LINES),
})
