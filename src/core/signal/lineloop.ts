// A one-line colour delay patched back into itself. The shaders are
// line_loop_in.wgsl, line_loop.wgsl and line_loop_out.wgsl.
//
// A deck's colour noise reducer adds each line's chroma to the line before it
// through a glass delay line 63.5 us long. Subcarrier turns 227.5 times in a
// line, so the adder inverts what comes out of the glass to put it back in
// phase. Returning the adder's output to the glass makes every line carry some
// of all the lines above it.

import { SAMPLE_RATE, SAMPLES_PER_LINE } from './constants'

// The loop holds colour as one U and V a subcarrier cycle, so a trim of the
// delay is a rotation of the pair and a small sideways step.
export const LINE_CELLS = Math.ceil(SAMPLES_PER_LINE / 4)
// Where the loop's amplifier runs out, IRE of chroma. Full red is 58.
export const LINE_LOOP_RAIL = 45
// How much of its two neighbours each cell takes on a lap, for the bandwidth of
// the glass.
export const LINE_LOOP_SPREAD = 0.06

const nsToSamples = (ns: number) => ns * 1e-9 * SAMPLE_RATE

export const lineLoopValues = (k: {
  gain: number
  feed: number
  delayNs: number
  driftNs: number
}) => ({
  lineLoopGain: k.gain,
  lineLoopFeed: k.feed,
  lineLoopDelay: nsToSamples(k.delayNs),
  lineLoopDrift: nsToSamples(k.driftNs),
})
