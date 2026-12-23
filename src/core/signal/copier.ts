// A photocopier with the picture on its glass. The lamp runs down the glass on
// every kick, and each line of the copy shows the moment the lamp passed it, so
// anything that moves during a pass comes out bent. The machine prints one ink
// on one colour of paper, and the next pass loads another pair.

import { Strikes } from './strikes'

// Passes that can be on the glass at once.
export const PASSES = 4
// Slices of a pass, top to bottom, that each hold one moment.
export const SLICES = 32

export interface CopierKnobs {
  sweepS: number // seconds the lamp takes from top to bottom
  inkS: number // how long a line stays printed
  hueDeg: number // how far round the wheel the next ink is
}

export interface Pass {
  ageS: number
  hue: number // turns
}

export class CopierClock {
  private strikes = new Strikes()
  private at: number | null = null
  private passes: { start: number; n: number }[] = []

  // The passes still showing, youngest first.
  step(now: number, lamp: number, k: CopierKnobs): Pass[] {
    if (this.at !== null && now < this.at) this.passes = []
    this.at = now
    // Held on, the lamp sets off again soon after it reaches the bottom.
    if (this.strikes.step(now, lamp, 0.9 / Math.max(k.sweepS, 0.05)))
      this.passes.unshift({ start: now, n: this.strikes.count })
    this.passes = this.passes
      .filter(p => (now - p.start) / 1000 < k.sweepS + k.inkS + 0.1)
      .slice(0, PASSES)
    return this.passes.map(p => ({
      ageS: (now - p.start) / 1000,
      hue: ((((p.n * k.hueDeg) / 360) % 1) + 1) % 1,
    }))
  }
}
