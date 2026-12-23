// A liquid light show: a dish of coloured liquid on an overhead projector, with
// someone's hand on the glass. Here the picture is what lies in the dish.
//
// A thin layer of thick liquid moves without mixing. Stir it one way and the
// colours draw out into filaments; let go and it runs back along the same
// paths until everything is where it started. That is why the picture can be
// marbled past recognition on a kick and be whole again before the next one.
//
// The liquid turns about the light and dark parts of the picture, so the
// swirls sit on its outlines. Each dye is carried a different distance, which
// parts the colours along every filament.

import { Strikes } from './strikes'

// Cells of the flow and of the liquid, across and down.
export const FLOW_COLS = 188
export const FLOW_ROWS = 120
export const LIQUID_COLS = 377
export const LIQUID_ROWS = 240
export const LIQUID_HZ = 120
const MOST_STEPS = 8
// How fast the hand pushed all the way moves the liquid, in picture pixels a
// second.
const PUSH = 2100
// The pattern of the swirls drifts slowly, and jumps on a kick.
const DRIFT_HZ = 0.6
const JUMP = 3

export interface Stir {
  steps: number
  // How far a step carries the liquid, in picture pixels, with its direction.
  push: number
  // What is left of a point's journey after one step.
  keep: number
  seed: number
}

export class LiquidClock {
  private strikes = new Strikes()
  private at: number | null = null
  private stirredAt: number | null = null
  private owed = 0

  // What the liquid does this frame, or null once it has run all the way back.
  step(now: number, stir: number, unwindS: number): Stir | null {
    const since = this.at === null ? 0 : (now - this.at) / 1000
    this.at = now
    if (since < 0) this.stirredAt = null
    this.strikes.step(now, stir, 0)
    if (stir > 0) this.stirredAt = now
    if (
      this.stirredAt === null ||
      (now - this.stirredAt) / 1000 > 0.1 + 8 * unwindS
    ) {
      this.stirredAt = null
      this.owed = 0
      return null
    }
    this.owed += Math.max(since, 1 / 240) * LIQUID_HZ
    const steps = Math.min(Math.floor(this.owed), MOST_STEPS)
    this.owed = Math.min(this.owed - steps, 1)
    // Thick liquid keeps moving a little after the hand has left it.
    const drive = Math.min(Math.max(stir, 0), 1) ** 0.6
    const { count } = this.strikes
    return {
      steps,
      push: ((count % 2 === 0 ? 1 : -1) * drive * PUSH) / LIQUID_HZ,
      keep: Math.exp(-(1 - drive) / (LIQUID_HZ * Math.max(unwindS, 0.01))),
      seed: (now / 1000) * DRIFT_HZ + (count % 997) * JUMP,
    }
  }
}
