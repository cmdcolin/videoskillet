// A camera loop with a keyer and a colorizer in it, thrown open for a moment.
//
// Every lap the loop keys the subject off its backdrop, turns it a little
// larger and paints it one flat hue off a free-running oscillator, and the live
// picture goes on top. While the fader is open a new outline leaves the subject
// on each lap. When it shuts, the outlines already in the loop keep growing and
// the clean picture follows them out.
//
// A real loop films its own screen, so a lap softens it. Each outline here is
// read from the frame ring (gpu/framering.ts) at the moment it left, so the
// last lap is as sharp as the first. What is kept is where the fader was on
// each lap, which is all it takes to say which outlines are on screen.

export const LAP_HZ = 60
export const MAX_LAPS = 64

// A fader below this passes nothing the keyer can cut.
const SHUT = 0.12
// How hard an outline is thrown: it leaves fast and slows as it goes.
const TRAVEL = 2.5

export interface BurstKnobs {
  loop: number // fader, 0 shut to 1 open
  frames: number // the loop's delay: frames a lap takes
  reach: number // how much larger an outline ends up
  turnDeg: number // how far the camera is turned, degrees per picture size grown
  hueHz: number // the colorizer's oscillator, turns a second
  lifeS: number // how long an outline lasts
}

export interface Lap {
  ageS: number
  zoom: number
  turn: number // radians
  hue: number // turns, 0 to 1
  // The level the grain has to pass for the outline to show: under 0 it is
  // solid, and over 1 it has gone.
  worn: number
  // The loop shut behind this lap, so the live picture shows through it.
  last: boolean
}

export class BurstLoop {
  private at: number | null = null
  // The fader on each lap of the clock, by lap number.
  private fader = new Map<number, number>()
  // The oscillator's phase in turns, now and as each of those laps left. Turning
  // its rate changes the outlines to come and not the ones in flight.
  private phase = 0
  private hues = new Map<number, number>()

  // Notes the fader for every lap since the last call. `now` is in ms.
  step(now: number, loop: number, hueHz: number): void {
    const lap = Math.floor((now / 1000) * LAP_HZ + 1e-6)
    // A clock that ran backwards is a take restarting.
    if (this.at !== null && lap < this.at) {
      this.fader.clear()
      this.hues.clear()
      this.at = null
    }
    const from = this.at === null ? lap : Math.max(this.at + 1, lap - LAP_HZ)
    const start = this.at === null ? (lap * hueHz) / LAP_HZ : this.phase
    const since = this.at ?? lap
    const hueAt = (n: number) => (start + ((n - since) * hueHz) / LAP_HZ) % 1
    if (loop > SHUT)
      for (let n = from; n <= lap; n++) {
        this.fader.set(n, Math.min(loop, 1))
        this.hues.set(n, hueAt(n))
      }
    this.phase = hueAt(lap)
    this.at = lap
  }

  // The outlines on screen, youngest first.
  laps(now: number, k: BurstKnobs): Lap[] {
    const every = Math.max(1, Math.round(k.frames))
    const out: Lap[] = []
    for (const n of [...this.fader.keys()].toSorted((a, b) => b - a)) {
      const left = n / LAP_HZ
      const ageS = Math.max(0, now / 1000 - left)
      if (ageS > k.lifeS) {
        this.fader.delete(n)
        this.hues.delete(n)
        continue
      }
      if (n % every !== 0 || out.length === MAX_LAPS) continue
      // An outline has been once round the loop by the time it shows, so the
      // kick that opens the fader throws one clear of the subject at once.
      const gone = Math.min(1, (ageS + 1 / LAP_HZ) / k.lifeS)
      const grown =
        (k.reach * (1 - Math.exp(-TRAVEL * gone))) / (1 - Math.exp(-TRAVEL))
      const behind = Math.min(n + every, this.at ?? n)
      out.push({
        ageS,
        zoom: 1 + grown,
        turn: (k.turnDeg * Math.PI * grown) / 180,
        hue: (this.hues.get(n)! + 1) % 1,
        worn: 1.15 * gone - 0.12 + 0.5 * (1 - this.fader.get(n)!),
        last: !this.fader.has(behind),
      })
    }
    return out
  }
}
