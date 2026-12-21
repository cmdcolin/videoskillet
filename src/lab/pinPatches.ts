// The pin matrix's patches: boards of pins that go in together, each named as
// source-knob pairs. The first is the board the pin matrix opens on. A patch
// with the kick or the climb in it follows the beat, so it wants a sound
// playing. A patch
// can also carry a rig: settings that go on over the board's own rig while the
// patch is in.

import type { Controls } from '../core/controls'

export interface PinPatch {
  slug: string
  name: string
  pins: readonly string[]
  rig?: Readonly<Partial<Controls>>
  // The cutout clip a rig keys over the picture from deck B, by its place in
  // the chroma key's clips.
  cutout?: number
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

// The colour loop is off and the camera films the set hot, turned and pushed
// in a little each lap, with the colour turned well up. Each lap smears the
// picture's colours further round, and every hit moves the whole smear: the
// kick punches in, sags the picture and floods it with colour, each hat kicks
// the camera's turn, each acid note turns the tint, and the camera's zoom
// climbs over two bars and lets go on the downbeat. The colour loop stays off
// because a hit that moves the line timing would turn its late lines into
// stripes.
const BURST_RIG: Partial<Controls> = {
  cfbMix: 0,
  fbMix: 0.72,
  fbGain: 1.02,
  fbZoom: 1.02,
  fbRotateDeg: 0.6,
  fbFocus: 0.9,
  fbBlack: 0.03,
  chromaGain: 2.2,
  crtSat: 1.6,
  noiseIre: 0,
  scramble: 0,
}

export const PIN_PATCHES: readonly PinPatch[] = [
  {
    slug: 'drift',
    name: 'Drift',
    pins: ['walk-camera', 'chaos-turn', 'env-gain'],
  },
  {
    slug: 'burst',
    name: 'Burst',
    pins: [
      'kick-punch',
      'kick-colour',
      'kick-sag',
      'hat-turn',
      'note-tint',
      'climb-zoom',
    ],
    rig: BURST_RIG,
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
