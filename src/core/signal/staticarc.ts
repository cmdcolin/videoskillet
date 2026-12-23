// Static on film. Pull a dry reel off the spool too fast and it charges until
// it sparks across the emulsion, and the spark exposes the film: a tree of fine
// branches that run together into trunks. Archivists call them static marks.
//
// Here the charge sits on the picture's outlines and jumps off them. A spark
// takes the easiest way through a sheet whose resistance varies from point to
// point. So the picture is a map of the cost of reaching each point from the
// nearest outline, and thousands of sparks run home down that map. Where many
// share a path it is a trunk.

import { Strikes } from './strikes'

// Points of the sheet, three picture pixels apart.
export const ARC_COLS = 251
export const ARC_ROWS = 160
// Steps a frame takes finding the ways across it. A new sheet starts with
// nothing reached, and after that the ways only shift a little.
const FIND_STEPS = 24
const KEEP_STEPS = 8
const FIND_S = 0.15
// Seconds a spark takes to run out to its full reach.
const RUN_S = 0.05
// How fast the resistance of the sheet changes, so held sparks crawl.
const CRAWL_HZ = 4
const JUMP = 8

export interface Arc {
  // How far the sparks have run, 0 to 1.
  reach: number
  // How bright they are, 0 to 1.
  light: number
  seed: number
  hue: number // turns
  steps: number
  // The sheet starts again, with nothing reached.
  fresh: boolean
}

export class ArcClock {
  private strikes = new Strikes()
  private at: number | null = null
  private level = 0
  private reach = 0
  private freshAt = 0

  // The sparks this frame, or null when there are none. `holdS` is how long the
  // afterglow lasts.
  step(now: number, volts: number, holdS: number): Arc | null {
    const since = this.at === null ? 0 : (now - this.at) / 1000
    this.at = now
    if (since < 0) this.level = 0
    const struck = this.strikes.step(now, volts, 0)
    const resting = this.level === 0
    const left = Math.exp(-Math.max(since, 0) / Math.max(holdS, 0.01))
    this.level = Math.max(Math.min(volts, 1), this.level * left)
    if (this.level < 0.02) {
      this.level = 0
      this.reach = 0
      return null
    }
    const fresh = struck || resting
    if (fresh) {
      this.reach = 0
      this.freshAt = now
    }
    this.reach = Math.min(
      this.level,
      this.reach + Math.max(since, 1 / 240) / RUN_S,
    )
    const { count } = this.strikes
    return {
      reach: this.reach,
      light: Math.min(1, this.level * 1.5) ** 0.8,
      seed: (((now / 1000) * CRAWL_HZ) % 4096) + (count % 97) * JUMP,
      hue: (0.41 + count * 0.21) % 1,
      steps: now - this.freshAt < FIND_S * 1000 ? FIND_STEPS : KEEP_STEPS,
      fresh,
    }
  }
}
