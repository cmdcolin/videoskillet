// The frame lock's 'auto' position: decide, from the loop's own cadence,
// whether to render every refresh or every second one. Lives outside Engine
// because it is the one part of frame pacing that is decidable without a GPU
// — a pure state machine over refresh intervals — and because its constants
// encode platform lessons that deserve tests rather than re-discovery:
//
//  - rAF delivers *catch-up callbacks* milliseconds apart after a stall, so
//    any floor that trusts the fastest interval reads every normal frame
//    after one of those as a miss.
//  - A percentile floor fails the other way: a window where most frames miss
//    reads as steady-slow and never engages.
//  - Firefox re-paces rAF between vsync and a ~60 Hz software tick depending
//    on whether refreshes present, so the handover after every divisor change
//    scores phantom misses against the mode that just started.
//
// What survived is judging each window on the spread of its own intervals:
// a loop that keeps its rate — any rate — shows p75 ~ p25, and a loop
// wavering between vsync steps shows p75 near double p25, because a skipped
// vsync doubles the interval. The spread is the stutter the eye objects to,
// and it needs no absolute refresh estimate (panels run 48, 60 or 144 as
// happily). A window that is slow but STEADY deliberately does not engage:
// the lock trades rate for steadiness, and that window has nothing to trade.
//
// Other programs on the machine spread the intervals too, and halving this one's
// work does nothing about them. Under a load average of 20 to 30 on 16 cores the
// loop kept 45 to 48 fps on a 48 Hz panel between bursts of about a second, and
// one burst used to take the picture to 24 fps for 4 to 64 seconds. So the lock
// waits for a second uneven window in a row, and it lets go when the frames it
// draws are no steadier.

// Cadence is judged one window at a time.
export const LOCK_WINDOW = 60
const LOCK_P_LO = 15
const LOCK_P_HI = 45
const LOCK_SPREAD = 1.5
// Uneven windows in a row before the lock engages. One is a burst.
export const LOCK_STREAK = 2
// A locked loop draws every second refresh, so it is judged on half as many
// intervals. One late refresh in a drawn pair makes the pair 1.5 times as long
// at most, so the bar is lower than for single refreshes.
const HELD_WINDOW = LOCK_WINDOW / 2
const HELD_P_LO = 7
const HELD_P_HI = 22
const HELD_SPREAD = 1.3
// How long the lock stays off after it failed to steady the picture.
export const LOCK_REST_MS = 20000
// How long to hold the lock before probing full rate again. Doubles on every
// failed probe up to the cap, so a rig that is genuinely too slow settles into
// a steady half rate with a brief wobble once a minute instead of flapping.
export const LOCK_PROBE_MS = 4000
export const LOCK_PROBE_MS_MAX = 64000
// Refreshes left unjudged after every divisor change (and after a visibility
// gap): the scheduler's handover jitter is not load.
export const LOCK_GRACE = 30
// An interval this long is a hidden tab or a stalled loop, not a slow frame;
// judging it would engage the lock the moment the user tabs back.
const LOCK_GAP_MS = 250
// Startup grace is longer than a transition's: pipeline compiles and source
// loading stutter the first seconds honestly, and locking on them would start
// every session at half rate.
export const LOCK_STARTUP_GRACE = 4 * LOCK_GRACE

export class AutoLock {
  private lastT = 0
  private dts = new Float32Array(LOCK_WINDOW)
  private n = 0
  private probeAt = 0
  private probeWait = LOCK_PROBE_MS
  private probing = false
  private grace = LOCK_STARTUP_GRACE
  private divisor = 1
  private streak = 0
  private restUntil = 0
  // The locked loop's drawn-frame intervals, two refreshes each.
  private held = new Float32Array(HELD_WINDOW)
  private heldN = 0
  private half = 0

  // Read-only views for the stats readout and harness traces.
  get div(): number {
    return this.divisor
  }

  get isProbing(): boolean {
    return this.probing
  }

  // One refresh: feed the current time, get the divisor to render under.
  tick(now: number): number {
    const dt = now - this.lastT
    this.lastT = now
    // The locked loop's own cadence says whether the lock steadies the picture,
    // and nothing about what full rate would cost, which takes a probe.
    if (this.divisor === 2) {
      if (this.stillUneven(dt)) {
        this.divisor = 1
        this.restUntil = now + LOCK_REST_MS
        this.probeWait = LOCK_PROBE_MS
        this.grace = LOCK_GRACE
        this.n = 0
      } else if (now >= this.probeAt) {
        this.divisor = 1
        this.probing = true
        this.grace = LOCK_GRACE
        this.n = 0
      }
      return this.divisor
    }
    // The frames right after a gap get grace too — resumption jitter is not
    // load.
    if (dt <= 0 || dt > LOCK_GAP_MS) {
      this.grace = Math.max(this.grace, LOCK_GRACE)
      this.n = 0
      return 1
    }
    if (this.grace > 0) {
      this.grace -= 1
      return 1
    }
    this.dts[this.n] = dt
    this.n += 1
    if (this.n < LOCK_WINDOW) return 1
    this.n = 0
    // Judge the completed window on the spread of its own intervals. The
    // typed array sorts numerically without a comparator — the boxing copy
    // that used to sit here was only ever buying `Array`'s lexicographic
    // default something to be talked out of.
    const sorted = this.dts.toSorted()
    const uneven = sorted[LOCK_P_HI]! > sorted[LOCK_P_LO]! * LOCK_SPREAD
    this.streak = uneven ? this.streak + 1 : 0
    if (uneven) {
      // A failed probe locks again at once.
      if (!this.probing && (this.streak < LOCK_STREAK || now < this.restUntil))
        return 1
      this.divisor = 2
      this.streak = 0
      this.heldN = 0
      this.half = 0
      // A probe that failed doubles the wait; wavering that arrived on its
      // own starts the backoff over.
      this.probeWait = this.probing
        ? Math.min(this.probeWait * 2, LOCK_PROBE_MS_MAX)
        : LOCK_PROBE_MS
      this.probeAt = now + this.probeWait
      this.probing = false
      this.grace = LOCK_GRACE
    } else if (this.probing) {
      // A clean probe window: full rate is affordable again.
      this.probing = false
      this.probeWait = LOCK_PROBE_MS
    }
    return this.divisor
  }
  // Whether a full window of locked frames came out uneven.
  private stillUneven(dt: number): boolean {
    if (dt <= 0 || dt > LOCK_GAP_MS) {
      this.grace = Math.max(this.grace, LOCK_GRACE)
      this.heldN = 0
      this.half = 0
      return false
    }
    if (this.grace > 0) {
      this.grace -= 1
      return false
    }
    if (this.half === 0) {
      this.half = dt
      return false
    }
    this.held[this.heldN] = this.half + dt
    this.half = 0
    this.heldN += 1
    if (this.heldN < HELD_WINDOW) return false
    this.heldN = 0
    const sorted = this.held.toSorted()
    return sorted[HELD_P_HI]! > sorted[HELD_P_LO]! * HELD_SPREAD
  }
}
