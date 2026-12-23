import { Strikes } from './strikes'

// Film stopped in the gate of a projector. The lamp behind it is hot enough to
// burn through in a fraction of a second, which is why a gate has a shutter
// that drops when the film stops. Here there is none.
//
// The film catches along the picture's outlines and the burn runs outward,
// faster where the film is dark and takes up more heat. Colour film carries
// three layers of dye, and they go one after another: cyan first, which leaves
// the picture red, then magenta, which leaves it yellow, then the last, which
// lets the lamp through white. The emulsion boils as it goes. Behind the hole
// is the next print of the same film, off a batch with other colours, so every
// burn leaves the picture in a different set of them.

// Film cells across and down: two picture pixels to a cell.
export const BURN_COLS = 377
export const BURN_ROWS = 240
// Steps the burn takes a second.
export const BURN_HZ = 480
const MOST_STEPS = 24

// Prints are counted round a loop this long, so a cell can hold the number.
export const PRINTS = 64

// How many times a second the lamp held at full sets the film alight.
const AGAIN_HZ = 1.5
// How long after the lamp goes out the operator waits before putting the true
// print back.
const WAIT_S = 1.2
// How long a burn takes to cross the picture, at the slowest speed.
const CROSS_S = 2

export interface Burn {
  steps: number
  // The print the film is burning through to. Odd ones have other colours.
  print: number
  // The film is still catching.
  catching: boolean
}

export class BurnClock {
  private strikes = new Strikes()
  private at: number | null = null
  private litAt: number | null = null
  private owed = 0
  private print = 0

  // What the film does this frame, or null when the true print is showing whole.
  step(now: number, lamp: number): Burn | null {
    const since = this.at === null ? 0 : (now - this.at) / 1000
    this.at = now
    if (since < 0) this.litAt = null
    const struck = this.strikes.step(now, lamp, AGAIN_HZ)
    if (lamp > 0) this.litAt = now
    const dark = this.litAt === null ? Infinity : (now - this.litAt) / 1000
    const home =
      this.print % 2 === 1 && dark > WAIT_S && this.strikes.ageS(now) > WAIT_S
    if (struck || home) {
      this.print = (this.print + 1) % PRINTS
      if (home) this.strikes.last = now
    }
    if (this.print % 2 === 0 && this.strikes.ageS(now) > CROSS_S) return null
    this.owed += Math.max(since, 1 / 240) * BURN_HZ
    const steps = Math.min(Math.floor(this.owed), MOST_STEPS)
    this.owed = Math.min(this.owed - steps, 1)
    return {
      steps,
      print: this.print,
      catching: this.strikes.ageS(now) < 0.05,
    }
  }
}
