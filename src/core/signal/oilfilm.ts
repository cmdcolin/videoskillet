// The Eidophor, the projector that filled cinema screens with television from
// the 1940s on. An electron beam wrote the picture as charge on a film of oil.
// The charge pulled the oil into ridges, and a lamp shone through it past a set
// of bars, so only light the ridges had bent reached the screen.
//
// Here the beam is turned up until the oil cannot hold still. The charge pulls
// hardest along the picture's outlines, and the ripples run out from them,
// cross and bounce off the edge of the film. The picture is seen through the
// moving oil, and the slope of each ripple splits the light, so the way it
// leans sets its hue.

// Film cells across and down: four picture pixels to a cell.
export const OIL_COLS = 188
export const OIL_ROWS = 120
// Steps the film takes a second. A ripple crosses the picture in about 0.6 s.
export const OIL_HZ = 480
const MOST_STEPS = 24

// The pull on the oil, against the beam's drive. A gun's current climbs far
// faster than the voltage on it, so a kick is over in the oil well before its
// envelope is.
export const oilPull = (charge: number) => 5 * Math.max(charge, 0) ** 3

// What is left of a ripple's speed after one step, for ripples that die away
// over `settleS` seconds.
export const oilDrag = (settleS: number) =>
  Math.max(0, 1 - 2 / (OIL_HZ * Math.max(settleS, 0.01)))

// How long after the beam last pulled there is anything left to see.
export const oilRests = (settleS: number) => 0.3 + 8 * settleS

export class OilClock {
  private at: number | null = null
  private owed = 0
  private pulledAt: number | null = null

  // The steps the film takes this frame, or 0 when it lies flat.
  step(now: number, charge: number, settleS: number): number {
    const since = this.at === null ? 0 : (now - this.at) / 1000
    this.at = now
    if (since < 0) this.pulledAt = null
    if (charge > 0) this.pulledAt = now
    if (
      this.pulledAt === null ||
      (now - this.pulledAt) / 1000 > oilRests(settleS)
    ) {
      this.pulledAt = null
      this.owed = 0
      return 0
    }
    // The first frame has no time behind it, and still has to show the pull.
    this.owed += Math.max(since, 1 / 240) * OIL_HZ
    const steps = Math.min(Math.floor(this.owed), MOST_STEPS)
    this.owed = Math.min(this.owed - steps, 1)
    return Math.max(steps, 1)
  }
}
