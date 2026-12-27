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
