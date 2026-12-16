import { useEffect } from 'react'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

export interface Ears {
  left: number
  right: number
}

export const EARS_AT_REST: Ears = { left: -0.45, right: 0.3 }
export const EAR_LIMIT = 1.45

const PLANE_MS = 9000
const PLANE_GAP_MS = [20000, 50000] as const
const PLANE_BEAT_HZ = 7

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

export function pickup(ears: Ears, tower: Ears) {
  const dl = ears.left - tower.left
  const dr = ears.right - tower.right
  const off = Math.hypot(dl, dr) / 1.6
  const bearing = Math.atan2(dr, dl)
  return {
    snow: clamp(off - 0.08, 0, 0.85),
    ghostGain: clamp(off * 0.7, 0, 0.45) * Math.sign(Math.cos(bearing)),
    ghostDelayUs: 1 + 4 * Math.abs(Math.sin(bearing)),
    buzzLevel: clamp(off * 1.2 - 0.35, 0, 0.6),
  }
}

// How much of a tower's carrier the ears pass, as an amplitude from 1 on the
// pose that faces the tower down to almost nothing a full swing of the rods
// away. Steep enough that a pose between two towers can favour either one by
// tens of decibels, which is how a set rejects a transmitter on its channel.
export function catches(ears: Ears, tower: Ears) {
  const off = Math.hypot(ears.left - tower.left, ears.right - tower.right) / 1.6
  return Math.max(1 - 0.9 * off, 0.004) ** 3
}

const overhead = (u: number, phase: number, ghostGain: number) => ({
  ghostGain: clamp(
    ghostGain + 0.35 * Math.sin(Math.PI * u) ** 2 * Math.cos(phase),
    -0.7,
    0.7,
  ),
  ghostDelayUs: 0.6 + 3 * Math.abs(u - 0.5),
})

export function usePlanes(
  engine: Engine,
  steady: { readonly current: Partial<Controls> },
  flying: boolean,
) {
  useEffect(() => {
    let frame = 0
    let wait = 0
    const fly = () => {
      const start = performance.now()
      let phase = 0
      let last = start
      frame = requestAnimationFrame(function step(now) {
        const u = (now - start) / PLANE_MS
        phase +=
          2 * Math.PI * PLANE_BEAT_HZ * 2 * (u - 0.5) * ((now - last) / 1000)
        last = now
        const calm = steady.current
        if (u < 1) {
          engine.applyControls(overhead(u, phase, calm.ghostGain ?? 0))
          frame = requestAnimationFrame(step)
        } else {
          engine.applyControls({
            ghostGain: calm.ghostGain ?? 0,
            ghostDelayUs: calm.ghostDelayUs ?? 0,
          })
          later()
        }
      })
    }
    const later = () => {
      wait = window.setTimeout(
        fly,
        PLANE_GAP_MS[0] + Math.random() * (PLANE_GAP_MS[1] - PLANE_GAP_MS[0]),
      )
    }
    if (flying) later()
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(wait)
    }
  }, [engine, steady, flying])
}
