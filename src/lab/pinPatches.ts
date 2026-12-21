// The pin matrix's patches: boards of pins that go in together, each named as
// source-knob pairs. The first is the board the pin matrix opens on. A patch
// with the kick or the climb in it follows the beat, so it wants a sound
// playing. A patch
// can also carry a rig: settings that go on over the board's own rig while the
// patch is in.

import type { ControlKey, Controls, ModSlot } from '../core/controls'

export interface PinPatch {
  slug: string
  name: string
  pins: readonly string[]
  rig?: Readonly<Partial<Controls>>
  // The cutout clip a rig keys over the picture from deck B, by its place in
  // the chroma key's clips.
  cutout?: number
  // Routings the rig plays while the patch is in. The board shows no pin for
  // them. They stack after the pins, so one can push a knob back against a
  // pin, and an envelope among them answers the loop's backbeat.
  mod?: readonly ModSlot[]
  // Boards the patch moves on to on a bar's downbeat, before it comes back
  // round to its own pins. The patch's own board holds for `bars` bars, two
  // unless it says.
  scenes?: readonly PinScene[]
  bars?: number
  // The patch is written to the song's bars: it starts the Song when no
  // sound is playing, and its boards follow the bar the song has reached.
  song?: boolean
}

// One of a patch's later boards: its pins, the bars it holds for (two unless
// it says), and a rig and routings that take the place of the patch's own
// while it is in.
export interface PinScene {
  name: string
  pins: readonly string[]
  bars?: number
  rig?: Readonly<Partial<Controls>>
  mod?: readonly ModSlot[]
}

const RIBBON_GYMNAST = 0

// A keyer cuts the gymnast out of her green backing and fills the green from
// the frame store, which records every third frame and turns each recording
// 30° in hue. The camera and colour loops are off, so her copies are the only
// trails. Part of the picture goes into the fill each lap, which fades the
// copies, and a pin on Copies takes it out.
const COPIES_RIG: Partial<Controls> = {
  bGain: 1,
  bGenlock: 1,
  bKey: 1,
  bKeyHueDeg: 252,
  bKeyAcceptDeg: 40,
  bKeySpill: 0.8,
  bKeyFill: 2,
  bKeyFillFraming: 1,
  bKeyFillHueDeg: 30,
  bKeyFillMixA: 0.5,
  cfbHold: 3,
  cfbMix: 0,
  fbMix: 0,
  chromaGain: 1.4,
  crtSat: 1.3,
}

// The colour loop keyed into the shadows and stepped four lines a lap, on a
// channel whose scrambler turns some lines negative. The loop carries those
// lines up through the dark parts of the picture as stripes. The scrambler
// rests part way up, so the stripes hold while no pin is on it.
const ZEBRA_RIG: Partial<Controls> = {
  cfbMix: 0.9,
  cfbGain: 1.05,
  cfbDelayUs: 0.14,
  cfbLines: 4,
  cfbKey: -0.7,
  cfbReturn: 0,
  scramble: 0.43,
  scrambleMode: 2,
  chromaGain: 1.4,
  matrixClip: 0.5,
  killThresh: 1,
  accLagLines: 15,
  afpcLagLines: 20,
  hvSagUs: 7,
  hvRing: 0.35,
  hDetuneHz: 1,
  noiseIre: 2.5,
  agc: 0.3,
}

// The gymnast's clip is patched into the sync pull and the delay line on the
// picture's cable, and stays off the screen. Where her clip is bright it pulls
// the picture's signal down past black, the set's AC-coupled separator takes
// that as extra sync, and the picture tears along her outline. The pull rests
// low, and a pin on Sync pull opens the tear.
const RIBBON_RIG: Partial<Controls> = {
  bGain: 0,
  synthCvSrc: 2,
  synthSyncIre: 5,
  synthDelayUs: 4,
  syncSlicer: 2,
  hHold: 0.2,
  cfbMix: 0,
  fbMix: 0,
  chromaGain: 1.5,
  crtSat: 1.3,
  killThresh: 0,
  accLagLines: 30,
  afpcLagLines: 40,
  matrixClip: 1,
}

