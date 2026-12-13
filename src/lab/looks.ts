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
    cfbGain: 1.06,
    cfbDelayUs: 0.419,
    cfbReturn: 1,
    cfbCarrierKHz: 6,
    cfbRing: 1,
    cfbRingSrc: 1,
    cfbFilterMHz: 3.58,
    cfbFilterQ: 2,
    cfbFilterBoost: 2.5,
  },
  mod: [
    LOOP_DELAY_WALKS,
    wobble(3, 'cfbCarrierKHz', 'lorenz', 0.15, 0.05, [-120, 120]),
    wobble(4, 'ycDelayNs', 'lorenz', 0.2, 0.08, [-1500, 1500]),
  ],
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

export const HOME_TAPE: Look = {
  patch: {
    colorUnderMix: 1,
    headSwitchNoise: 0.5,
    tbJitterNs: 150,
    chromaNoiseIre: 3,
    noiseIre: 2,
    dropoutRate: 1,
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
    ...SCRAMBLED_LOOP,
    hDetuneHz: 1,
    scramble: 0.43,
    scrambleMode: 2,
  },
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

export const UHF_GHOSTS: Look = {
  patch: {
    ghostDelayUs: 3.2,
    ghostGain: 0.22,
    rfAdjacent: 0.15,
    chromaGain: 1.1,
  },
}

export const PUBLIC_ACCESS_LOOP: Look = {
  patch: {
    fbMix: 0.62,
    fbZoom: 1.01,
    fbRotateDeg: 0.35,
    fbGain: 1,
    noiseIre: 2,
  },
}

export const SCRAMBLED: Look = {
  patch: {
    scramble: 0.6,
    scrambleMode: 3,
    hDetuneHz: 4,
    agc: 1,
    hHold: 0.08,
    syncSlicer: 2,
    hvSagUs: 14,
    hvRing: 0.2,
    killThresh: 2,
    accLagLines: 30,
    afpcLagLines: 40,
    matrixClip: 1,
    scDetuneKHz: 0.06,
    burstLock: 0.3,
    noiseIre: 2,
  },
  mod: [wobble(4, 'scDetuneKHz', 'lorenz', 0.2, 0.00005, [-200, 200])],
}

export const SCRAMBLED_INVERTED: Look = {
  ...SCRAMBLED,
  patch: { ...SCRAMBLED.patch, scrambleMode: 2 },
}

export const SCRAMBLED_KEYED: Look = {
  ...SCRAMBLED,
  patch: { ...SCRAMBLED.patch, scrambleMode: 6 },
}

export const SCRAMBLED_ROLLING: Look = {
  ...SCRAMBLED,
  patch: { ...SCRAMBLED.patch, scramble: 1, scrambleMode: 7 },
}
