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

export const IRIS_HUNT: Look = {
  patch: {
    fbMix: 0.7,
    fbGain: 1.5,
    fbZoom: 0.975,
    fbIris: 0.9,
    fbFocus: 1.2,
    fbKnee: 0.5,
    fbBlack: 0.03,
    chromaGain: 1.15,
  },
}

export const COMET_TAILS: Look = {
  patch: {
    fbMix: 0.5,
    fbGain: 1.35,
    fbZoom: 1.005,
    fbFocus: 0.8,
    fbLag: 0.35,
    fbComet: 0.7,
    fbKnee: 0.5,
    fbBlack: 0.05,
    crtCutoff: 0.12,
    crtGamma: 1.6,
    crtSat: 1.2,
    crtBloom: 2,
    crtHalation: 3,
  },
}

export const NIGHT_TUBE: Look = {
  patch: {
    fbMix: 0.5,
    fbGain: 1.3,
    fbZoom: 1,
    fbFocus: 0.6,
    fbLag: 0.25,
    fbComet: 0.85,
    fbKnee: 0.4,
    fbBlack: 0.06,
    crtCutoff: 0.15,
    crtGamma: 1.6,
    crtSat: 1.3,
    crtBloom: 0.9,
    crtHalation: 0.6,
    crtGlow: 0.04,
  },
}

export const CAMERA_DRIFT: Look = {
  patch: {
    fbMix: 0.72,
    fbGain: 1.12,
    fbZoom: 1.012,
    fbRotateDeg: 0.6,
    fbFocus: 0.9,
    fbKnee: 0.5,
    fbBlack: 0.04,
    chromaGain: 1.3,
    crtSat: 1.2,
  },
}

export const SPECTRUM_EDGES: Look = {
  patch: {
    fbMix: 0.65,
    fbGain: 1.1,
    fbZoom: 1.004,
    fbFocus: 1,
    fbKnee: 0.5,
    fbBlack: 0.04,
    fbRegShiftPx: 0.4,
    fbRegSizePct: 0.3,
    chromaGain: 1.4,
    crtSat: 1.3,
  },
}