// The board's scrambler suppresses the carrier, and the set takes a few
// frames to lose and find its sync, so the picture breaks half a beat after
// the kick. A gated scrambler cuts the sync tip on every line and tears the
// frame the kick lands on.
const SCRAMBLED_RIG: Partial<Controls> = {
  scrambleMode: 0,
}

// Burst plays the song: each of its boards is a run of the song's bars, with
// a rig of its own and routings that the board shows no pins for. Three sets
// carry it. The first is a camera loop resting under unity beneath a colour
// loop with the set's colour turned far up, which blooms blue and magenta. The
// second keys a ringing colour loop over a camera loop, which grains the
// picture violet and gold. The third is a scrambled channel through a decoder
// box, filmed by a camera, which tears the picture when the box's timing
// slips. Every kick punches the magnifier in, and each board adds the knob
// that plays its own set. Each set rests short of the point where its loop
// runs away or its sync tears, and the kick pushes it past, so the picture
// comes back between kicks. A scrambler left up between kicks keeps the
// picture torn, so the second drop climbs the decoder box's timing slip
// instead.
const BLOOM_SET: Partial<Controls> = {
  chromaGain: 9,
  abl: 0.5,
  fbMix: 0.97,
  fbZoom: 1.009,
  fbRotateDeg: 1.16,
  cfbMix: 1,
  cfbGain: 0.95,
  cfbDelayUs: 1.702,
  cfbLines: 3,
  cfbKey: 1,
  cfbKeyLevel: 70.5,
  cfbKeySoft: 15.5,
  cfbServoUs: 35.72,
  cfbRing: 0.77,
  cfbGenlock: 0.4,
}

const GRAIN_SET: Partial<Controls> = {
  chromaGain: 2.91,
  noiseIre: 1.3,
  fbMix: 0.49,
  fbZoom: 1.028,
  fbRotateDeg: 2.01,
  fbShiftX: 0.019,
  fbGain: 0.98,
  fbFocus: 1.15,
  fbVign: 0.36,
  fbBlack: 0.035,
  fbKnee: 0.51,
  cfbMix: 0.5,
  cfbGain: 1.16,
  cfbDelayUs: 2.928,
  cfbLines: 3,
  cfbKey: 1,
  cfbKeyLevel: 59,
  cfbKeySoft: 16,
  cfbKeyExt: 1,
  cfbKeyHueDeg: 104,
  cfbKeyAcceptDeg: 39,
  cfbFilterMHz: 0.8,
  cfbFilterQ: 0.52,
  cfbFilterBoost: 1.7,
  cfbServoUs: 44,
  cfbRing: 1,
  cfbGenlock: 1,
}

const TEAR_SET: Partial<Controls> = {
  burstLock: 0.3,
  matrixClip: 1,
  scDetuneKHz: 0.06,
  accLagLines: 30,
  afpcLagLines: 40,
  hHold: 0.6,
  syncSlicer: 2,
  hvSagUs: 6,
  hvRing: 0.2,
  hDetuneHz: 1,
  scramble: 1,
  scrambleMode: 3,
  decoderDb: 10,
  decoderSkewUs: 0,
  noiseIre: 2,
  agc: 1,
  fbMix: 0.25,
  fbZoom: 1.003,
  fbShiftY: 0.003,
}

// A routing that swings its knob by `swing` at full strength.
const swung = (
  id: number,
  target: ControlKey,
  source: ModSlot['source'],
  swing: number,
  [min, max]: readonly [number, number],
  rateHz = 1,
): ModSlot => ({
  id,
  target,
  source,
  rateHz,
  depth: swing / (max - min),
  min,
  max,
})

const ZOOM = [0.25, 12] as const
const TURN = [-180, 180] as const
const PAN = [-1, 1] as const

