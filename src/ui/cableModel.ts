import { rngFor } from '../core/rng'
import {
  ACTIVE_START,
  ACTIVE_TOP,
  ACTIVE_WIDTH,
  BURST_LEN,
  BURST_START,
  IRE_BLACK,
  IRE_BLANK,
  IRE_VIDEO_RANGE,
  LINES,
  SAMPLES_PER_LINE,
  SYNC_LEN,
  usToSamples,
} from '../core/signal/constants'
import {
  CIPHER_AXIS_IRE,
  CIPHER_DATA_IRE,
  CIPHER_GAIN,
  CIPHER_PORCH_BIAS_IRE,
  HBI_DATA_CELL,
  SIGMA_CLOCK_CELLS,
  SIGMA_DATA_CELLS,
  SIGMA_DATA_IRE,
  SIGMA_PORCH_BIAS_IRE,
} from '../core/signal/datasync'
import { POT_LOAD_OHMS } from '../core/signal/pot'
import {
  SERIES_CAP_LOAD,
  SERIES_CAP_REACH,
  seriesCapHold,
} from '../core/signal/seriescap'
import { OTHER_BAR_US, TEST_LINE, testLine } from './testLine'

const BAND_ROWS = 12
const STRIPE_ROWS = 6
const ECHO_SAMPLES = 5
const SEED = 0xca81e

export interface Cable {
  polarityFlip: number
  termination: number
  chromaPinOnly: number
  seriesCapMHz: number
  scramble: number
  scrambleMode: number
}

export interface Band {
  row: number
  rows: number
}

const inBurst = (s: number) => s >= BURST_START && s < BURST_START + BURST_LEN
export const inPicture = (s: number) =>
  s >= ACTIVE_START && s < ACTIVE_START + ACTIVE_WIDTH

// The carrier scrambler's gate, from 2.44 us before the sync edge to 10.56 us
// after it. A tri-mode line is drawn at its deepest step, and a keyed SSAVI
// line suppressed and inverted.
export const inCarrierGate = (s: number) =>
  s < Math.round(usToSamples(10.56)) ||
  s >= SAMPLES_PER_LINE - Math.round(usToSamples(2.44))

// The sine-wave scrambler's shape: 1 on the sync tip, 0 mid-line.
const towardTip = (s: number) =>
  0.5 + 0.5 * Math.cos((2 * Math.PI * (s - SYNC_LEN / 2)) / SAMPLES_PER_LINE)

// The program bus's own numbers for the two systems that send data in place of
// sync. The data is drawn as a fixed word after Sigma's clock byte, at the
// middle of Sigma's level swing, and a Sigma line is drawn inverted.
const OAK_SIGMA = 7
const VIDEOCIPHER = 8
const dataBit = (cell: number) => (Math.imul(cell + 1, 0x9e3779b1) >>> 16) & 1

const dataSynced = (v: number, s: number, cipher: boolean, depth: number) => {
  const from = cipher ? ACTIVE_START + ACTIVE_WIDTH : 0
  const length = cipher
    ? SAMPLES_PER_LINE - from + SYNC_LEN
    : Math.floor(SIGMA_DATA_CELLS * HBI_DATA_CELL)
  const into = (s + SAMPLES_PER_LINE - from) % SAMPLES_PER_LINE
  const cell = Math.floor(into / HBI_DATA_CELL)
  const bit = !cipher && cell < SIGMA_CLOCK_CELLS ? cell & 1 : dataBit(cell)
  const high = cipher ? CIPHER_DATA_IRE : SIGMA_DATA_IRE
  const bias = cipher ? CIPHER_PORCH_BIAS_IRE : SIGMA_PORCH_BIAS_IRE
  const negative = cipher
    ? v + (CIPHER_AXIS_IRE - CIPHER_GAIN * (v - CIPHER_AXIS_IRE) - v) * depth
    : 2 * IRE_BLACK + IRE_VIDEO_RANGE - v
  return into < length
    ? v + (high * bit - v) * depth
    : s < ACTIVE_START
      ? Math.max(v, v + (IRE_BLANK - v) * depth) + bias * depth
      : inPicture(s)
        ? negative
        : v
}

// The carrier map is channel.wgsl's, sync -40 to white 100 onto 1 to 0.125.
export const carrierScaled = (ire: number, db: number) => {
  const carrier = Math.max(1 - 0.00625 * (ire + 40), 0)
  return (1 - 10 ** (-db / 20) * carrier) / 0.00625 - 40
}

const pinned = (v: number, chroma: number, pin: number) =>
  (v - chroma) * (1 - Math.max(pin, 0)) + chroma * (1 + Math.min(pin, 0))

