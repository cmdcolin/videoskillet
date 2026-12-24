// When a frame drawn now is seen, and which moment of a sound is heard then.
//
// A frame takes about two refreshes to reach the glass. Sound takes 30 to 40 ms
// to leave a laptop's speakers and about 180 ms to leave Bluetooth headphones.
// A picture that follows the sound as the page processes it is late on the
// first and early on the second, so the picture is timed by what is heard when
// it is seen.

// Refreshes from drawing a frame to seeing it. Firefox puts a WebGPU canvas in
// its window 20 ms after the frame that draws it, and the compositor and the
// scan down the panel take about one refresh more. A heavy patch keeps the GPU
// busy for longer than that, and its frame is seen a refresh after it is done.
const REFRESHES_TO_GLASS = 2
const REFRESHES_ONCE_DONE = 1
const USUAL_REFRESH = 1 / 60
// Gaps kept to find the refresh from, and the longest that can be one. A frame
// the page was late for leaves a long gap and the panel no slower, so the
// refresh is read near the shortest of them.
const GAPS = 120
const SHORTEST = 0.1
const LONGEST_GAP = 0.1
// A longer wait on the GPU is a tab that was hidden.
const LONGEST_FRAME = 0.25
// Drawn frames kept to find how long one stays up and how long one takes.
const DRAWN = 15

export interface Showing {
  // Seconds until the frame being drawn is on the glass, and how long it stays.
  seenIn: number
  upFor: number
}

const pick = (gaps: readonly number[], at: number) =>
  gaps.toSorted((a, b) => a - b)[Math.floor(gaps.length * at)]

const gapsOf = (most: number) => {
  let last: number | null = null
  let gaps: number[] = []
  return (now: number) => {
    const gap = last === null ? 0 : now - last
    last = now
    if (gap > 0 && gap < LONGEST_GAP) gaps = [...gaps, gap].slice(-most)
    return gaps
  }
}

// Told of every refresh by its own time stamp, in seconds, says when a frame
// drawn on it is seen.
export const glassClock = () => {
  const refreshes = gapsOf(GAPS)
  const drawn = gapsOf(DRAWN)
  let took: number[] = []
  let now = 0
  let refresh = USUAL_REFRESH
  return {
    tick: (at: number) => {
      now = at
      refresh = pick(refreshes(at), SHORTEST) ?? USUAL_REFRESH
    },
    // Told how long the GPU took over a frame, from the top of it.
    done: (seconds: number) => {
      if (seconds < LONGEST_FRAME) took = [...took, seconds].slice(-DRAWN)
    },
    // Called for each frame drawn.
    draw: (): Showing => ({
      seenIn: Math.max(
        REFRESHES_TO_GLASS * refresh,
        (pick(took, 0.5) ?? 0) + REFRESHES_ONCE_DONE * refresh,
      ),
      upFor: pick(drawn(now), 0.5) ?? refresh,
    }),
  }
}

// What the clock reads of a playing element.
export type Player = Pick<
  HTMLMediaElement,
  'currentTime' | 'duration' | 'loop' | 'playbackRate'
>

const WINDOW_SECONDS = 1
// Firefox moves an element's clock on every 40 ms or so. A clock that has stood
// still this long belongs to a sound that has stopped or not started.
const STILL_SECONDS = 0.15
// A step back this small is the estimate settling, and the sound has not moved.
const SETTLING_SECONDS = 0.25

// Follows a playing element's position from one frame to the next. A read of
// `currentTime` is up to 50 ms old in Firefox, so the position is run on from
// the freshest read of the last second.
export const playerClock = () => {
  // How far the position was ahead of the wall clock at each fresh read.
  let reads: { at: number; lead: number }[] = []
  let raw: number | null = null
  let movedAt = 0
  let rate = 1
  let wrapped = false
  let last: number | null = null

  const forget = () => {
    reads = []
    wrapped = false
    last = null
  }

  const lead = () => Math.max(...reads.map(r => r.lead))

  // Takes a read at `now`, and says whether the position is known.
  const read = (el: Player, now: number): boolean => {
    const was = raw
    raw = el.currentTime
    if (rate !== el.playbackRate) {
      forget()
      rate = el.playbackRate
    }
    if (was === null || raw === was) {
      if (was === null) movedAt = now
      if (now - movedAt > STILL_SECONDS) forget()
      return reads.length > 0
    }
    movedAt = now
    const fresh = raw - now * rate
    if (reads.length > 0) {
      const over = lead() - fresh
      const looped = el.loop && Math.abs(over - el.duration) < SETTLING_SECONDS
      if (looped) {
        reads = reads.map(r => ({ ...r, lead: r.lead - el.duration }))
        if (last !== null) last -= el.duration
        wrapped = true
      } else if (Math.abs(over) > STILL_SECONDS) forget()
    }
    reads = [...reads, { at: now, lead: fresh }].filter(
      r => now - r.at < WINDOW_SECONDS,
    )
    return true
  }

  // The position `ahead` seconds from `now`, or null until the sound is known
  // to be moving. It is negative for a sound that will not have been heard yet.
  return (el: Player, now: number, ahead: number): number | null => {
    if (!read(el, now)) return null
    const at = lead() + (now + ahead) * rate
    last =
      last !== null && at < last && last - at < SETTLING_SECONDS ? last : at
    return last < 0 && wrapped ? last + el.duration : last
  }
}
