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

export const COLOUR_WALKS: Look = {
  patch: {
    chromaGain: 1.4,
    colorUnderMix: 1,
    ycDelayNs: 490,
    fbMix: 0.75,
    fbZoom: 1.004,
    fbGain: 1.05,
    fbFocus: 0,
  },
  mod: [wobble(2, 'ycDelayNs', 'lorenz', 0.2, 0.1, [-3360, 3360])],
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

export const TIRED_TAPE: Look = {
  patch: {
    dubGens: 3,
    colorUnderMix: 1,
    headSwitchNoise: 0.6,
    tbJitterNs: 220,
    chromaNoiseIre: 4,
    noiseIre: 3,
    dropoutRate: 2,
  },
}

export const FRINGE: Look = {
  patch: {
    rfSnow: 0.35,
    ghostDelayUs: 2.2,
    ghostGain: 0.45,
    rfMistuneMHz: 0.6,
    impulseRate: 1.5,
  },
}

export const NEGATIVE_ZEBRA: Look = {
  patch: {
    chromaGain: 1.4,
    matrixClip: 0.5,
    killThresh: 1,
    accLagLines: 15,
    afpcLagLines: 20,
    hHold: 0.3,
    hvSagUs: 7,
    hvRing: 0.35,
    hDetuneHz: 1,
    scramble: 0.43,
    scrambleMode: 2,
    noiseIre: 2.5,
    agc: 0.3,
    cfbMix: 0.9,
    cfbGain: 1.05,
    cfbDelayUs: 0.14,
    cfbLines: 4,
    cfbKey: -0.7,
    cfbGenlock: 1,
  },
}
