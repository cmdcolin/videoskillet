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

// A clean signal makes a new fault look computed, so these three put a loop or
// a magnet on a machine that is already failing. In a camera loop every lap goes
// through all of it again.

// A rental tape: colour-under chroma, grain, dropouts and slow wow.
export const WORN_TAPE = {
  colorUnderMix: 1,
  noiseIre: 3,
  chromaNoiseIre: 7,
  underJitterDeg: 5,
  lumaMHz: 2.6,
  demodMHz: 0.45,
  tbWowNs: 500,
  headSwitchNoise: 0.8,
  headSwitchShiftUs: 1.5,
  dropoutRate: 8,
  dropoutLenUs: 9,
  killThresh: 0,
}

// The set's supply sags under bright picture and its beam limiter hunts, so
// whatever is bright drags the raster sideways. `hvSagUs` sets how far.
export const WEAK_SUPPLY = {
  hvRing: 0.6,
  abl: 0.6,
  agc: 0.6,
  syncSlicer: 2,
  hHold: 0.25,
  killThresh: 0,
}

// A tube camera that is slow to let go of light, on a screen that spreads it.
export const TUBE_CAMERA = {
  fbLag: 0.5,
  fbComet: 0.5,
  crtBloom: 0.5,
  crtHalation: 0.4,
  scanBloom: 0.4,
}

// The two together, for a fault that runs once through the set.
export const FAILING_SET = { ...WORN_TAPE, ...WEAK_SUPPLY, hvSagUs: 5 }

// A tape in better shape and a supply that barely sags, for the boxes ahead
// of the deck. Their outlines are fine, and lines pushed sideways hide them.
export const BOXED_SET = {
  ...FAILING_SET,
  lumaMHz: 3.2,
  demodMHz: 0.6,
  tbWowNs: 300,
  hvSagUs: 2,
  chromaGain: 1.9,
  crtSat: 1.35,
}

// An old set at the end of a bad cable. Its AC-coupled separator hunts for sync
// when the picture gets in the way. Its colour circuits hold their reference
// for dozens of lines, so past a tear they measure the colour against the wrong
// stretch and the hues smear.
export const OLD_SET = {
  syncSlicer: 2,
  hHold: 0.08,
  hvSagUs: 5,
  abl: 0.6,
  agc: 0.3,
  killThresh: 0,
  accLagLines: 30,
  afpcLagLines: 40,
  chromaGain: 2.2,
  crtSat: 1.4,
}

// Damage a colour loop can take. A tape's timing faults turn the hue of each
// line, and a colour loop adds that up lap after lap into rainbow rows. The sag
// bends the picture after its colour is decoded, so the hue stays put.
export const STEADY_TAPE = {
  noiseIre: 2,
  dropoutRate: 7,
  dropoutLenUs: 9,
  hvRing: 0.6,
  abl: 0.6,
  killThresh: 0,
}

export const FIELD_HZ = 59.94

// The synth's second ramp against its first, set to a whole multiple of
// `FIELD_HZ`, in a comparator with noise on its inputs. The two cut uneven
// slabs, where one sine draws the same smooth wave down every frame. Off a whole
// multiple, or with much drift, the slabs land somewhere new on every frame and
// the picture strobes. The second ramp is a little fast, so they creep.
export const ROUGH_RAMPS = {
  synthShape: 0,
  synthMix: 3,
  synthBHz: 120.25,
  synthDriftPct: 0.5,
  synthJitterUs: 40,
  synthDirt: 1,
}

// A kick opens the camera's fader, so the bare picture lurches out of its loop
// and the trails grow back over it before the next one. Left closed, a loop
// churns between kicks and hides them.
export const LOOP_LETS_GO = wobble(4, 'fbMix', 'hit', 1, -0.55, [0, 1])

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

// A held throw that points a tube camera at the set. Its orthicon rings each
// highlight with dark, so stripes grow out of whatever fault is on the screen
// and wind into a spiral.
export const FILMED: Partial<Controls> = {
  fbMix: 0.74,
  fbGain: 1.5,
  fbZoom: 0.98,
  fbRotateDeg: 7,
  fbFocus: 0.3,
  fbBlack: 0.05,
  fbKnee: 0.6,
  fbVign: 0.4,
  fbHalo: 1.8,
  fbHaloPx: 20,
}
