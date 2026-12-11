import { useEffect, useRef, useState } from 'react'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

const RATING_DB = 10
const SKEW_START_US = 2
export const SKEW_STEP_US = 0.2
export const SKEW_LIMIT_US = 6
const TICK_MS = 150
const DRIFT_PULL = 0.02
const DRIFT_KICK_US = 0.035
const JOINT_GAP_MS = [15000, 40000] as const
const JOINT_JUMP_US = 2

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

const between = ([lo, hi]: readonly [number, number]) =>
  lo + Math.random() * (hi - lo)

const boxControls = (powered: boolean, skewUs: number): Partial<Controls> => ({
  decoderDb: powered ? RATING_DB : 0,
  decoderSkewUs: clamp(skewUs, -SKEW_LIMIT_US, SKEW_LIMIT_US),
})

export function useCableBox(engine: Engine, active: boolean) {
  const [powered, setPowered] = useState(false)
  const [trimUs, setTrimUs] = useState(SKEW_START_US)
  const drift = useRef(0)

  useEffect(() => {
    if (active)
      engine.applyControls(boxControls(powered, trimUs + drift.current))
  }, [engine, active, powered, trimUs])

  useEffect(() => {
    let jointAt = performance.now() + between(JOINT_GAP_MS)
    const t =
      active && powered
        ? setInterval(() => {
            const now = performance.now()
            const jump =
              now >= jointAt
                ? (Math.random() < 0.5 ? -1 : 1) * JOINT_JUMP_US
                : 0
            if (jump !== 0) jointAt = now + between(JOINT_GAP_MS)
            drift.current +=
              -DRIFT_PULL * drift.current +
              DRIFT_KICK_US * (Math.random() * 2 - 1) +
              jump
            engine.applyControls({
              decoderSkewUs: clamp(
                trimUs + drift.current,
                -SKEW_LIMIT_US,
                SKEW_LIMIT_US,
              ),
            })
          }, TICK_MS)
        : undefined
    return () => clearInterval(t)
  }, [engine, active, powered, trimUs])

  const toggle = () => setPowered(p => !p)
  const trim = (step: number) =>
    setTrimUs(s =>
      clamp(s + step * SKEW_STEP_US, -SKEW_LIMIT_US, SKEW_LIMIT_US),
    )
  const setTrim = (us: number) =>
    setTrimUs(clamp(us, -SKEW_LIMIT_US, SKEW_LIMIT_US))

  return {
    powered,
    trimUs,
    controls: boxControls(powered, trimUs),
    setPowered,
    toggle,
    trim,
    setTrim,
  }
}
