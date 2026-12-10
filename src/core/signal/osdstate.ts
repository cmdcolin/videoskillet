// A deck's on-screen display: the word it draws over the output when the
// transport moves. PLAY comes down by itself after the hold; pause, slow and
// picture search stay up for as long as the deck is in them. Picture search is
// CUE forwards and REV backwards: FF and REW name winding with no picture.
// The tape counter counts control-track pulses, so it runs with the tape: fast
// in search, backwards in review, and not at all in pause. It reads zero when
// the display comes on, which is PLAY going down on a freshly loaded tape.
//
// Turning the tracking control puts up TRACKING and a bar with a marker at the
// control's setting for the hold time, in place of the transport word.

export const OSD_PLAY = 0
export const OSD_PAUSE = 1
export const OSD_SLOW = 2
export const OSD_CUE = 3
export const OSD_REV = 4
export const OSD_TRACKING = 5
export const OSD_BAR_CELLS = 8

// A tab that slept does not wind the tape on by the time it was away.
const MAX_STEP_MS = 100

export const osdLabel = (shuttleX: number) =>
  shuttleX === 1
    ? OSD_PLAY
    : shuttleX === 0
      ? OSD_PAUSE
      : shuttleX > 1
        ? OSD_CUE
        : shuttleX < 0
          ? OSD_REV
          : OSD_SLOW

export interface OsdStep {
  label: number
  // The cell of the tracking bar the marker stands in.
  bar: number
  // Seconds of tape past the heads since PLAY, negative before it.
  counterS: number
  visible: boolean
  // The deck is still showing its blue background rather than the picture.
  // Always inside the visible window.
  muted: boolean
  // The frame the display was switched on, which is the deck's PLAY button
  // going down. A change of speed is not counted: the engine already treats
  // that as a tracking event of its own.
  engaged: boolean
}

export const OSD_IDLE: OsdStep = {
  label: OSD_PLAY,
  bar: 0,
  counterS: 0,
  visible: false,
  muted: false,
  engaged: false,
}

export interface OsdInput {
  on: boolean
  shuttleX: number
  // The tracking control's setting, and whether a hand turned it since the
  // last step. A glide, a preset or a modulation routing moving the band is
  // not a hand on the knob.
  trackPos: number
  turned: boolean
  holdS: number
  muteS: number
}

export class OsdState {
  private lastShuttle = 1
  private wasOn = false
  private shownAt = Number.NEGATIVE_INFINITY
  private trackedAt = Number.NEGATIVE_INFINITY
  private counterS = 0
  private lastMs = Number.NaN

  step(
    { on, shuttleX, trackPos, turned, holdS, muteS }: OsdInput,
    nowMs: number,
  ): OsdStep {
    const engaged = on && !this.wasOn
    if (engaged || shuttleX !== this.lastShuttle) {
      this.shownAt = nowMs
    }
    this.trackedAt =
      !on || engaged
        ? Number.NEGATIVE_INFINITY
        : turned
          ? nowMs
          : this.trackedAt
    const dtMs = Number.isNaN(this.lastMs)
      ? 0
      : Math.min(Math.max(nowMs - this.lastMs, 0), MAX_STEP_MS)
    this.counterS = engaged ? 0 : this.counterS + shuttleX * (dtMs / 1000)
    this.lastMs = nowMs
    this.wasOn = on
    this.lastShuttle = shuttleX
    const hold = holdS * 1000
    const age = nowMs - this.shownAt
    const transport = osdLabel(shuttleX)
    const tracking = nowMs - this.trackedAt < hold
    const visible = on && (tracking || transport !== OSD_PLAY || age < hold)
    return {
      label: tracking ? OSD_TRACKING : transport,
      counterS: this.counterS,
      bar: Math.round(Math.min(Math.max(trackPos, 0), 1) * (OSD_BAR_CELLS - 1)),
      visible,
      muted: visible && age < muteS * 1000,
      engaged,
    }
  }
}
