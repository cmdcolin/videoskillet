import { clamp01 } from '../core/math'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { HandAt } from './gestureLoop'
import type { Moving } from './story'

// How long a cycle takes to go round.
export const CYCLE_MS = 6000

// How long a cycle started nearer in or further out takes to reach its circle.
const REACH_MS = 1500

// The circle a cycle takes: its middle, and how far out it may run.
export interface Circle extends HandAt {
  near: number
  far: number
}

// Round the middle of the surface, as far out as it was started within these, so
// it always shows and never leaves the surface.
export const ROUND_THE_MIDDLE: Circle = { x: 0.5, y: 0.5, near: 0.3, far: 0.45 }

const distance = (from: HandAt, circle: Circle) =>
  Math.hypot(from.x - circle.x, from.y - circle.y)

// How far out a cycle started at `from` runs.
const reachOf = (from: HandAt, circle: Circle) =>
  Math.min(circle.far, Math.max(circle.near, distance(from, circle)))

// Where a cycle started at `from` is after `t`, going clockwise on a surface
// whose y runs up.
export const cycleAt = (
  from: HandAt,
  t: number,
  circle = ROUND_THE_MIDDLE,
): HandAt => {
  const start = distance(from, circle)
  const k = Math.min(1, t / REACH_MS)
  const out = start + (reachOf(from, circle) - start) * k * k * (3 - 2 * k)
  const angle =
    Math.atan2(from.y - circle.y, from.x - circle.x) -
    (2 * Math.PI * t) / CYCLE_MS
  return {
    x: circle.x + out * Math.cos(angle),
    y: circle.y + out * Math.sin(angle),
  }
}

// How far round one kick throws a cycle. This share of a turn lands every kick
// far from the few before it.
const KICK_TURN = 0.382

// How long a cycle stays where a kick threw it. Kicks closer together than this
// have it to themselves, and it goes on by itself through a break.
export const KICK_HOLD_MS = 2500

// One cycle under way. `at` is asked with the time since it started, once a
// frame, and `kick` throws it on.
export function createCycle(from: HandAt, circle = ROUND_THE_MIDDLE) {
  let gone = 0
  let last = 0
  let heldUntil = 0
  const at = (t: number) => {
    gone += Math.max(0, t - Math.max(last, heldUntil))
    last = t
    return cycleAt(from, gone, circle)
  }
  return {
    // The circle it runs on.
    ring: { x: circle.x, y: circle.y, out: reachOf(from, circle) },
    at,
    kick: (t: number) => {
      at(t)
      gone += KICK_TURN * CYCLE_MS
      heldUntil = t + KICK_HOLD_MS
      return at(t)
    },
  }
}

// One way a control moves: what it turns, and the value at each share of its
// travel, from 0 to 1.
export interface Axle {
  key: ControlKey
  at: (share: number) => number
}
export type Axles = readonly [across: Axle, up: Axle]

// A cycle under way: the circle it runs on, and what it turns.
interface Going {
  ring: HandAt & { out: number }
  axles: Axles
}

// Clear of the chroma key's spins.
const FIRST_ID = 950

const countsDown = ({ at }: Axle) => at(1) < at(0)

// Cycles as routings the app's engine can run. A triangle starts a quarter of a
// turn behind a sine, so with one on each axis the control goes round. The app
// holds no sign for a depth, so on a surface with one axis that counts down the
// two change places, and it goes round clockwise there too.
export function asRoutings(cycles: readonly Going[]): Moving {
  const from: Partial<Controls> = {}
  const slots: ModSlot[] = []
  const wave = (
    { key, at }: Axle,
    middle: number,
    out: number,
    source: 'triangle' | 'sine',
  ) => {
    const low = at(clamp01(middle - out))
    const high = at(clamp01(middle + out))
    from[key] = (low + high) / 2
    slots.push({
      id: FIRST_ID + slots.length,
      target: key,
      source,
      rateHz: 1000 / CYCLE_MS,
      depth: 0.5,
      min: Math.min(low, high),
      max: Math.max(low, high),
    })
  }
  for (const { ring, axles } of cycles) {
    const [across, up] = axles
    const mirrored = countsDown(across) !== countsDown(up)
    wave(across, ring.x, ring.out, mirrored ? 'sine' : 'triangle')
    wave(up, ring.y, ring.out, mirrored ? 'triangle' : 'sine')
  }
  return { from, slots }
}