const punch = (swing: number) => swung(900, 'crtZoom', 'hit', swing, ZOOM)
const clapPunch = (swing: number, rateHz: number) =>
  swung(903, 'crtZoom', 'trig', swing, ZOOM, rateHz)
const tuneTurns = (swing: number) =>
  swung(902, 'fbRotateDeg', 'note', swing, TURN)
const hatLifts = swung(903, 'fbShiftY', 'trig', 0.02, PAN, 8)

const BURST_MOD: readonly ModSlot[] = [tuneTurns(1.2), hatLifts]

// A bar of the build: the kick's punch and its push on the camera loop's gain
// both grow by `share`, and the gain rests a little higher each bar.
const build = (name: string, fbGain: number, share: number): PinScene => ({
  name,
  pins: [],
  bars: 1,
  rig: { ...BLOOM_SET, fbGain },
  mod: [
    punch(0.5 * share),
    swung(901, 'fbGain', 'hit', 0.3 * share, [0, 3]),
    swung(904, 'cfbGain', 'hit', 0.3 * share, [0, 3]),
    tuneTurns(1.2),
  ],
})

const BURST_SCENES: readonly PinScene[] = [
  build('Build 1', 0.88, 0.4),
  build('Build 2', 0.9, 0.7),
  build('Build 3', 0.92, 1),
  {
    name: 'Roll',
    pins: [],
    bars: 1,
    rig: { ...BLOOM_SET, fbGain: 0.92 },
    mod: [
      punch(0.5),
      swung(901, 'fbGain', 'hit', 0.35, [0, 3]),
      swung(904, 'cfbGain', 'hit', 0.3, [0, 3]),
      clapPunch(0.4, 9),
    ],
  },
  {
    name: 'Grain',
    pins: [],
    bars: 2,
    rig: GRAIN_SET,
    mod: [
      punch(0.5),
      swung(901, 'cfbMix', 'hit', 0.5, [0, 1]),
      swung(902, 'fbZoom', 'hit', 0.08, [0.2, 4]),
    ],
  },
  {
    name: 'Grain, broken kick',
    pins: [],
    bars: 2,
    rig: GRAIN_SET,
    mod: [
      punch(0.6),
      swung(901, 'cfbMix', 'hit', 0.5, [0, 1]),
      swung(902, 'fbRotateDeg', 'hit', 3, TURN),
      swung(903, 'cfbServoUs', 'trig', -50, [-60, 60], 5),
    ],
  },
  {
    name: 'Break',
    pins: [],
    bars: 1,
    rig: { ...BLOOM_SET, fbGain: 0.96 },
    mod: [
      tuneTurns(1.5),
      hatLifts,
      swung(901, 'cfbGain', 'trig', 0.3, [0, 3], 8),
    ],
  },
  {
    name: 'Break roll',
    pins: [],
    bars: 1,
    rig: { ...BLOOM_SET, fbGain: 0.98 },
    mod: [
      tuneTurns(1.5),
      clapPunch(0.4, 9),
      swung(901, 'cfbGain', 'trig', 0.3, [0, 3], 9),
    ],
  },
  {
    name: 'Tear',
    pins: [],
    bars: 4,
    rig: { ...TEAR_SET, scramble: 0 },
    mod: [
      punch(0.45),
      swung(901, 'decoderSkewUs', 'hit', 2, [-6, 6]),
      swung(902, 'fbMix', 'hit', 0.4, [0, 1]),
      swung(903, 'hvSagUs', 'hit', 30, [-100, 100]),
      swung(904, 'scramble', 'hit', 0.7, [0, 1]),
      swung(905, 'decoderSkewUs', 'climb', 2, [-6, 6]),
    ],
  },
  {
    name: 'Tear, broken kick',
    pins: [],
    bars: 4,
    rig: { ...TEAR_SET, scramble: 0 },
    mod: [
      punch(0.6),
      swung(901, 'decoderSkewUs', 'hit', 3, [-6, 6]),
      swung(902, 'fbMix', 'hit', 0.4, [0, 1]),
      clapPunch(0.3, 7),
      swung(904, 'scramble', 'hit', 0.7, [0, 1]),
      swung(905, 'decoderSkewUs', 'climb', 3, [-6, 6]),
    ],
  },
]

