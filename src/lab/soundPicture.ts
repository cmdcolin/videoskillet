// A picture as an ordinary stereo sound, and the small set that draws it again.
//
// The left side carries the picture's brightness a line at a time, as composite
// video does: a dip for sync, black, then the line from left to right. The right
// side carries the colour, red less brightness on one line and blue less
// brightness on the next, with a step up or down ahead of each to say which. The
// sound has room for a few thousand picture elements a frame and a few frames a
// second. The line rate is the note it hums.
//
// Whatever the sound goes through on the way shows in the picture. The set takes
// its timing from the sync dips alone, so a sound that has lost them rolls and
// tears until they come back.

import { clamp, clamp01 } from '../core/math'

export interface Format {
  // Samples in a line: the sync dip, black, then the picture.
  line: number
  sync: number
  porch: number
  // Picture elements across, and lines down the frame. The field sync comes
  // ahead of the first line.
  wide: number
  high: number
}

const LINE_HZ = 500
const SYNC = 0.055
const PORCH = 0.045
const HIGH = 66
// A picture that stands still can take its time: lines three times as long and
// nearly four times as many come to a second and a half a frame.
const STILL_LINE_HZ = 150
const STILL_HIGH = 240
// A picture that feeds on itself goes round four or five times a second. One that
// turned over on every lap would flash at half that, and three flashes a second
// is the most that is safe to watch.
const FED_LINE_HZ = 400
const FED_HIGH = 88
// The field sync's lines. An even number of lines in all keeps the two colours
// taking turns from one frame to the next.
const FIELD_LINES = 2

const formatOf = (sampleRate: number, lineHz: number, high: number): Format => {
  const line = Math.round(sampleRate / lineHz)
  const sync = Math.round(line * SYNC)
  const porch = Math.round(line * PORCH)
  return { line, sync, porch, wide: line - sync - porch, high }
}

export const formatAt = (sampleRate: number) =>
  formatOf(sampleRate, LINE_HZ, HIGH)

export const stillAt = (sampleRate: number) =>
  formatOf(sampleRate, STILL_LINE_HZ, STILL_HIGH)

export const fedAt = (sampleRate: number) =>
  formatOf(sampleRate, FED_LINE_HZ, FED_HIGH)

export const samplesIn = ({ line, high }: Format) => line * (high + FIELD_LINES)

// The levels on the wire. White stays under the point where the board's output
// starts to round peaks off.
const TIP = -0.5
const BLACK = -0.3
const WHITE = 0.5
const COLOUR = 0.5
// The step ahead of a line on the right side, up for red and down for blue.
const MARK = 0.25

// The part of a field sync line that is up, so the next line has a dip of its
// own to start it.
const SERRATION = 0.12

// Red less brightness and blue less brightness, scaled to fill the wire.
const RED = 0.7
const BLUE = 0.89

// For a receiver that is told where it is in the picture.
export const LEVELS = { black: BLACK, white: WHITE, mark: MARK }
export const RED_SCALE = RED / COLOUR
export const BLUE_SCALE = BLUE / COLOUR

// Writes one frame of the sound from `rgba`, which is `wide` by `high`.
export function writeSound(
  { line, sync, porch, wide, high }: Format,
  rgba: Uint8ClampedArray,
  l: Float32Array,
  r: Float32Array,
) {
  const field = line - Math.round(line * SERRATION)
  const from = sync + porch
  for (let y = 0; y < FIELD_LINES; y++)
    for (let k = 0; k < line; k++) {
      l[y * line + k] = k < field ? TIP : BLACK
      r[y * line + k] = k >= from ? 0 : y % 2 === 0 ? MARK : -MARK
    }
  for (let y = 0; y < high; y++) {
    const at = (y + FIELD_LINES) * line
    for (let k = 0; k < from; k++) {
      l[at + k] = k < sync ? TIP : BLACK
      r[at + k] = y % 2 === 0 ? MARK : -MARK
    }
    for (let x = 0; x < wide; x++) {
      const px = (y * wide + x) * 4
      const red = rgba[px]! / 255
      const green = rgba[px + 1]! / 255
      const blue = rgba[px + 2]! / 255
      const bright = 0.299 * red + 0.587 * green + 0.114 * blue
      l[at + from + x] = BLACK + (WHITE - BLACK) * bright
      r[at + from + x] =
        COLOUR * (y % 2 === 0 ? (red - bright) / RED : (blue - bright) / BLUE)
    }
  }
}

// The separator holds on to the lowest and the highest levels it has met, and
// lets go of them over this many lines. In lock it slices half way from the
// lowest up to black. Out of lock it cannot tell where black is, so it slices
// this far up from the lowest to the highest.
const RECALL_LINES = 40
const BLIND_SLICE = 0.1
// The share of a sync dip's length that counts as one. A field sync is a run of
// dips that fills a counter to this share of a line, and the counter empties
// this many times faster than it fills, so an echo in the middle of one does not
// hide it.
const LONG_ENOUGH = 0.6
const FIELD = 0.5
const DRAINS = 3

// The line oscillator is pulled by this share of how far off it was at each
// dip. In lock it listens only near where it expects one, and after this many
// lines with none there it listens everywhere.
const PULL = 0.18
const NEAR = 0.09
const PATIENCE = 8

// Left alone, the field oscillator runs slow by this share of a frame, and a
// field sync ends its run early once it is this far down the frame. A frame out
// of place rolls until the sync comes round to where it can.
const SLOW = 0.09
const LISTENS = 0.86

