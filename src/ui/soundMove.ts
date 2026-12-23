import { CONTROL_KEYS } from '../core/controls'

import type { Controls } from '../core/controls'

// Added on top of the board on screen. The offer shows only while every
// control that patches the sound in is at 0, so it overwrites no setting.
// `audioLoad` and `audioBendUs` stay out because a low note draws a clean sine
// down the raster through either one.
export const MOVE_WITH_SOUND = {
  audioRoll: 5,
  audioTear: 400,
  audioSagUs: 24,
}

// Added with it on the clean preset only, where the picture would otherwise
// shift and bend with no damage on it. The tape's chroma noise and timing
// faults stay out because the hold faults turn them into rainbow rows.
export const TAPE_WEAR = {
  noiseIre: 3,
  lumaMHz: 2.6,
  headSwitchNoise: 0.8,
  headSwitchShiftUs: 1.5,
  dropoutRate: 8,
  dropoutLenUs: 9,
  ghostGain: 0.2,
  ghostDelayUs: 2.5,
  hvSagUs: 4,
}

export interface SoundMove {
  added: Partial<Controls>
  // The board it was added to.
  before: Controls
}

// The controls to put back once the sound is off: each one that still has the
// value the sound's button gave it. A preset or an undo since then has taken
// the sound's own patches off, and what the tape wear matches after that
// belongs to the new board, so there is nothing to put back.
export const takenBack = (
  { added, before }: SoundMove,
  board: Controls,
): Partial<Controls> => {
  const left = CONTROL_KEYS.filter(
    key => added[key] !== undefined && board[key] === added[key],
  )
  return left.some(key => key in MOVE_WITH_SOUND)
    ? Object.fromEntries(left.map(key => [key, before[key]]))
    : {}
}
