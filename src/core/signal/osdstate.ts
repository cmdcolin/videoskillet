// A deck's on-screen display: the word it draws over the output when the
// transport moves. PLAY comes down by itself after the hold; pause, slow and
// picture search stay up for as long as the deck is in them. Picture search is
// CUE forwards and REV backwards: FF and REW name winding with no picture.

export const OSD_PLAY = 0
export const OSD_PAUSE = 1
export const OSD_SLOW = 2
export const OSD_CUE = 3
export const OSD_REV = 4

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
  visible: false,
  muted: false,
  engaged: false,
}

export class OsdState {
  private lastShuttle = 1
  private wasOn = false
  private shownAt = Number.NEGATIVE_INFINITY

  step(
    on: boolean,
    shuttleX: number,
    holdS: number,
    muteS: number,
    nowMs: number,
  ): OsdStep {
    const engaged = on && !this.wasOn
    if (engaged || shuttleX !== this.lastShuttle) {
      this.shownAt = nowMs
    }
    this.wasOn = on
    this.lastShuttle = shuttleX
    const age = nowMs - this.shownAt
    const label = osdLabel(shuttleX)
    const visible = on && (label !== OSD_PLAY || age < holdS * 1000)
    return {
      label,
      visible,
      muted: visible && age < muteS * 1000,
      engaged,
    }
  }
}
