// One deck's capstan: how far the tape moved this frame, and the crossing
// pattern the head draws because of it.
//
// At play, pause and the search speeds the capstan turns steadily, and the
// pattern is the slow precession in crossings.ts. A deck cannot turn its
// capstan evenly at a tenth of play speed, so in slow motion it pulses it: the
// tape stands still, moves on by one frame of picture, which is two tracks,
// and stands still again. The speed sets how often it pulses.
//
// Each frame returns the two numbers the steady transport returns. While the
// tape stands, the head crosses one track a sweep, as at a pause, and the bar
// holds its place. During a pulse the tape runs near play speed, so the head
// stays nearer its track and the crossing slides off the bottom of the sweep.
// When the tape stops again the bar comes back in from the top and parks where
// it was. The two tracks it moved put new tracks under the head, so the strips
// either side of the bar take new timing and a new colour-under phase at every
// step.
//
// Toward play speed the pulses run into each other and flatten out, so the
// change from slow motion to play is continuous.
//
// The tracking control shifts where along its sweep the head meets the track,
// so turning it slides the pattern. At a pause it moves the bar up and down
// the picture, which is a deck's slow-tracking adjustment.

import { clamp01 } from '../math'
import { PER_CROSSING, SERVO_HUNT, WRAP, advanceCrossings } from './crossings'

// A pulse moves the tape one frame of picture.
const TRACKS_PER_STEP = 2
// How long the capstan takes over one pulse, in frames, when the pulses are
// far enough apart to finish.
const PULSE_FRAMES = 4

export interface Crossings {
  // Track crossings per sweep this frame, signed: the tape's speed less one.
  bars: number
  // Where the crossing pattern sits, in crossings.
  phase: number
  // A pulse began on this frame.
  stepped: boolean
}

const smooth = (u: number) => u * u * (3 - 2 * u)

export class Capstan {
  private phase = 0
  // Pulses since slow motion began, whole and part.
  private cycle = 0

  // `speed` is the transport's speed as a multiple of play, and `turn` how far
  // the tracking control moved since the last frame, as a share of the sweep.
  step(speed: number, turn = 0): Crossings {
    const rate = Math.abs(speed)
    this.phase -= turn
    if (rate === 0 || rate >= 1) {
      this.cycle = 0
      this.phase = advanceCrossings(this.phase, speed - 1)
      return { bars: speed - 1, phase: this.phase, stepped: false }
    }
    const duty = Math.min(1, (PULSE_FRAMES * rate) / TRACKS_PER_STEP)
    const lump = clamp01((1 - rate) * 2)
    const moved = (cycle: number) => {
      const whole = Math.floor(cycle)
      const u = Math.min(1, (cycle - whole) / duty)
      return TRACKS_PER_STEP * (whole + u + lump * (smooth(u) - u))
    }
    const next = this.cycle + rate / TRACKS_PER_STEP
    const tape = Math.sign(speed) * (moved(next) - moved(this.cycle))
    // A pulse begins at each whole number, and the frame it begins in is the
    // one that reports it.
    const stepped = Math.ceil(this.cycle) < next
    // Only the part of a pulse matters from here on, so the count is dropped.
    this.cycle = next - Math.floor(next)
    const bars = tape - 1
    this.phase = (this.phase - tape + bars * PER_CROSSING + SERVO_HUNT) % WRAP
    return { bars, phase: this.phase, stepped }
  }

  reset(): void {
    this.phase = 0
    this.cycle = 0
  }
}
