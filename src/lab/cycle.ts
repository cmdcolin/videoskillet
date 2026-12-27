import type { HandAt } from './gestureLoop'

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

// Where a cycle started at `from` is after `t`, going clockwise on a surface
// whose y runs up.
export const cycleAt = (
  from: HandAt,
  t: number,
  circle = ROUND_THE_MIDDLE,
): HandAt => {
  const x = from.x - circle.x
  const y = from.y - circle.y
  const start = Math.hypot(x, y)
  const reached = Math.min(circle.far, Math.max(circle.near, start))
  const k = Math.min(1, t / REACH_MS)
  const out = start + (reached - start) * k * k * (3 - 2 * k)
  const angle = Math.atan2(y, x) - (2 * Math.PI * t) / CYCLE_MS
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
export function createCycle(from: HandAt, circle?: Circle) {
  let gone = 0
  let last = 0
  let heldUntil = 0
  const at = (t: number) => {
    gone += Math.max(0, t - Math.max(last, heldUntil))
    last = t
    return cycleAt(from, gone, circle)
  }
  return {
    at,
    kick: (t: number) => {
      at(t)
      gone += KICK_TURN * CYCLE_MS
      heldUntil = t + KICK_HOLD_MS
      return at(t)
    },
  }
}
