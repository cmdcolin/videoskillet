import type { Rand } from '../core/rng'

// Lines and samples one field puts on the glass. The sheet is half as large
// again each way, so it can be thrown to a new place for every field.
const FIELD_W = 640
const FIELD_H = 240
export const SHEET = 1.5
export const SHEET_W = FIELD_W * SHEET
export const SHEET_H = FIELD_H * SHEET

const LEVEL = 0.29
const FLOOR = 0.03
const LINE_GAIN = 0.08
// How much of the last sample each filter keeps. The set passes far less colour
// bandwidth than brightness, so colour smears into longer dashes.
const LUMA_KEEP = 0.35
const CHROMA_KEEP = 0.9
const BLUE = 0.17
const RED = 0.1

const DEVIATES = 4096

// Static from an untuned set, by the model of `snowSource` in the engine's
// prelude. The tuner detects the size of a noise wave with two parts, so the
// picture is hard white specks over a dark floor. Its gain wanders from line to
// line, and the colour decoder finds a hue in the noise.
export function paintStatic(px: Uint8ClampedArray, rand: Rand = Math.random) {
  const deviates = Float32Array.from(
    { length: DEVIATES },
    () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()),
  )
  const gauss = () => deviates[Math.floor(rand() * DEVIATES)]!
  // Scales what goes into each filter so that what comes out has unit power.
  const lumaIn = Math.sqrt(1 - LUMA_KEEP ** 2)
  const chromaIn = Math.sqrt(1 - CHROMA_KEEP ** 2)
  let i = gauss()
  let q = gauss()
  let u = gauss()
  let v = gauss()
  let last = 1
  let older = 1
  for (let y = 0, at = 0; y < SHEET_H; y++) {
    const gain = LEVEL * Math.max(0, 1 + LINE_GAIN * gauss())
    for (let x = 0; x < SHEET_W; x++, at += 4) {
      // One roll picks two deviates, since rolling is most of the cost.
      const a = rand() * DEVIATES
      const b = rand() * DEVIATES
      i = LUMA_KEEP * i + lumaIn * deviates[Math.floor(a)]!
      q = LUMA_KEEP * q + lumaIn * deviates[Math.floor(b)]!
      u = CHROMA_KEEP * u + chromaIn * deviates[Math.floor((a % 1) * DEVIATES)]!
      v = CHROMA_KEEP * v + chromaIn * deviates[Math.floor((b % 1) * DEVIATES)]!
      const size = Math.sqrt(i * i + q * q)
      const luma = FLOOR + gain * (0.25 * size + 0.5 * last + 0.25 * older)
      older = last
      last = size
      const blue = BLUE * u
      const red = RED * v
      px[at] = 255 * (luma + red)
      px[at + 1] = 255 * (luma - 0.51 * red - 0.19 * blue)
      px[at + 2] = 255 * (luma + blue)
      px[at + 3] = 255
    }
  }
}

const FIELDS = 120
const FIELD_MS = 1000 / 60

// Throws the sheet to a new place for every field. The compositor plays it, so
// the static keeps moving while the engine's start holds up the page.
export const throwSheet = (sheet: HTMLElement, rand: Rand = Math.random) => {
  const spare = SHEET_H - FIELD_H
  const places = Array.from({ length: FIELDS + 1 }, () => {
    const x = rand() * (1 - 1 / SHEET) * 100
    const y = (Math.floor(rand() * (spare + 1)) / SHEET_H) * 100
    return { transform: `translate(-${x}%, -${y}%)`, easing: 'step-end' }
  })
  return sheet.animate(places, {
    duration: FIELDS * FIELD_MS,
    iterations: Infinity,
  })
}
