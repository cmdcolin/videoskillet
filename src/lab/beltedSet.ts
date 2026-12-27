// A set whose beam runs off a turntable by a belt. John Logie Baird cut
// television to gramophone records in 1927, and the scanner that played them ran
// off the turntable's own shaft.
//
// The beam goes where the needle is, so a record dragged back draws the picture
// back, and one held still holds the picture. The belt gives, so a record that
// is grabbed or let go leaves the beam off its line for a moment, and the picture
// bends until the beam has caught up.

import { clamp, clamp01 } from '../core/math'
import { BLUE_SCALE, LEVELS, RED_SCALE, samplesIn } from './soundPicture'

import type { Format } from './soundPicture'

// The belt as a spring: how many times a second it would swing, and how soon it
// settles. Under 0.7 it overshoots.
const TIGHT_HZ = 30
const DAMPING = 0.35

// How quickly the set takes the black and the grey of each line for its own. It
// trusts them once the beam has been on its line for the length of one, because
// off it they are part of the picture.
const BLACK_PULL = 0.08
const GREY_PULL = 0.01
// How far off the needle the beam may be and still be on its line, in samples.
const ON_LINE = 1
// How far from the level it was sent at the set lets black go. Further than this
// is a mistake, and would leave the screen dark or white.
const BLACK_ROOM = 0.25

// The longest gap in a line that the beam draws across, in picture elements. A
// fast record skips some.
const LONGEST_GAP = 24

export interface BeltedSet {
  // Draws a stretch of sound. `travel` is how far the record had gone, in
  // samples, at even steps through it from the start to the end.
  take: (l: Float32Array, r: Float32Array, travel: Float64Array) => void
  // How tight the belt is, in swings a second.
  tighten: (hz: number) => void
  // The picture, `wide` by `high`.
  readonly rgba: Uint8Array<ArrayBuffer>
}

export function createBeltedSet(format: Format, rate: number): BeltedSet {
  const { line, sync, porch, wide, high } = format
  const from = sync + porch
  const frame = samplesIn(format)
  const field = frame / line - high
  const rgba = new Uint8Array(wide * high * 4).fill(255)
  for (let i = 0; i < rgba.length; i++) if (i % 4 !== 3) rgba[i] = 0
  // The colour side of the sound at each picture element, which carries red on
  // one line and blue on the next.
  const tints = new Float32Array(wide * high)

  const springOf = (hz: number) => (2 * Math.PI * hz) / rate
  let spring = springOf(TIGHT_HZ)
  let beam: number | null = null
  let speed = 1
  let black: number = LEVELS.black
  let grey = 0
  let settled = 0
  let lastRow = -1
  let lastCol = 0

  const paint = (row: number, col: number, v: number, u: number) => {
    const i = row * wide + col
    const own = u - grey
    tints[i] = own
    // The other colour is on the line drawn last, which is the one below while
    // the record goes back.
    const above = row === high - 1 || (speed > 0 && row > 0)
    const next = tints[above ? i - wide : i + wide]!
    const y = (v - black) / (LEVELS.white - LEVELS.black)
    const red = y + (row % 2 === 0 ? own : next) * RED_SCALE
    const blue = y + (row % 2 === 0 ? next : own) * BLUE_SCALE
    rgba[i * 4] = 255 * clamp01(red)
    rgba[i * 4 + 1] = 255 * clamp01((y - 0.299 * red - 0.114 * blue) / 0.587)
    rgba[i * 4 + 2] = 255 * clamp01(blue)
  }

  const take = (l: Float32Array, r: Float32Array, travel: Float64Array) => {
    const steps = travel.length - 1
    const each = l.length / steps
    let at = beam ?? travel[0]!
    for (let i = 0; i < l.length; i++) {
      const step = Math.floor(i / each)
      const needle =
        travel[step]! +
        ((travel[step + 1]! - travel[step]!) * (i - step * each)) / each
      const off = needle - at
      const down = ((at % frame) + frame) % frame
      speed += spring * spring * off
      at += speed + 2 * DAMPING * spring * off
      const row = Math.floor(down / line) - field
      const x = Math.floor(down % line)
      settled = Math.abs(off) < ON_LINE ? settled + 1 : 0
      if (row >= 0 && x > sync && x < from - 1 && settled > line) {
        const mark = row % 2 === 0 ? LEVELS.mark : -LEVELS.mark
        black = clamp(
          black + BLACK_PULL * (l[i]! - black),
          LEVELS.black - BLACK_ROOM,
          LEVELS.black + BLACK_ROOM,
        )
        grey += GREY_PULL * (r[i]! - mark - grey)
      }
      if (row < 0 || x < from) continue
      const col = x - from
      const gap = row === lastRow ? col - lastCol : 0
      if (Math.abs(gap) > 1 && Math.abs(gap) <= LONGEST_GAP)
        for (let c = lastCol; c !== col; c += Math.sign(gap))
          paint(row, c, l[i]!, r[i]!)
      paint(row, col, l[i]!, r[i]!)
      lastRow = row
      lastCol = col
    }
    beam = at
  }

  return {
    take,
    rgba,
    tighten: hz => {
      spring = springOf(hz)
    },
  }
}
