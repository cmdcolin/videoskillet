const EDGE = 0.1
const MIN_CLIP = 0.01
const MAX_CLIP = 0.3

// The colour behind a subject, read the way a keyer's auto setup reads it:
// the chroma averaged round the top and sides of the frame, where the backing
// almost always is, on the encoder's Rec. 601 axes so the hue lands on the
// keyer's own wheel. The bottom edge is left out because a subject usually
// reaches it.
export function backingOf(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const band = Math.max(1, Math.round(Math.min(width, height) * EDGE))
  let u = 0
  let v = 0
  let n = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (y < band || x < band || x >= width - band) {
        const i = (y * width + x) * 4
        const r = rgba[i]! / 255
        const g = rgba[i + 1]! / 255
        const b = rgba[i + 2]! / 255
        const luma = 0.299 * r + 0.587 * g + 0.114 * b
        u += 0.492 * (b - luma)
        v += 0.877 * (r - luma)
        n++
      }
    }
  }
  const mu = u / n
  const mv = v / n
  const saturation = Math.hypot(mu, mv)
  return {
    hueDeg: Math.round(((Math.atan2(mv, mu) * 180) / Math.PI + 360) % 360),
    saturation,
    clip: Math.min(Math.max(saturation / 2, MIN_CLIP), MAX_CLIP),
  }
}
