// Film too close to the lamp to hold its shape and not close enough to burn.
// The emulsion runs down the picture in strings.
//
// The light parts of the picture are the hot ones, so they run fastest, and a
// string falls at its own speed because the emulsion is not even. Each dye
// softens at its own heat, so the colours part down the length of a string.
// When the lamp lets go the film draws back up and sets.

import { Strikes } from './strikes'

// Every column runs by itself, so the strings can be a few pixels wide.
export const MELT_COLS = 754
export const MELT_ROWS = 240
export const MELT_HZ = 240
const MOST_STEPS = 12
// How fast the hottest string falls, in picture pixels a second.
const FALL = 3100

export interface Melt {
  steps: number
  // How far a step runs, in picture pixels, before the string and the light.
  fall: number
  // What is left of a string's length after one step.
  keep: number
  // Which strings run.
  seed: number
}

export class MeltClock {
  private strikes = new Strikes()
  private at: number | null = null
  private hotAt: number | null = null
  private owed = 0

  // What the film does this frame, or null once it has set.
  step(now: number, heat: number, setS: number): Melt | null {
    const since = this.at === null ? 0 : (now - this.at) / 1000
    this.at = now
    if (since < 0) this.hotAt = null
    this.strikes.step(now, heat, 0)
    if (heat > 0) this.hotAt = now
    if (this.hotAt === null || (now - this.hotAt) / 1000 > 0.1 + 8 * setS) {
      this.hotAt = null
      this.owed = 0
      return null
    }
    this.owed += Math.max(since, 1 / 240) * MELT_HZ
    const steps = Math.min(Math.floor(this.owed), MOST_STEPS)
    this.owed = Math.min(this.owed - steps, 1)
    // Film softens a good while before it runs, so a fading kick lets go of it
    // more slowly than the kick itself fades.
    const soft = Math.min(Math.max(heat, 0), 1) ** 0.65
    return {
      steps,
      fall: (FALL * soft) / MELT_HZ,
      keep: Math.exp(-(1 - soft) / (MELT_HZ * Math.max(setS, 0.01))),
      seed: this.strikes.count % 997,
    }
  }
}
