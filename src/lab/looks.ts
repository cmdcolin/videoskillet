import { DEFAULT_CONTROLS } from '../core/controls'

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

export function wear(engine: Engine, look: Look) {
  engine.applyControls({ ...DEFAULT_CONTROLS, ...look.patch })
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

const SCRAMBLED_LOOP = {
  chromaGain: 1.4,
  matrixClip: 0.5,
  killThresh: 1,
  accLagLines: 15,
  afpcLagLines: 20,
  hHold: 0.3,
  hvSagUs: 7,
  hvRing: 0.35,
  noiseIre: 2.5,
  agc: 0.3,
  cfbMix: 0.9,
  cfbGain: 1.05,
  cfbDelayUs: 0.14,
  cfbLines: 4,
  cfbKey: -0.7,
  cfbGenlock: 1,
}

export const BLINKING_ZEBRA: Look = {
  patch: {
    ...SCRAMBLED_LOOP,
    hDetuneHz: 6,
    scramble: 0.5,
    scrambleMode: 6,
  },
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

export const HELD_GHOSTS: Look = {
  patch: {
    ...COLOUR_LOOP,
    cfbGain: 1,
    cfbDelayUs: 0.559,
    cfbHold: 29,
    cfbFraming: 1,
    cfbKey: -0.8,
    cfbKeyLevel: 50,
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

export const HUNTING_SERVOS: Look = {
  patch: {
    abl: 0.8,
    fbIris: 0.9,
    fbMix: 0.6,
    fbZoom: 1.04,
    agc: 0.6,
    hvSagUs: 4,
    hvRing: 0.45,
    crtBloom: 0.3,
    fbGain: 1.1,
  },
}

export const COMET_TAILS: Look = {
  patch: {
    fbMix: 0.7,
    fbGain: 1.3,
    fbZoom: 1.01,
    fbFocus: 0.8,
    fbLag: 0.4,
    fbComet: 1,
    fbKnee: 0.5,
    fbBlack: 0.08,
    crtCutoff: 0.05,
    crtGamma: 1.1,
    crtSat: 1.4,
    crtBloom: 1.2,
    crtHalation: 2,
  },
}

export const CAMERA_DRIFT: Look = {
  patch: {
    fbMix: 0.68,
    fbGain: 1.03,
    fbZoom: 1.015,
    fbRotateDeg: 0.8,
    fbFocus: 0.9,
    fbKnee: 0.5,
    fbBlack: 0.04,
  },
}

export const HIGHLIGHT_WARP: Look = {
  patch: {
    cfbMix: 0.8,
    cfbGain: 1.06,
    cfbDelayUs: 1,
    cfbLines: 1,
    cfbServoUs: 44,
    cfbKey: 1,
    cfbKeyLevel: 50,
    cfbKeySoft: 12,
    chromaGain: 1.3,
    cfbGenlock: 1,
  },
}