// How much of each line's own black the clamp takes, and how quickly the set
// changes its mind about which lines are red.
const CLAMP = 0.4
const MARK_TURN = 0.15

// The gain follows the depth of the sync dips over about this many lines.
const GAIN_LINES = 300
const LEAST_GAIN = 0.6
const MOST_GAIN = 3

export interface Receiver {
  // Draws a stretch of sound, and says how many lines it finished.
  take: (l: Float32Array, r: Float32Array) => number
  // The picture, `wide` by `high`.
  readonly rgba: Uint8Array<ArrayBuffer>
  // Whether the sync dips are where the set expects them.
  locked: () => boolean
}

export function createReceiver(format: Format): Receiver {
  const { line, sync, porch, wide, high } = format
  const from = sync + porch
  const rgba = new Uint8Array(wide * high * 4).fill(255)
  for (let i = 0; i < rgba.length; i++) if (i % 4 !== 3) rgba[i] = 0

  // Where the beam is: samples into the line, and lines down from the top of
  // the frame. The field sync is above it.
  let phase = 0
  let row = -FIELD_LINES
  // The separator.
  let tip = TIP
  let top = WHITE
  let dip = 0
  let dipAt = 0
  let missed = PATIENCE
  let field = 0
  let fielded = false
  // The clamp and the gain.
  let black = BLACK
  let grey = 0
  let porchL = 0
  let porchR = 0
  let blacks = 0
  let marks = 0
  let bottom = TIP
  let depth = BLACK - TIP
  // Which of every two lines is red: `redOn` leans above zero for the odd ones.
  let odd = false
  let mark = 0
  let redOn = -1
  // The line being drawn, and the colour of the one above it.
  const bright = new Float32Array(wide)
  const tint = new Float32Array(wide)
  const above = new Float32Array(wide)

  const locked = () => missed < PATIENCE

  const draw = () => {
    if (row < 0 || row >= high) return
    const gain =
      clamp((BLACK - TIP) / Math.max(depth, 1e-3), LEAST_GAIN, MOST_GAIN) /
      (WHITE - BLACK)
    const tinting = (gain * (WHITE - BLACK)) / COLOUR
    const isRed = redOn > 0 === odd
    const reds = isRed ? tint : above
    const blues = isRed ? above : tint
    for (let x = 0; x < wide; x++) {
      const y = (bright[x]! - black) * gain
      const red = y + (reds[x]! - grey) * tinting * RED
      const blue = y + (blues[x]! - grey) * tinting * BLUE
      const green = (y - 0.299 * red - 0.114 * blue) / 0.587
      const px = (row * wide + x) * 4
      rgba[px] = 255 * clamp01(red)
      rgba[px + 1] = 255 * clamp01(green)
      rgba[px + 2] = 255 * clamp01(blue)
    }
    above.set(tint)
  }

  const endLine = () => {
    draw()
    if (blacks > 0) black += CLAMP * (porchL / blacks - black)
    if (marks > 0) {
      const now = porchR / marks
      const step = Math.sign(now - mark)
      redOn += MARK_TURN * ((odd ? step : -step) - redOn)
      grey += CLAMP * ((now + mark) / 2 - grey)
      mark = now
    }
    porchL = 0
    porchR = 0
    blacks = 0
    marks = 0
    if (locked()) depth += (Math.max(black - bottom, 0) - depth) / GAIN_LINES
    missed++
    odd = !odd
    row++
    if (row >= high * (1 + SLOW)) row = -FIELD_LINES
  }

  // A dip that started `ago` samples back and has lasted long enough to be one.
  const pull = (ago: number) => {
    const at = phase - ago
    const off = at > line / 2 ? at - line : at < -line / 2 ? at + line : at
    if (Math.abs(off) <= line * NEAR) missed = 0
    else if (locked()) return
    phase -= PULL * off
  }

  // Partway through the field sync's first line.
  const fieldSync = () => {
    if (row >= high * LISTENS || row <= 0) row = -FIELD_LINES
  }

  const take = (l: Float32Array, r: Float32Array) => {
    const recall = 1 / (RECALL_LINES * line)
    let lines = 0
    for (let i = 0; i < l.length; i++) {
      const v = l[i]!
      const u = r[i]!
      const span = top - tip
      tip = v < tip ? v : tip + span * recall
      top = v > top ? v : top - span * recall
      if (v < tip + (locked() ? (black - tip) / 2 : span * BLIND_SLICE)) {
        if (dip === 0) dipAt = 0
        dip++
        if (dip === Math.ceil(sync * LONG_ENOUGH)) pull(dipAt)
        if (field < line * FIELD) field++
        else if (!fielded) {
          fielded = true
          fieldSync()
        }
      } else {
        dip = 0
        field = Math.max(field - DRAINS, 0)
        if (field === 0) fielded = false
      }
      dipAt++

      const x = Math.round(phase)
      if (x >= from) {
        if (x < line) {
          bright[x - from] = v
          tint[x - from] = u
        }
      } else if (x > sync) {
        if (marks === 0) bottom = tip
        porchR += u
        marks++
        // The field sync is down here, so it has no black to show.
        if (v > tip + span * BLIND_SLICE) {
          porchL += v
          blacks++
        }
      }
      phase++
      if (phase >= line - 0.5) {
        phase -= line
        endLine()
        lines++
      }
    }
    return lines
  }

  return { take, rgba, locked }
}
