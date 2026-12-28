// Three faults that play the past back into the picture, each from a recording
// of the composite (shaders/loose_pull.wgsl, loose_old.wgsl and trip.wgsl).
//
// A pulled tape: the heads cross many tracks on one sweep, and each track holds
// another moment. While a head straddles two it hears both FM carriers, and the
// deck's limiter keeps the stronger.
//
// A tape recorded over without being wiped: the head hears the new recording
// and the old one together.
//
// The third box is a switch with its own output on its second input, thrown by
// edges in the picture.

import { SAMPLE_RATE, SAMPLES_PER_LINE } from './constants'

// The pulled tape holds every other frame, two seconds of them. The other two
// hold every frame, for as many as a lap can take.
export const TAPE_TRACKS = 64
export const LAP_FRAMES = 8

// Counts the frames a recording has run without a gap, 0 on its first. A frame
// counter that jumps is a take starting or ending, and what was recorded before
// it is under other numbers.
export class RunClock {
  private from: number | null = null
  private last = 0

  step(on: boolean, frame: number): number {
    if (!on) this.from = null
    else if (this.from === null || frame !== this.last + 1) this.from = frame
    this.last = frame
    return this.from === null ? 0 : frame - this.from
  }
}

// How far the onset envelope jumps in a frame for a kick to count. It only falls
// between kicks, so kicks too close for it to fade are still told apart.
const SLIP_RISE = 0.3

// How far the deck's servo has swung a strip onto its new place, `frames` after
// the kick that sent it there. It gets most of the way in two frames, runs past
// the place and settles on it within a fifth of a second.
export const servoSwing = (frames: number) =>
  1 - Math.exp(-(frames + 0.5) / 3) * Math.cos((frames + 0.5) / 2)

// Strips that wait for the kick. `turn` counts the kicks, or is -1 while each
// strip slips on its own time, and `slide` is how far the last kick's slip has
// got.
export class SlipClock {
  private turn = 0
  private since = Infinity
  private last = 0

  step(onKick: boolean, hit: number): { turn: number; slide: number } {
    const struck = hit - this.last > SLIP_RISE
    this.last = hit
    if (!onKick) {
      this.since = Infinity
      return { turn: -1, slide: 1 }
    }
    if (struck) {
      this.turn++
      this.since = 0
    } else this.since++
    return {
      turn: this.turn,
      slide: this.since > 60 ? 1 : servoSwing(this.since + 1),
    }
  }
}

export const recorded = (frame: number) => frame % 2 === 0

// How many tracks back the tape goes at `frame`, `ran` frames after it was
// patched in.
export const tracksBack = (frame: number, ran: number): number =>
  Math.min(
    TAPE_TRACKS - 1,
    Math.max(0, Math.floor(frame / 2) - Math.ceil((frame - ran) / 2)),
  )

const lapOf = (frames: number) =>
  Math.min(LAP_FRAMES - 1, Math.max(1, Math.round(frames)))

const lapSlot = (frame: number, frames: number) =>
  (frame + LAP_FRAMES - lapOf(frames)) % LAP_FRAMES

// A recording is read without a filter, so it moves by whole samples. Each
// sample is a quarter turn of hue, and four of them are a whole subcarrier
// cycle, which leaves the hue where it was.
const samples = (us: number) => Math.round(us * 1e-6 * SAMPLE_RATE)
const wholeCycles = (us: number) =>
  4 * Math.round((us * 1e-6 * SAMPLE_RATE) / 4)

export interface LooseKnobs {
  pull: number
  at: number
  skewUs: number
  unevenUs: number
  tint: number
  old: number
  lap: number
  slipNs: number
  roll: number
}

// Under one track the heads stay on the present. Under a tenth of the new
// recording's strength the old one wins almost nowhere: a dancer on black
// changes in one pixel of two hundred.
export const pulled = (tracks: number) => tracks >= 1
export const heard = (old: number) => old >= 0.1

export const looseValues = (
  k: LooseKnobs,
  frame: number,
  ran: number,
  slip: { turn: number; slide: number },
) => ({
  loosePull: k.pull,
  looseAt: k.at,
  looseSkew: wholeCycles(k.skewUs),
  looseUneven: samples(k.unevenUs),
  looseTint: k.tint,
  looseTurn: slip.turn,
  looseSlide: slip.slide,
  looseTracks: tracksBack(frame, ran),
  looseOld: ran >= lapOf(k.lap) ? k.old : 0,
  looseSlot: lapSlot(frame, k.lap),
  looseBack: SAMPLES_PER_LINE + samples(k.slipNs / 1000),
  looseRoll: k.roll,
})

export interface TripKnobs {
  reachIre: number
  noiseIre: number
  lap: number
  lines: number
  slipNs: number
  self: number
}

// The slicer rests here, above anything a picture holds, and reaches down from
// it. The first few IRE of the reach find nothing.
const TRIP_TOP = 130
export const trips = (reachIre: number) => reachIre > 5

// Until its own output goes back a lap, the switch has only the picture to put
// on its second input, so it throws at nothing. The wires land whole subcarrier
// cycles along, because on a short hit any other spacing tints the whole
// subject one flat colour.
export const tripValues = (k: TripKnobs, frame: number, ran: number) => ({
  tripLevel: ran >= lapOf(k.lap) ? TRIP_TOP - k.reachIre : 1e3,
  tripNoise: k.noiseIre,
  tripSelf: k.self,
  tripSlot: lapSlot(frame, k.lap),
  // A line and a frame are each half a cycle over, so an odd count of the two
  // together turns every wire to the opposite hue. That is kept for its looks.
  tripBack:
    Math.round(k.lines) * SAMPLES_PER_LINE + wholeCycles(k.slipNs / 1000),
})
