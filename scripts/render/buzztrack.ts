// The buzz as one track, a tap to a frame. A frame slow motion held has no tap,
// and sounds the one before it, so the track runs as long as the picture.
export const buzzTrack = (
  taps: readonly Float32Array[],
  simulated: readonly boolean[],
): Float32Array<ArrayBuffer> => {
  const laid: Float32Array[] = []
  let next = 0
  for (const step of simulated) {
    if (step) next++
    const tap = taps[Math.min(next, taps.length) - 1]
    if (tap !== undefined) laid.push(tap)
  }
  const track = new Float32Array(laid.reduce((n, t) => n + t.length, 0))
  let at = 0
  for (const tap of laid) {
    track.set(tap, at)
    at += tap.length
  }
  return track
}
