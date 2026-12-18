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

export const WARM_TORN_SHADOWS: Look = {
  patch: {
    chromaGain: 1.6,
    ycDelayNs: 420,
    fbMix: 0.6,
    fbRotateDeg: 0.25,
    fbGain: 1.04,
    fbFocus: 0,
    cfbMix: 0.92,
    cfbGain: 1.14,
    cfbDelayUs: 0.8,
    cfbLines: 2,
    cfbKey: -1,
    cfbKeyLevel: 32,
    cfbKeySoft: 14,
    cfbRing: 1,
    cfbRingSrc: 1,
    cfbCarrierKHz: 6,
    cfbGenlock: 1,
  },
  mod: [
    wobble(3, 'cfbCarrierKHz', 'lorenz', 0.2, 0.04, [-200, 200]),
    wobble(2, 'ycDelayNs', 'lorenz', 0.2, 0.1, [-3360, 3360]),
  ],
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

export const SCRAMBLED_LOOP: Look = {
  patch: {
    chromaGain: 2.8,
    crtSat: 1.5,
    matrixClip: 1,
    killThresh: 0,
    accLagLines: 30,
    afpcLagLines: 40,
    hHold: 0.3,
    hDetuneHz: 4,
    hvSagUs: 7,
    hvRing: 0.3,
    noiseIre: 2,
    agc: 0.3,
    scramble: 0.6,
    scrambleMode: 3,
    cfbMix: 0.9,
    cfbGain: 1.1,
    cfbDelayUs: 0.14,
    cfbLines: 4,
    cfbKey: -0.7,
    cfbGenlock: 1,
  },
  mod: [LOOP_DELAY_WALKS],
}

export const COLOUR_IN_THE_DARK: Look = {
  patch: {
    ...COLOUR_LOOP,
    cfbGain: 1.2,
    cfbDelayUs: 0.419,
    cfbReturn: 1,
  },
  mod: [LOOP_DELAY_WALKS],
}

export const HELD_GHOSTS: Look = {
  patch: {
    ...COLOUR_LOOP,
    chromaGain: 2.8,
    crtSat: 1.7,
    cfbGain: 1.08,
    cfbDelayUs: 0.559,
    cfbHold: 29,
    cfbFraming: 1,
    cfbKey: -0.8,
    cfbKeyLevel: 55,
    cfbKeySoft: 10,
    cfbKeyExt: 1,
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

// The set's tint knob sits inside a camera loop, so a tint error turns the hue
// again on every lap and a trail runs through the rainbow. The pot's wiper is
// worn, so the error wanders and the colours keep moving through the tails.
export const COMET_TAILS: Look = {
  patch: {
    fbMix: 0.82,
    fbGain: 1.1,
    fbZoom: 1,
    fbFocus: 0.9,
    fbLag: 0.3,
    fbComet: 1,
    fbKnee: 0.5,
    fbBlack: 0.03,
    fbShiftX: 0.003,
    fbShiftY: 0.012,
    tintDeg: 20,
    chromaGain: 2.4,
    crtSat: 1.6,
  },
  mod: [wobble(14, 'tintDeg', 'lorenz', 0.6, 0.3, [-180, 180])],
}

export const CAMERA_DRIFT: Look = {
  patch: {
    fbMix: 0.83,
    fbGain: 1.08,
    fbZoom: 1.018,
    fbRotateDeg: 0.8,
    fbFocus: 0.95,
    fbKnee: 0.5,
    fbBlack: 0.04,
    tintDeg: 25,
    chromaGain: 1.7,
    crtSat: 1.35,
  },
}

// Only the colour goes round, so the highlights cannot pile up to white. The
// pull is small because 0.28 us is a whole turn of hue, and the line offset is
// even because the subcarrier flips on every line.
export const HIGHLIGHT_WARP: Look = {
  patch: {
    cfbMix: 0.94,
    cfbGain: 1.8,
    cfbDelayUs: 0.419,
    cfbLines: 2,
    cfbReturn: 1,
    cfbServoUs: 0.08,
    cfbKey: 1,
    cfbKeyExt: 1,
    cfbKeyLevel: 22,
    cfbKeySoft: 14,
    chromaGain: 2.4,
    crtSat: 1.6,
    noiseIre: 1,
    cfbGenlock: 1,
  },
  mod: [LOOP_DELAY_WALKS],
}
