// A picture playing as sound, as a scope shows it. It takes the same lines of
// the picture each time they come round, so a still picture gives a still wave.

import { clamp, clamp01 } from '../core/math'
import { samplesIn } from './soundPicture'

import type { Format } from './soundPicture'

const LINES = 2

// The box the wave is drawn in, and the level at its top edge.
export const SCOPE = { wide: 240, high: 56 }
const TOP = 0.7

// The levels `soundPicture.ts` sends a sync dip, black and white at.
const TIP = -0.5
const BLACK = -0.3
const WHITE = 0.5

const meanOf = (wave: Float32Array) =>
  wave.reduce((sum, v) => sum + v, 0) / wave.length

// Where in the first line of `wave` the sync dip starts: the stretch as long as
// one that lies lowest.
const dipIn = (wave: Float32Array, { line, sync }: Format) => {
  let sum = 0
  let lowest = Infinity
  let at = 0
  for (let i = 0; i < line + sync - 1; i++) {
    sum += wave[i]!
    if (i >= sync) sum -= wave[i - sync]!
    if (i >= sync - 1 && sum < lowest) {
      lowest = sum
      at = i - sync + 1
    }
  }
  return at
}

// Takes the left side of the sound from the top of a frame on, a piece at a
// time. It gives the lines from the middle of the picture when they are in, and
// null in between. A brake or a stutter leaves it on other lines, and where
// those are the field sync, which has no picture in it, it goes on to the next.
export const createTrace = (format: Format) => {
  const { line, high } = format
  const frame = samplesIn(format)
  const middle = frame - line * Math.ceil(high / 2)
  // A line more than it gives, to find a dip in.
  const cut = new Float32Array((LINES + 1) * line)
  let at = 0
  return (l: Float32Array) => {
    let wave: Float32Array | null = null
    for (const v of l) {
      const i = at - middle
      if (i >= 0 && i < cut.length) cut[i] = v
      if (i === cut.length - 1) {
        const from = dipIn(cut, format)
        const lines = cut.subarray(from, from + LINES * line)
        if (meanOf(lines) > (TIP + BLACK) / 2) wave = lines
        else at = middle - 1
      }
      at = (at + 1) % frame
    }
    return wave
  }
}

// The wave as the path of an SVG in the scope's box.
export const pathOf = (wave: Float32Array) => {
  const { wide, high } = SCOPE
  const points = Array.from(wave, (v, i) => {
    const x = (i / (wave.length - 1)) * wide
    const y = (high / 2) * (1 - clamp(v / TOP, -1, 1))
    return `${x.toFixed(1)} ${y.toFixed(1)}`
  })
  return `M${points.join('L')}`
}

// The same wave as the set takes it: a grey pixel for each sample.
export const greysOf = (wave: Float32Array) => {
  const rgba = new Uint8ClampedArray(wave.length * 4)
  wave.forEach((v, i) => {
    const grey = 255 * clamp01((v - BLACK) / (WHITE - BLACK))
    rgba.set([grey, grey, grey, 255], i * 4)
  })
  return rgba
}
