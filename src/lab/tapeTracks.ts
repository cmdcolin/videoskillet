// Which tracks a pulled tape's heads read on one sweep down the picture, as
// shaders/loose_pull.wgsl works it out. Track 0 is the one that stays whole, and
// the tracks above it count down from -1.

export interface Strip {
  track: number
  top: number
  bottom: number
}

// A sliver of a track that is only rounding does not count as crossed.
const crossed = (tracks: number) => Math.max(0, Math.ceil(tracks - 1e-6) - 1)

const inPicture = (y: number) => Math.min(1, Math.max(0, y))

export function stripsRead(pull: number, whole: number): Strip[] {
  if (pull <= 0) return [{ track: 0, top: 0, bottom: 1 }]
  const first = -crossed(pull * whole)
  const last = crossed(pull * (1 - whole))
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const track = first + i
    return {
      track,
      top: inPicture(whole + (track > 0 ? track : track - 1) / pull),
      bottom: inPicture(whole + (track < 0 ? track : track + 1) / pull),
    }
  })
}

// Where the head is on the tape `y` of the way down, in tracks from the middle
// of track 0. It is on that one for twice as long as on any other.
export function headAt(pull: number, whole: number, y: number): number {
  const past = pull * (y - whole)
  return Math.abs(past) < 1
    ? past / 2
    : Math.sign(past) * (Math.abs(past) - 0.5)
}

// Where a track starts, from -0.5 for the earliest to 0.5 for the latest. The
// steps are a golden ratio apart, so neighbours land well away from each other.
export const startOf = (track: number) =>
  track === 0 ? 0 : ((((track * 0.618034) % 1) + 1.5) % 1) - 0.5
