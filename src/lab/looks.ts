import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { ModSource } from '../core/signal/modstate'

export interface Look {
  patch: Partial<Controls>
  mod?: readonly ModSlot[]
}

export const wobble = (
  id: number,
  target: ControlKey,
  source: ModSource,
  rateHz: number,
  depth: number,
  [min, max]: readonly [number, number],
): ModSlot => ({ id, target, source, rateHz, depth, min, max })

// The look an experiment last wore on its editor, so the next look takes off
// only what this one put on and leaves the rest of the session alone.
const worn = new WeakMap<Engine, Partial<Controls>>()

export function wear(engine: Engine, look: Look) {
  const before = worn.get(engine) ?? {}
  const off: Partial<Controls> = {}
  for (const key of CONTROL_KEYS)
    if (key in before && !(key in look.patch)) off[key] = DEFAULT_CONTROLS[key]
  worn.set(engine, look.patch)
  engine.applyControls({ ...off, ...look.patch })
  engine.setModSlots([...(look.mod ?? [])])
}

const COLOUR_LOOP = {
  cfbMix: 0.88,
  cfbLines: 2,
  chromaGain: 2.2,
  crtSat: 1.3,
  noiseIre: 1.2,
  cfbGenlock: 1,
}

const LOOP_DELAY_WALKS = wobble(2, 'cfbDelayUs', 'lorenz', 0.3, 0.0006, [0, 63])

export const COLOUR_IN_THE_DARK: Look = {
  patch: {
    ...COLOUR_LOOP,
    cfbGain: 1.2,
    cfbDelayUs: 0.419,
    cfbReturn: 1,
  },
  mod: [LOOP_DELAY_WALKS],
}

export const BROADCAST: Look = {
  patch: {
    rfSnow: 0.08,
    ghostDelayUs: 1.6,
    ghostGain: 0.18,
    chromaGain: 1.25,
    crtBloom: 0.4,
  },
}
