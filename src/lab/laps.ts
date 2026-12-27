// The laps of a picture on a tape loop, kept so a reader can see it go.

export interface Lap {
  // Counted from 1.
  lap: number
  image: ImageData
}

export interface Laps {
  count: number
  // One lap in this many is kept.
  every: number
  kept: readonly Lap[]
}

const MOST = 24

export const NO_LAPS: Laps = { count: 0, every: 1, kept: [] }

// A full reel drops every other lap and keeps half as many from there, so it
// always reaches back to the first.
export const keepLap = ({ count, every, kept }: Laps, image: ImageData) => {
  const lap = count + 1
  if (count % every !== 0) return { count: lap, every, kept }
  const all = [...kept, { lap, image }]
  return all.length <= MOST
    ? { count: lap, every, kept: all }
    : {
        count: lap,
        every: every * 2,
        kept: all.filter((_, i) => i % 2 === 0),
      }
}
