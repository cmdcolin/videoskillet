// Two boxes on a deck's output that mistake the picture for a fault. The shaders
// are relock.wgsl and misfire.wgsl.
//
// A dropout compensator watches the playback level and, where it fails, plays a
// delay line holding the line above. With its detector set wrong it fires on
// ordinary picture. The patch goes back into the delay line, so one good line is
// repeated for as long as the detector stays tripped.
//
// A timebase corrector writes each line into memory from the moment it sees
// sync. One that takes an edge in the picture for sync writes the line in from
// there, and reads it out in the wrong place.

import { usToSamples } from './constants'

// Where on the line a corrector puts the edge it has locked to, in samples from
// the start of the picture.
export const RELOCK_HOME = 120

export interface MisfireKnobs {
  mode: number
  levelIre: number
  noiseIre: number
  dashUs: number
  wanderUs: number
  pull: number
  edgeIre: number
  edgeNoiseIre: number
}

export const misfireValues = (k: MisfireKnobs) => ({
  // Which side of the level trips the detector: 1 above it, -1 below.
  misfireSide: k.mode > 1.5 ? -1 : 1,
  misfireLevel: k.levelIre,
  misfireNoise: k.noiseIre,
  misfireDash: Math.max(usToSamples(k.dashUs), 1),
  misfireWander: usToSamples(k.wanderUs),
  relockPull: k.pull,
  relockLevel: k.edgeIre,
  relockNoise: k.edgeNoiseIre,
})
