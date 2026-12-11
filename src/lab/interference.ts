import { useEffect, useState } from 'react'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

const CAR_MS = 7000
const CAR_GAP_MS = [25000, 60000] as const
const IDLE_HZ = 150
const REV_HZ = 800
const QUIET_IRE = 90
const LOUD_IRE = 400
const DIMMER_STEPS = 10
const DIMMER_HITS = 20

const between = ([lo, hi]: readonly [number, number]) =>
  lo + Math.random() * (hi - lo)

export function useTraffic(engine: Engine, listening: boolean) {
  useEffect(() => {
    let frame = 0
    let wait = 0
    const drive = () => {
      const start = performance.now()
      frame = requestAnimationFrame(function step(now) {
        const u = (now - start) / CAR_MS
        if (u < 1) {
          const near = Math.sin(Math.PI * u) ** 2
          engine.applyControls({
            impulseHz: near < 0.05 ? 0 : IDLE_HZ + (REV_HZ - IDLE_HZ) * u,
            impulseIre: QUIET_IRE + (LOUD_IRE - QUIET_IRE) * near,
          })
          frame = requestAnimationFrame(step)
        } else {
          engine.applyControls({ impulseHz: 0, impulseIre: QUIET_IRE })
          later()
        }
      })
    }
    const later = () => {
      wait = window.setTimeout(drive, between(CAR_GAP_MS))
    }
    if (listening) later()
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(wait)
      if (listening) {
        engine.applyControls({ impulseHz: 0, impulseIre: QUIET_IRE })
      }
    }
  }, [engine, listening])
}

const dimmerControls = (level: number): Partial<Controls> => ({
  impulseRate: DIMMER_HITS * Math.sin((Math.PI * level) / DIMMER_STEPS) ** 2,
  impulseMains: 1,
})

export const DIMMER_LEVELS = DIMMER_STEPS

export function useLamp(engine: Engine, listening: boolean) {
  const [level, setLevel] = useState(DIMMER_STEPS)
  const [lit, setLit] = useState(true)
  const hash = listening && lit
  const controls = hash ? dimmerControls(level) : { impulseRate: 0 }

  useEffect(() => {
    engine.applyControls(hash ? dimmerControls(level) : { impulseRate: 0 })
  }, [engine, hash, level])

  return {
    level,
    lit,
    controls,
    setLevel: (next: number) =>
      setLevel(Math.min(DIMMER_STEPS, Math.max(0, Math.round(next)))),
    toggle: () => setLit(l => !l),
  }
}
