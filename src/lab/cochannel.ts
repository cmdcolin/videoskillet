import { DEFAULT_CONTROLS } from '../core/controls'
import { catches } from './aerial'
import { BROADCAST } from './looks'

import type { Controls } from '../core/controls'
import type { Ears } from './aerial'
import type { Throw } from './throws'

// The pose of the ears that faces each transmitter. The resting ears sit
// between the two, so both come in.
export const STATION_TOWER: Ears = { left: -0.9, right: 0.75 }
export const PIRATE_TOWER: Ears = { left: 0.15, right: -0.2 }

const MOST = 30

// The second transmitter starts 32 km out. At 25 km its carrier would reach
// the house as strong as the station's.
export const PIRATE_START: Controls = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  rfCochannel: (25 / 32) ** 2,
  rfCochannelKHz: 0.42,
  bLineHz: 0.05,
  bRollLps: 0.05,
  bDetuneHz: 15,
  rfCochannelDriftKHz: 1.5,
  // The set's colour knob turned well up, so the film's colour shows
  // through the bars and turns over between them.
  chromaGain: 2.2,
}

// The second carrier's gain through the ears over the station's.
export const passed = (ears: Ears) =>
  catches(ears, PIRATE_TOWER) / catches(ears, STATION_TOWER)

// The drawing holds the second carrier as it reaches the house. The detector
// gets it against ours after the ears, and ours weakens into snow as the ears
// turn off its tower.
export function aimed(ears: Ears, controls: Controls): Controls {
  const ours = catches(ears, STATION_TOWER)
  return {
    ...controls,
    rfCochannel: Math.min(controls.rfCochannel * passed(ears), MOST),
    rfSnow: 0.03 + 0.1 * (1 - ours),
  }
}

// The pirate's operator throws the power amplifier in: its carrier climbs
// 20 dB, which is ten times the amplitude, for as long as the button is held.
// The ears still decide how much of that reaches the detector.
export const FULL_POWER = 10

export const keyedUp = (ears: Ears, board: Controls): Throw => ({
  name: 'Full power',
  key: 'a',
  peak: {
    rfCochannel: Math.min(aimed(ears, board).rfCochannel * FULL_POWER, MOST),
  },
  frames: 40,
})
