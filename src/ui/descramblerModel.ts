import {
  IRE_BLACK,
  IRE_SYNC,
  IRE_VIDEO_RANGE,
  SAMPLES_PER_LINE,
  SYNC_LEN,
  usToSamples,
} from '../core/signal/constants'
import { keyMiss } from '../core/signal/keyreceiver'
import {
  cableLine,
  carrierScaled,
  inCarrierGate,
  inPicture,
} from './cableModel'
import { testLine } from './testLine'

export interface Descrambler {
  scramble: number
  scrambleMode: number
  decoderDb: number
  decoderSkewUs: number
  decoderInvert: number
  decoderKeyKHz: number
}

const SSAVI = 2
const KEYED_SSAVI = 6

/** The white bar on the plotted line, inside the window the plot shows. */
export const BAR_US = [14, 20] as const

const LINE = testLine(BAR_US)

export const carrierSystem = (mode: number) => {
  const system = Math.round(mode)
  return system === 3 || system === 4
}

const basebandSystem = (mode: number) => {
  const system = Math.round(mode)
  return system <= SSAVI || system === KEYED_SSAVI
}

/** The share of the key's pulses the box hears. */
export const keyHeard = (d: Descrambler) => 1 - keyMiss(d.decoderKeyKHz)

/** Where the box's gate opens and closes against the sync edge, in µs. */
export function gateSpanUs(d: Descrambler): readonly [number, number] {
  const from = carrierSystem(d.scrambleMode) ? -2.44 : 0
  const to = carrierSystem(d.scrambleMode) ? 10.56 : 4.7
  return [from + d.decoderSkewUs, to + d.decoderSkewUs]
}

const skewSamples = (d: Descrambler) => Math.round(usToSamples(d.decoderSkewUs))

// One picture line through the head-end and then the box, as channel.wgsl
// runs it on a line whose key pulse the box heard: a black picture crossed by
// a white bar. A keyed SSAVI line is drawn the way the cable plot draws it,
// suppressed and inverted, and a box with no key leaves the line as it came.
export function descrambledLine(d: Descrambler): number[] {
  const sent = cableLine(
    {
      polarityFlip: 0,
      termination: 0,
      chromaPinOnly: 0,
      seriesCapMHz: 0,
      scramble: d.scramble,
      scrambleMode: d.scrambleMode,
    },
    LINE,
  )
  if (d.decoderDb <= 0 || d.scramble <= 0 || keyHeard(d) <= 0) return sent
  const skew = skewSamples(d)
  const carrier = carrierSystem(d.scrambleMode)
  const baseband = basebandSystem(d.scrambleMode)
  const restoreDb = Math.min(10 * d.scramble, d.decoderDb)
  return sent.map((v, s) => {
    const gateS = (s - skew + SAMPLES_PER_LINE) % SAMPLES_PER_LINE
    let out = v
    if (carrier && inCarrierGate(gateS)) out = carrierScaled(out, -restoreDb)
    if (baseband && gateS < SYNC_LEN) out = IRE_SYNC
    if (d.decoderInvert > 0.5 && inPicture(s)) {
      out = 2 * IRE_BLACK + IRE_VIDEO_RANGE - out
    }
    return out
  })
}

/** Whether every setting on the box matches the system it is on. */
export function decodes(d: Descrambler) {
  const wantsInvert =
    Math.round(d.scrambleMode) === SSAVI ||
    Math.round(d.scrambleMode) === KEYED_SSAVI
  return (
    d.decoderDb > 0 &&
    keyHeard(d) >= 1 &&
    Math.abs(d.decoderSkewUs) < 0.5 &&
    d.decoderInvert > 0.5 === wantsInvert
  )
}