// feed_cable.wgsl's leadAt, with the line before this one taken as the same line.
const throughCap = (line: readonly number[], cornerMHz: number) => {
  const hold = seriesCapHold(cornerMHz)
  const first = (0.5 * (1 - hold)) / (1 - hold ** SERIES_CAP_REACH)
  const at = (i: number) => line[(i + line.length) % line.length]!
  return hold > 0
    ? line.map((v, s) => {
        let charge = 0
        let weight = first
        for (let k = 0; k < SERIES_CAP_REACH; k++) {
          charge += weight * (at(s - k) + at(s - k - 2))
          weight *= hold
        }
        return SERIES_CAP_LOAD * (v - charge)
      })
    : [...line]
}

// An even line through the cable stages, in the shaders' order. A feed's lead
// comes first, with its series capacitor (feed_cable.wgsl). The program bus's chroma
// pin and head-end scrambler are channel.wgsl's, and the polarity swap and the
// termination are cable.wgsl's. The echo is the line the cable carries, five
// samples back.
export function cableLine(c: Cable, line = TEST_LINE): number[] {
  const flip = 1 - 2 * c.polarityFlip
  const load = c.seriesCapMHz > 0 ? SERIES_CAP_LOAD : 1
  const carried = throughCap(line, c.seriesCapMHz).map((v, s) => {
    const chroma = inBurst(s) ? load * (line[s]! - IRE_BLANK) : 0
    let out = pinned(v, chroma, c.chromaPinOnly)
    if (c.scramble > 0) {
      const system = Math.round(c.scrambleMode)
      if (system === 3 || system === 4) {
        if (inCarrierGate(s)) out = carrierScaled(out, 10 * c.scramble)
      } else if (system === 5) {
        out = carrierScaled(out, 6.5 * c.scramble * towardTip(s))
      } else if (system === OAK_SIGMA || system === VIDEOCIPHER) {
        out = dataSynced(out, s, system === VIDEOCIPHER, c.scramble)
      } else {
        if (s < SYNC_LEN) out += (IRE_BLANK - out) * c.scramble
        if ((system === 2 || system === 6) && inPicture(s)) {
          out = 2 * IRE_BLACK + IRE_VIDEO_RANGE - out
        }
      }
    }
    return out * flip
  })
  return carried.map(
    (v, s) =>
      v * 2 ** c.termination +
      Math.max(c.termination, 0) *
        0.6 *
        (carried[Math.max(s - ECHO_SAMPLES, 0)] ?? 0),
  )
}

const bands = (chance: number, seed: number): Band[] => {
  const rand = rngFor(seed)
  const out: Band[] = []
  for (let row = 0; row < LINES; row += BAND_ROWS) {
    if (rand() < openChance(chance)) out.push({ row, rows: BAND_ROWS })
  }
  return out
}

export function contactBands(amount: number, mode: number) {
  return {
    pin: mode < 0.5 || mode > 1.5 ? bands(amount, SEED) : [],
    shield: mode > 0.5 && mode < 2.5 ? bands(amount, SEED ^ 0x5eed) : [],
  }
}

export function stripeBands(degrees: number): Band[] {
  if (degrees === 0) return []
  const out: Band[] = []
  for (let row = ACTIVE_TOP; row < LINES; row += 4 * STRIPE_ROWS) {
    out.push({ row, rows: 2 * STRIPE_ROWS })
  }
  return out
}

export const GUARD_ROWS: Band = { row: 12, rows: 8 }

export const humColumn = (ire: number, points = 64): number[] =>
  Array.from(
    { length: points },
    (_, i) => ire * Math.sin((2 * Math.PI * i) / (points - 1)),
  )

export interface Lead {
  swapped: boolean
  potOhms: number
  loose: number
}

// The chance that a loose contact opens on a band of lines (connectorAt in
// prelude.ts).
const openChance = (loose: number) => loose * 0.5

// connectorAt's centre pin, averaged over a frame. A band that lets go keeps a
// tenth of the signal and sits lower. Its snow, and the hum a lifted shield
// adds to other bands, average to nothing.
const throughClip = (v: number, loose: number) =>
  v + (0.1 * v - 35 * loose - v) * openChance(loose)

const throughLead = (v: number, { swapped, potOhms, loose }: Lead) =>
  ((swapped ? -1 : 1) * throughClip(v, loose) * POT_LOAD_OHMS) /
  (POT_LOAD_OHMS + potOhms)

// Two decks' lines added at the mixer's bus, as they would sit if the decks
// were locked and each held a bar of its own. A swapped lead negates its whole
// line, sync included, a pot divides the line against the terminator, and a
// loose clip loses it on some bands.
export const summedLines = (a: Lead, b: Lead): number[] => {
  const other = testLine(OTHER_BAR_US)
  return TEST_LINE.map((v, s) => throughLead(v, a) + throughLead(other[s]!, b))
}
