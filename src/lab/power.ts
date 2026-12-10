import { DEFAULT_CONTROLS } from '../core/controls'

import type { ControlKey, Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

export const AFTERGLOW = {
  phosphor: 0.9,
  phosphorBleed: 0.25,
  crtBloom: 0.8,
  crtHalation: 0.6,
}
export const DARK = { vSize: 0.01, crtCutoff: 0.97 }

const ease = (t: number) => 1 - (1 - t) ** 3

export function glide(
  engine: Engine,
  from: Partial<Controls>,
  to: Partial<Controls>,
  ms: number,
  delayMs = 0,
) {
  const keys = Object.keys(to).filter(
    (k): k is ControlKey => k in from && k in DEFAULT_CONTROLS,
  )
  const start = performance.now() + delayMs
  engine.applyControls(from)
  let frame = requestAnimationFrame(function step(now) {
    const t = ease(Math.max(0, Math.min(1, (now - start) / ms)))
    engine.applyControls(
      Object.fromEntries(
        keys.map(k => {
          const a = from[k] ?? 0
          return [k, a + ((to[k] ?? a) - a) * t]
        }),
      ),
    )
    if (t < 1) frame = requestAnimationFrame(step)
  })
  return () => cancelAnimationFrame(frame)
}

export function switchOff(engine: Engine) {
  engine.applyControls(AFTERGLOW)
  return [
    glide(
      engine,
      { vSize: engine.getControls().vSize },
      { vSize: DARK.vSize },
      90,
    ),
    glide(engine, { crtCutoff: 0 }, { crtCutoff: DARK.crtCutoff }, 900, 140),
  ]
}

export const switchOn = (
  engine: Engine,
  to: Pick<Controls, 'vSize' | 'crtCutoff'>,
) => [
  glide(
    engine,
    { crtCutoff: DARK.crtCutoff },
    { crtCutoff: to.crtCutoff },
    1500,
  ),
  glide(engine, { vSize: DARK.vSize }, { vSize: to.vSize }, 500, 350),
]
