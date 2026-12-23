// Turns a control into separate strikes, for a box that has to start something
// at a moment: a reel catching fire, a copier's lamp setting off.
//
// A strike comes when the control jumps, which is how a kick arrives through
// the modulation bay. A control held up also strikes over and over, faster the
// further up it is.

const JUMP = 0.25
// A kick takes a few frames to climb, and that is one strike.
const DEAF_S = 0.12

export class Strikes {
  count = 0
  // When the last one came, in ms.
  last: number | null = null
  private at: number | null = null
  private low = 0
  private owed = 0

  // True on the frame of a strike. `perS` is how many a second the control
  // gives when it is held at 1.
  step(now: number, drive: number, perS: number): boolean {
    const since = this.at === null ? 0 : (now - this.at) / 1000
    this.at = now
    // A clock that ran backwards is a take restarting.
    if (since < 0) {
      this.last = null
      this.low = 0
      this.owed = 0
    }
    this.owed += Math.max(since, 0) * Math.max(drive, 0) * perS
    if (this.last !== null && now - this.last < DEAF_S * 1000) {
      this.low = drive
      return false
    }
    this.low = Math.min(this.low, drive)
    if (drive - this.low < JUMP && this.owed < 1) return false
    this.low = drive
    this.owed = 0
    this.last = now
    this.count += 1
    return true
  }

  // Seconds since the last strike.
  ageS(now: number): number {
    return this.last === null ? Infinity : (now - this.last) / 1000
  }
}
