// What a stretch of picture did, in numbers: how bright, how much colour, how
// much it moved, and whether it moved on the beat. An agent that cannot judge a
// screenshot, or cannot tell motion from one, reads this instead.
//
// Pure: `measure.ts` takes the frames off the engine.

export const CELLS_X = 32
export const CELLS_Y = 20

// One frame as the mean colour of a coarse grid of cells, 0 to 1. Averaging a
// cell takes most of the grain out, so grain alone does not read as motion.
export function cellsOf(
  rgba: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const out = new Float32Array(CELLS_X * CELLS_Y * 3)
  const counts = new Uint32Array(CELLS_X * CELLS_Y)
  for (let y = 0; y < height; y += 2) {
    const row = Math.floor((y * CELLS_Y) / height) * CELLS_X
    for (let x = 0; x < width; x += 2) {
      const cell = row + Math.floor((x * CELLS_X) / width)
      const at = (y * width + x) * 4
      out[cell * 3]! += rgba[at]!
      out[cell * 3 + 1]! += rgba[at + 1]!
      out[cell * 3 + 2]! += rgba[at + 2]!
      counts[cell]!++
    }
  }
  for (let i = 0; i < out.length; i++)
    out[i]! /= Math.max(1, counts[Math.floor(i / 3)]!) * 255
  return out
}

export interface Sample {
  // Milliseconds.
  at: number
  cells: Float32Array
  // The sound's onset envelope when the frame was drawn, 1 on a hit.
  hit: number
}

export interface BeatReading {
  hits: number
  // The hits on which the picture jumped more than it does between hits.
  landed: number
  // How far the picture jumps on a hit against between hits. 1 is no more.
  ratio: number
}

export interface PictureReading {
  seconds: number
  // Frames measured, and how many a second that is. A hidden tab or a machine
  // that is behind gives few.
  frames: number
  fps: number
  // 0 to 1.
  brightness: number
  contrast: number
  colour: number
  motion: number
  // Null when fewer than four hits were heard, or the frames came too slowly to
  // see one land.
  beat: BeatReading | null
  // The same in a sentence.
  says: string
}

// Below these the picture reads as black, flat, grey or still. The clean
// bundled test clip measures 0.4 bright, 0.3 contrast and 0.5 colour.
const BLACK = 0.04
const WHITE = 0.92
const FLAT = 0.03
const GREY = 0.05
const STILL = 0.002

// A hit is the envelope climbing at least this much from one frame to the next.
const ONSET = 0.3
// How long after a hit the picture has to jump.
const WINDOW_MS = 130
const LANDED = 1.5
// A jump smaller than this does not show, whatever it is measured against.
const JUMP = 0.006
const MIN_HITS = 3
// Slower than this a hit rises and lets go between two frames, so some are
// never heard and the rest are not seen to land.
const BEAT_FPS = 20

const mean = (xs: readonly number[]) =>
  xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length

const median = (xs: readonly number[]) =>
  xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0

const changeBetween = (a: Float32Array, b: Float32Array) => {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!)
  return sum / a.length
}

export const hitTimes = (samples: readonly Sample[]): number[] =>
  samples.flatMap((s, i) =>
    i > 0 && s.hit - samples[i - 1]!.hit > ONSET ? [s.at] : [],
  )

const secondsOf = (samples: readonly Sample[]) =>
  ((samples.at(-1)?.at ?? 0) - (samples[0]?.at ?? 0)) / 1000

const rateOf = (samples: readonly Sample[]) =>
  samples.length < 2 ? 0 : (samples.length - 1) / secondsOf(samples)

export function readBeat(samples: readonly Sample[]): BeatReading | null {
  const hits = hitTimes(samples)
  // The last hit has no gap after it to measure against.
  if (hits.length - 1 < MIN_HITS) return null
  if (rateOf(samples) < BEAT_FPS) return null
  const jumps = samples.slice(1).map((s, i) => ({
    at: s.at,
    by: changeBetween(samples[i]!.cells, s.cells),
  }))
  const biggest = (from: number) =>
    Math.max(
      0,
      ...jumps
        .filter(j => j.at >= from && j.at <= from + WINDOW_MS)
        .map(j => j.by),
    )
  const pairs = hits.slice(0, -1).map((at, i) => {
    const gap = hits[i + 1]! - at
    return { on: biggest(at), off: biggest(at + gap / 2) }
  })
  const between = median(pairs.map(p => p.off))
  return {
    hits: pairs.length,
    landed: pairs.filter(p => p.on > JUMP && p.on > between * LANDED).length,
    ratio: median(pairs.map(p => p.on)) / Math.max(between, 1e-4),
  }
}

const round = (n: number, places = 3) => Number(n.toFixed(places))

const lightSaid = (r: Pick<PictureReading, 'brightness' | 'contrast'>) =>
  r.brightness < BLACK
    ? 'The picture is black.'
    : r.brightness > WHITE
      ? 'The picture is blown out to white.'
      : r.contrast < FLAT
        ? 'The picture is a flat field.'
        : null

const says = (r: Omit<PictureReading, 'says'>, heard: number) => {
  if (r.frames < 2)
    return 'No new frames were drawn: the tab is hidden or the engine is stopped.'
  // Black, white and flat leave no colour or motion to speak of.
  const light = lightSaid(r)
  if (light !== null) return light
  const beat =
    r.beat !== null
      ? r.beat.landed >= r.beat.hits * 0.75
        ? `It jumps on the beat: ${r.beat.landed} of ${r.beat.hits} hits.`
        : `It does not follow the beat: ${r.beat.landed} of ${r.beat.hits} hits moved it more than the time between them.`
      : heard === 0
        ? 'No kick was heard.'
        : r.fps < BEAT_FPS
          ? `${r.fps} frames a second are too few to judge the beat.`
          : 'Too few kicks were heard to judge the beat: measure for longer.'
  return [
    `The picture is ${r.motion < STILL ? 'still' : 'moving'}${r.colour < GREY ? ' and grey' : ''}.`,
    beat,
  ].join(' ')
}

export function readPicture(samples: readonly Sample[]): PictureReading {
  const light: number[] = []
  const spread: number[] = []
  const colour: number[] = []
  for (const { cells } of samples) {
    const lumas: number[] = []
    let chroma = 0
    for (let i = 0; i < cells.length; i += 3) {
      const [r, g, b] = [cells[i]!, cells[i + 1]!, cells[i + 2]!]
      lumas.push(0.299 * r + 0.587 * g + 0.114 * b)
      chroma += Math.max(r, g, b) - Math.min(r, g, b)
    }
    const level = mean(lumas)
    light.push(level)
    spread.push(Math.sqrt(mean(lumas.map(l => (l - level) ** 2))))
    colour.push(chroma / lumas.length)
  }
  const jumps = samples
    .slice(1)
    .map((s, i) => changeBetween(samples[i]!.cells, s.cells))
  const beat = readBeat(samples)
  const reading = {
    seconds: round(secondsOf(samples), 1),
    frames: samples.length,
    fps: round(rateOf(samples), 1),
    brightness: round(mean(light)),
    contrast: round(mean(spread)),
    colour: round(mean(colour)),
    motion: round(mean(jumps), 4),
    beat: beat === null ? null : { ...beat, ratio: round(beat.ratio, 1) },
  }
  return { ...reading, says: says(reading, hitTimes(samples).length) }
}
