// The adjacent channel's transmitter: its own sync generator and its own
// crystals, nothing about it locked to us. What the shader needs per frame is
// where that raster sits against ours (a time offset in samples, plus the
// line-rate mismatch that slants and sweeps its bars) and where the two beat
// carriers' phases have got to. The mismatch wanders instead of ticking — two
// head-end oscillators drift against each other, they do not oscillate — and
// it crosses zero, which is where the wiper bars hang, flatten, and reverse.
// Everything is a function of the frame count, so harness runs reproduce.

import { wrap } from '../math'
import { LINES, SAMPLE_RATE, SAMPLES_PER_LINE } from './constants'
import { valueNoise } from './noise'

const N = SAMPLES_PER_LINE * LINES
const TAU = 2 * Math.PI

interface RfUniforms {
  rfAdjEps: number
  rfAdjTau: number
  rfAdjPhase: number
  rfAdjPhaseS: number
  ingressCps: number
  ingressRowCyc: number
  ingressPhase: number
  ingressKey: number
  rfCoCps: number
  rfCoPhase: number
}

// What the tuner's AGC holds the detector to with a co-channel carrier `ratio`
// times ours on the air. A keyed AGC samples the carrier at the sync tips and
// averages over a field, and through a beat the sum at a tip runs between
// |1 - ratio| and 1 + ratio, so it settles on the mean of |1 + ratio e^(j th)|
// over a beat cycle: about 1 while ours is stronger and about `ratio` once
// theirs is. Dividing by it keeps the stronger carrier's tips at peak, which
// is the one level the detector's IRE scale assumes.
export function cochannelAgc(ratio: number): number {
  const steps = 64
  let sum = 0
  for (let i = 0; i < steps; i++) {
    const th = (TAU * (i + 0.5)) / steps
    sum += Math.hypot(1 + ratio * Math.cos(th), ratio * Math.sin(th))
  }
  return steps / sum
}

export class RfState {
  private tau = 0
  private phV = 0
  private phS = 0
  private phI = 0
  private phC = 0

  update(frame: number, cochannelKHz = 0, cochannelDriftKHz = 0): RfUniforms {
    const t = frame / 60
    // Their line rate off ours, as a fraction. Biased off zero — a neighbour's
    // crystal has some fixed error — with a wander wide enough to swing
    // through zero now and then. At the top of the range their blanking bar
    // slants a full screen width over the height and crosses in about a
    // second; near zero it stands almost vertical and creeps.
    const eps =
      1.6e-3 *
      (0.3 + 0.55 * valueNoise(t * 0.17, 21) + 0.15 * valueNoise(t * 0.9, 22))
    this.tau = wrap(this.tau + eps * N, N)
    // Residual carrier offsets off the exact 6.0 / 1.5 MHz beat grid: a few
    // hundred Hz of drift keeps the fine texture boiling rather than frozen.
    this.phV = wrap(this.phV + (TAU * 700 * valueNoise(t * 0.31, 23)) / 60, TAU)
    // The sound beat also carries their audio: FM at speech-ish rates, so the
    // herringbone sways with a programme nobody can hear.
    this.phS = wrap(
      this.phS +
        (TAU *
          (160 * valueNoise(t * 0.23, 24) + 45 * valueNoise(t * 2.3, 25))) /
          60,
      TAU,
    )
    // The ingress rig: a two-way radio whose carrier owes nothing to any NTSC
    // frequency. Its visible beat wanders around ~2.3 MHz — the herringbone
    // holds no fixed angle — and the operator keys the mic in stretches, so
    // the interference arrives in transmissions with real silence between,
    // not as a steady tone.
    const cps =
      0.16 + 0.045 * valueNoise(t * 0.19, 33) + 0.008 * valueNoise(t * 1.7, 34)
    this.phI = wrap(this.phI + TAU * cps * N, TAU)
    // Biased so a turned-up knob shows something within a few seconds, while
    // the slow term still drops the sum below zero for real off-air stretches.
    const key = Math.min(
      1,
      Math.max(
        0,
        0.2 + 1.5 * valueNoise(t * 0.34, 31) + 0.7 * valueNoise(t * 1.2, 32),
      ),
    )
    // The co-channel transmitter's carrier against ours. Neither is locked to
    // anything the other does, and two transmitters' crystals wander a hertz
    // or two against each other as they warm and cool. The beat runs in signal
    // time, a frame of it each frame, so its bars stand still at a whole
    // number of cycles a frame and creep up or down the picture as the wander
    // takes it off one.
    // A cheap transmitter runs on a free-running LC oscillator, and it wanders
    // kilohertz as its coil and supply warm, sag and recover. The offset then
    // swings through zero, so the bars thin out, stop, crowd back in the
    // other way and race.
    const coHz =
      cochannelKHz * 1000 +
      1.2 * valueNoise(t * 0.13, 41) +
      0.4 * valueNoise(t * 0.7, 42) +
      cochannelDriftKHz *
        1000 *
        (0.7 * valueNoise(t * 0.23, 43) + 0.3 * valueNoise(t * 1.4, 44))
    const coCps = coHz / SAMPLE_RATE
    this.phC = wrap(this.phC + TAU * (coCps * N - Math.floor(coCps * N)), TAU)
    return {
      rfAdjEps: eps,
      rfAdjTau: this.tau,
      rfAdjPhase: this.phV,
      rfAdjPhaseS: this.phS,
      ingressCps: cps,
      ingressRowCyc:
        SAMPLES_PER_LINE * cps - Math.floor(SAMPLES_PER_LINE * cps),
      ingressPhase: this.phI,
      ingressKey: key,
      rfCoCps: coCps,
      rfCoPhase: this.phC,
    }
  }
}
