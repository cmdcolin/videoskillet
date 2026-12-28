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

// How long a set takes to come up.
export const WARM_MS = 1600

const ease = (t: number) => 1 - (1 - t) ** 3

function animate(ms: number, delayMs: number, apply: (t: number) => void) {
  const start = performance.now() + delayMs
  let frame = requestAnimationFrame(function step(now) {
    const t = ease(Math.max(0, Math.min(1, (now - start) / ms)))
    apply(t)
    if (t < 1) frame = requestAnimationFrame(step)
  })
  return () => cancelAnimationFrame(frame)
}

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
  engine.applyControls(from)
  return animate(ms, delayMs, t => {
    engine.applyControls(
      Object.fromEntries(
        keys.map(k => {
          const a = from[k] ?? 0
          return [k, a + ((to[k] ?? a) - a) * t]
        }),
      ),
    )
  })
}

export function switchOff(engine: Engine) {
  engine.applyControls(AFTERGLOW)
  const { vSize, crtCutoff } = engine.getControls()
  return [
    glide(engine, { vSize }, { vSize: DARK.vSize }, 90),
    glide(engine, { crtCutoff }, { crtCutoff: DARK.crtCutoff }, 1200, 600),
    animate(900, 140, t => engine.setGun(1 - t)),
    () => engine.setGun(1),
  ]
}

export function switchOn(
  engine: Engine,
  { vSize, crtCutoff }: Pick<Controls, 'vSize' | 'crtCutoff'>,
) {
  return [
    glide(engine, { crtCutoff: DARK.crtCutoff }, { crtCutoff }, 1500),
    glide(engine, { vSize: DARK.vSize }, { vSize }, 500, 350),
    () => engine.applyControls({ vSize, crtCutoff }),
  ]
}