export const PIN_PATCHES: readonly PinPatch[] = [
  {
    slug: 'drift',
    name: 'Drift',
    pins: ['walk-camera', 'chaos-turn', 'env-gain'],
  },
  {
    slug: 'burst',
    name: 'Burst',
    pins: [],
    rig: { ...BLOOM_SET, fbGain: 0.95 },
    mod: BURST_MOD,
    bars: 2,
    song: true,
    scenes: BURST_SCENES,
  },
  {
    slug: 'strobe',
    name: 'Strobe',
    pins: ['kick-cable', 'kick-punch', 'walk-camera'],
  },
  {
    slug: 'acid',
    name: 'Acid',
    pins: ['kick-subcarrier', 'kick-sag', 'hold-tint', 'walk-camera'],
  },
  {
    slug: 'negative',
    name: 'Negative',
    pins: ['kick-negative', 'kick-punch', 'walk-camera'],
  },
  {
    slug: 'ghosts',
    name: 'Ghosts',
    pins: ['kick-ghost', 'walk-zoom', 'chaos-turn'],
  },
  {
    slug: 'tearing',
    name: 'Tearing',
    pins: ['kick-tear', 'hold-line', 'walk-camera'],
  },
  {
    slug: 'melt',
    name: 'Melt',
    pins: ['hold-tint', 'kick-sag', 'walk-zoom'],
  },
  {
    slug: 'scrambled',
    name: 'Scrambled',
    pins: ['kick-scramble', 'walk-camera'],
    rig: SCRAMBLED_RIG,
  },
  {
    slug: 'overload',
    name: 'Overload',
    pins: [
      'kick-punch',
      'kick-colour',
      'kick-cable',
      'kick-tear',
      'hold-negative',
      'chaos-sag',
      'walk-camera',
      'env-gain',
    ],
  },
  {
    slug: 'zebra',
    name: 'Zebra',
    pins: ['kick-scramble', 'walk-camera', 'chaos-turn'],
    rig: ZEBRA_RIG,
  },
  {
    slug: 'bars',
    name: 'Bars',
    pins: ['hold-lines', 'kick-enhance', 'walk-camera'],
  },
  {
    slug: 'rainbow',
    name: 'Rainbow',
    pins: ['kick-subcarrier', 'kick-lines', 'kick-colour', 'walk-camera'],
  },
  {
    slug: 'melody',
    name: 'Melody',
    pins: ['note-tint', 'kick-punch', 'hat-cable', 'walk-camera'],
  },
  {
    slug: 'slant',
    name: 'Slant',
    pins: ['note-line', 'kick-sag', 'hat-negative'],
  },
  {
    slug: 'copies',
    name: 'Copies',
    pins: ['climb-copies', 'kick-punch', 'env-tint'],
    rig: COPIES_RIG,
    cutout: RIBBON_GYMNAST,
  },
  {
    slug: 'ribbon',
    name: 'Ribbon',
    pins: ['kick-pull'],
    rig: RIBBON_RIG,
    cutout: RIBBON_GYMNAST,
  },
]

const BEAT_SOURCES = ['kick-', 'hat-', 'note-', 'climb-']

export const followsBeat = (patch: PinPatch) =>
  patch.pins.some(pin => BEAT_SOURCES.some(source => pin.startsWith(source)))

// A patch on the hats or the tune wants the step sequencer, whose rows the
// reader can see and change.
export const followsSteps = (patch: PinPatch) =>
  patch.pins.some(pin => pin.startsWith('hat-') || pin.startsWith('note-'))
