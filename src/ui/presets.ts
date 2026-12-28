import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { randomIndex } from '../core/rng'
import { isOneShot } from '../core/signal/modstate'
import { SLIDER_BY_KEY, VIEW_KEYS, snapToStep } from './controls'
import {
  ROLL_NEVER_LANDS,
  ROLL_NEVER_STARTS,
  ROLL_STAYS_UNDER,
  rollLanding,
} from './mutate'
import { subtleLoop } from './subtleLoop'
import { CENTS_PER_STEP } from './vernier'

import type { ControlKey, Controls } from '../core/controls'
import type { SliderDef } from './controls'
import type { ModRouting } from './modSlots'

export interface PresetDef {
  // Identifier: camelCase, no spaces, since it lands bare in `?preset=` and in
  // MIDI-binding storage keys. `displayName` carries the words a name needed.
  name: string
  // The multi-word form a single-word `name` couldn't hold. Absent means
  // `name` is already what a chip, palette row, or MIDI label should show.
  displayName?: string
  group: string
  blurb: string
  patch: Partial<Controls>
  // The source the look is built around, put on B when the preset is applied.
  sourceB?: 'synth'
  // How the look moves, if it moves at all. A preset without one says nothing
  // about motion rather than asserting stillness: clearing the bay on every
  // chip click would make each one destroy hand-patched routings, and most
  // presets have no opinion about whether an LFO is running.
  //
  // Avoid targeting the five filter controls (encChromaMHz, demodMHz,
  // chromaTail, lumaMHz, lumaPeak) — modulating one rebuilds the FIR bank every
  // frame, which is a real cost to hang on a preset someone clicked casually.
  mod?: readonly ModRouting[]
}

// What a chip, palette row, or MIDI label should show — never the bare
// identifier when a preset has words that didn't fit in it.
export const presetLabel = (p: PresetDef): string => p.displayName ?? p.name

// A preset that is a hit rather than a look: every routing in it is a one-shot,
// so a click plays it over the board and the board keeps nothing.
export const waitsForHit = (p: PresetDef): boolean =>
  p.mod !== undefined &&
  p.mod.length > 0 &&
  p.mod.every(routing => isOneShot(routing.source))

// The presets whose name holds a panel filter's text, for the chips that head
// its results.
const MATCH_MAX = 8
export const presetsMatching = (text: string): PresetDef[] =>
  text === ''
    ? []
    : PRESETS.filter(p => presetLabel(p).toLowerCase().includes(text)).slice(
        0,
        MATCH_MAX,
      )

// The same, from a name rather than the preset itself — for the callers that
// hold only what `?preset=` or `mix.lastPreset` carries, which is the
// identifier. Falls back to the name it was given, so a stored look naming a
// preset that has since been retired reads as itself rather than as nothing.
//
// A function because the inline spelling fails silently: a label reading
// "neonTube" where the chip beside it says "neon tube".
export const presetLabelFor = (name: string): string => {
  const found = PRESET_BY_NAME.get(name)
  return found === undefined ? name : presetLabel(found)
}

// Built-in presets are absolute: defaults + patch. Ordered by group so the UI
// can render them under labeled headers.
export const PRESETS: PresetDef[] = [
  {
    name: 'clean',
    group: 'Clean',
    blurb:
      'Pristine studio signal with no artifacts. The baseline everything else departs from.',
    patch: {},
  },
  {
    name: 'vhs',
    group: 'Tape wear',
    blurb:
      'Home VHS: softened luma, color-under chroma, light head-switch wobble and specks.',
    patch: {
      lumaMHz: 2.8,
      lumaPeak: 0.8,
      noiseIre: 3,
      colorUnderMix: 1,
      underJitterDeg: 4,
      tbJitterNs: 150,
      tbWowNs: 300,
      headSwitchShiftUs: 0.8,
      headSwitchNoise: 0.4,
      dropoutRate: 6,
      demodMHz: 0.5,
    },
  },
  {
    name: 'protectedTape',
    displayName: 'protected tape',
    group: 'Tape wear',
    blurb:
      "A rental tape with Macrovision on it, into a set whose AGC trusts the measurement. Pulses in the vertical interval inflate the measured sync depth, so the gain crushes and recovers on the process's own slow cycle. Colourstripe bands crawl down the frame in the wrong hue, and a vertical hold this marginal lets the flashing bar itself come into view.",
    patch: {
      macrovision: 0.9,
      mvStripeDeg: 110,
      agc: 1,
      vFreqHz: 59.9,
      vHold: 0.02,
      lumaMHz: 3,
      lumaPeak: 0.6,
      noiseIre: 2.5,
      colorUnderMix: 0.8,
      tbJitterNs: 120,
      headSwitchShiftUs: 0.6,
      headSwitchNoise: 0.3,
    },
  },
  {
    name: 'wornTape',
    displayName: 'worn tape',
    group: 'Tape wear',
    blurb:
      'Third-gen dub: mushy detail, heavy grain, frequent dropouts and bad tracking.',
    patch: {
      dubGens: 2,
      lumaMHz: 2.2,
      lumaPeak: 1.4,
      noiseIre: 7,
      colorUnderMix: 1,
      chromaNoiseIre: 9,
      underJitterDeg: 10,
      tbJitterNs: 400,
      tbWowNs: 900,
      headSwitchShiftUs: 1.6,
      headSwitchNoise: 0.8,
      dropoutRate: 25,
      dropoutLenUs: 9,
      ghostDelayUs: 3,
      ghostGain: 0.15,
      demodMHz: 0.45,
    },
  },
  {
    name: 'pictureSearch',
    displayName: 'picture search',
    group: 'Tape wear',
    blurb:
      'Cue at 5x: the head crosses four tracks per sweep, noise bars sweeping the frame while the strips between them tear and rainbow.',
    patch: {
      shuttleX: 5,
      lumaMHz: 2.8,
      lumaPeak: 0.8,
      noiseIre: 3,
      colorUnderMix: 1,
      underJitterDeg: 4,
      tbJitterNs: 200,
      headSwitchShiftUs: 0.8,
      headSwitchNoise: 0.4,
      hHold: 0.3,
      demodMHz: 0.5,
    },
  },
  {
    name: 'stuckTape',
    displayName: 'stuck tape',
    group: 'Tape wear',
    blurb:
      'Deck jammed on pause. The head grinds one track boundary into a drifting noise bar, and time runs at a third of real speed, so what little still moves crawls.',
    patch: {
      shuttleX: 0,
      timeScale: 0.35,
      lumaMHz: 2.6,
      lumaPeak: 1,
      noiseIre: 4,
      colorUnderMix: 1,
      underJitterDeg: 6,
      tbJitterNs: 300,
      tbWowNs: 500,
      headSwitchShiftUs: 1,
      headSwitchNoise: 0.5,
      hHold: 0.3,
    },
  },
  {
    name: 'eatenTape',
    displayName: 'eaten tape',
    group: 'Tape wear',
    blurb:
      'A cassette the deck has chewed, played in slow motion. The creases stick to the drum and jump free, so each stretch of tape between them comes off sheared a different way and the picture reaches the set in strips. The set holds its colour reference for dozens of lines, so each strip comes back in a different wrong colour, and at slow speed the heads cross from one track to the next in a band of noise.',
    patch: {
      shuttleX: 0.25,
      // The creases shear every frame differently. At full speed that flashes
      // most of the picture about ten times a second.
      timeScale: 0.2,
      tbStickNs: 9000,
      tbWowNs: 2500,
      headSwitchShiftUs: 8,
      headSwitchNoise: 1,
      dropoutRate: 10,
      dropoutLenUs: 40,
      colorUnderMix: 1,
      underJitterDeg: 5,
      chromaNoiseIre: 7,
      noiseIre: 3,
      lumaMHz: 2.6,
      killThresh: 0,
      agc: 0,
      syncSlicer: 1,
      hHold: 0.25,
      hvSagUs: 14,
      hvRing: 0.6,
      abl: 0.6,
      accLagLines: 30,
      afpcLagLines: 40,
      demodMHz: 0.45,
      chromaGain: 1.9,
      crtSat: 1.3,
    },
  },
  {
    name: 'trackingBand',
    displayName: 'tracking band',
    group: 'Tape wear',
    blurb:
      'The head riding half off its track: a band of hash where the signal is weakest, the picture bending through it, and colour dropping out across it because the 629 kHz carrier starves before the luma does. This is what the tracking knob on the front of the deck was for.',
    patch: {
      trackAmt: 0.55,
      trackPos: 0.62,
      headClog: 0.2,
      colorUnderMix: 1,
      chromaNoiseIre: 18,
      lumaMHz: 2.8,
      noiseIre: 3,
      tbJitterNs: 250,
      hHold: 0.25,
    },
    // A real deck's band never sits still — the tape stretches, the servo
    // hunts, and the band walks slowly up and down the frame. Slow enough to
    // read as drift rather than as something flapping.
    mod: [{ target: 'trackPos', source: 'smooth', rateHz: 0.08, depth: 0.25 }],
  },
  {
    name: 'servoHunt',
    displayName: 'servo hunt',
    group: 'Tape wear',
    blurb:
      'An auto-tracking deck that cannot find the track. The servo sweeps the noise band up the picture, overshoots, rings back, settles for a moment and loses it again as the tape stretches. Every scene change, shuttle exit, splice and thump from the music knocks it off the peak, and the top of the frame flags on the tension each time. Nothing here is drawn. It is a loop with too little damping.',
    patch: {
      trackHunt: 0.85,
      trackKick: 0.9,
      trackPos: 0.7,
      colorUnderMix: 1,
      chromaNoiseIre: 14,
      lumaMHz: 2.9,
      noiseIre: 2.5,
      tbJitterNs: 200,
      tbWowNs: 400,
      hHold: 0.3,
      syncBendUs: 1.5,
    },
  },
  {
    name: 'hueRidesTheLight',
    displayName: 'DG/DP dub',
    group: 'Tape wear',
    blurb:
      "The video amplifier's gain and delay both vary with the brightness they are working on, which every VTR spec sheet called DG and DP. This is the third copy through it, so each generation rotates the last one's hue again by the light it carries. Subcarrier on bright picture comes through smaller and later than the same colour on dark picture, so saturation drains out of the highlights while hue swings with the luma underneath. Three passes turn that from an error into a palette: a red chair lit from above turns gold at the top and stays brown underneath. Burst sits at blanking where the error is zero, so the decoder's reference never moves and no tint knob undoes any of it. The line amp it all passes through has a failing supply, which scales the brightness the errors depend on rather than adding to it, so the hum bar comes through as a band of different colour rolling up the picture and taking the palette with it.",
    patch: {
      diffPhaseDeg: 52,
      diffGain: 0.75,
      dubGens: 3,
      // The one thing this fault could not do on its own is move. A failing
      // line amp scales the very luma the two errors are keyed to, so the hum
      // bar arrives as a *hue* bar and rolls up the picture at the beat
      // between mains and the field rate.
      humMod: 0.32,
      humAmp: 0.1,
      lumaMHz: 3.2,
      lumaPeak: 1.1,
      chromaGain: 1.5,
      noiseIre: 1.5,
    },
  },
  {
    name: 'overDeviatedWhite',
    displayName: 'hot whites',
    group: 'Tape wear',
    blurb:
      "A deck whose white clip is set too hot, and whose playback sharpener rings every streak it leaves. Brightness is recorded as FM with the video pre-emphasized, so a hard dark-to-bright edge overshoots the deviation the head and tape can carry. Past the response cliff the discriminator folds back and more frequency comes out as less video: a black streak trailing every bright edge, smearing a microsecond rightward as the deemphasis recovers. Colour is a separate recording on its own carrier, so it passes straight through the fold and the streaks come out saturated over black. The threshold is re-decided per sample per frame by the demod's own noise, so the streaks boil where the picture has detail and hold still where it does not.",
    patch: {
      fmOverdev: 0.92,
      fmStreakUs: 0.7,
      colorUnderMix: 1,
      dubGens: 2,
      lumaMHz: 3,
      // Past the redline. The playback filter follows the discriminator, so
      // the sharpener rings the edges of every streak the fold leaves.
      lumaPeak: 4,
      chromaGain: 1.7,
      chromaNoiseIre: 14,
      noiseIre: 2,
    },
  },
  {
    name: 'oneLineBack',
    displayName: 'sticky shed',
    group: 'Tape wear',
    blurb:
      'Binder hydrolysis, and the circuit that is supposed to hide half of it. The same failure does two things at once. The oxide sheds, so the head reads nothing several times a line, and the tape grabs the drum until the tension breaks it free, a relaxation oscillator that shows as bands of shear leaning further line by line and then snapping back. Where the head read nothing the compensator patches the gap from a delay line holding the line above. A line of NTSC is 227.5 subcarrier cycles, so the patch arrives exactly half a cycle out of phase: invisible in brightness, and in the complementary hue. That is why a shedding tape on a cheap deck streaks in the complementary hue. The chroma AGC lags well behind, so colour blooms back through each scarred band instead of snapping, and where two dropouts stack the delay line holds a line that lost the same samples, so the raw dropout shows through.',
    patch: {
      dropoutRate: 120,
      dropoutLenUs: 30,
      dropoutComp: 1,
      tbStickNs: 2500,
      colorUnderMix: 1,
      accLagLines: 90,
      chromaNoiseIre: 14,
      lumaMHz: 2.9,
      noiseIre: 2.5,
      tbJitterNs: 120,
    },
    // Oxide sheds in patches rather than evenly, so the rate walks: stretches
    // the compensator keeps up with, stretches where it cannot.
    mod: [
      { target: 'dropoutRate', source: 'smooth', rateHz: 0.05, depth: 0.12 },
    ],
  },
  {
    name: 'broadcast',
    group: 'RF / Broadcast',
    blurb:
      'Clean over-the-air feed: a little noise and a soft multipath ghost.',
    patch: { noiseIre: 1.2, ghostDelayUs: 1.8, ghostGain: 0.1, demodMHz: 0.8 },
  },
  {
    name: 'mistunedRf',
    displayName: 'mistuned RF',
    group: 'RF / Broadcast',
    blurb:
      'Tuner off-station. The sound carrier gets out of its trap and the detector multiplies it against the picture, giving buzz weave, a coarse 920 kHz beat and rainbow crawl on fine detail, over snow, a hard ghost and a struggling AGC.',
    patch: {
      rfMistuneMHz: 0.55,
      noiseIre: 6,
      ghostDelayUs: 2.4,
      ghostGain: 0.18,
      agc: 0.4,
      tbJitterNs: 80,
    },
  },
  {
    name: 'fringeReception',
    displayName: 'fringe reception',
    group: 'RF / Broadcast',
    blurb:
      'A station at the edge of its range, through the envelope detector that gives weak signal its character. Whites boil into snow first, blacks hold longest, and sync dies last, so the picture fights through rather than sinking into grey fuzz, while a distant reflection ghosts it and the AGC works from what sync depth it can still find.',
    patch: {
      rfSnow: 0.5,
      agc: 0.7,
      ghostDelayUs: 3.5,
      ghostGain: 0.14,
      rfMistuneMHz: 0.1,
      hHold: 0.3,
    },
  },
  {
    name: 'ignitionStorm',
    displayName: 'ignition storm',
    group: 'RF / Broadcast',
    blurb:
      'Arc interference over a dim signal: clustered hits from ticks to torn slabs, plus millisecond strikes. Every big one lands on sync and the beam load, so the raster tears, the supply rings, and the AGC recovers slowly after each strike. The rig reacting is most of the look.',
    patch: {
      impulseRate: 4,
      impulseIre: 120,
      strikeRate: 1.5,
      aGain: 0.3,
      agc: 0.6,
      hvSagUs: 5,
      hvRing: 0.5,
      crtCutoff: 0.1,
    },
  },
  {
    name: 'deadChannel',
    displayName: 'dead channel',
    group: 'RF / Broadcast',
    blurb:
      'No signal: full snow, hum bars, rolling picture and collapsing sync.',
    patch: {
      noiseIre: 32,
      killThresh: 8,
      agc: 0.7,
      hHold: 0.6,
      tbJitterNs: 600,
      tbWowNs: 1200,
      dropoutRate: 40,
      dropoutLenUs: 14,
      ghostDelayUs: 6,
      ghostGain: 0.3,
      humAmp: 8,
    },
  },
  {
    name: 'dimmerHash',
    displayName: 'dimmer hash',
    group: 'RF / Broadcast',
    blurb:
      'A triac dimmer on the same mains, firing twice a cycle at its set angle. The interference stops falling anywhere and bunches into two bands of hash that roll up the picture locked to the hum bar. They share the same mains, so they travel together. Quieter than an arc storm and more unsettling, because it is periodic.',
    patch: {
      impulseRate: 9,
      impulseHz: 420,
      impulseMains: 0.85,
      impulseIre: 90,
      humAmp: 14,
      humMod: 0.35,
      agc: 0.45,
      noiseIre: 3,
    },
  },
  {
    name: 'scrambledChannel',
    displayName: 'scrambled channel',
    group: 'RF / Broadcast',
    blurb:
      "Premium channel with no decoder box. The head-end drops the carrier 6 dB through each line's blanking, so the blanking detects as grey and the darkest thing on a line is the picture's own shadows. The set's separator is capacitor-coupled, so it passes those shadows as sync, and its phase comparator drags the line oscillator toward them. The blanking, a grey band carrying the weakened burst as a stripe of colour, bends and tears around the dark shapes in the picture, and the oscillator swings past each one and back. The set's AGC and black clamp are both keyed off its own flyback, so they read picture where they expect sync: the gain pumps with how much carrier passes under the key, and black is set from whatever the key lands on, so the picture and the bar go light and dark in bands and the bar comes up black, white or grey. The frame holds, because the field pulses are left alone. The ACC turns the chroma up to match the weak burst and the colour floods, and slow colour loops and a drifting crystal wind rainbow bands down the screen. The set's colour killer is turned down, so it keeps colour on through the weak burst.",
    patch: {
      scramble: 0.6,
      scrambleMode: 3,
      hDetuneHz: 4,
      agc: 1,
      hHold: 0.08,
      syncSlicer: 2,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    // The crystal wanders on the attractor: it drifts with heat and never
    // repeats, and a steady roll reads as a filter laid over the picture. The
    // fine tuner is left still, because its wander took the burst under the
    // killer and greyed the picture out in passing.
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'gatedScramble',
    displayName: 'gated scramble',
    group: 'RF / Broadcast',
    blurb:
      "Premium channel with no decoder box, scrambled by the older gated system, which lifts each sync tip to blanking and leaves the rest of the line alone. The set's line oscillator drifts with nothing to lock to, so the blanking bar drifts into the picture as a black band, and the picture slides sideways behind it. The set has slow colour loops, a drifting colour crystal and a fine tuner that will not settle. The burst gate rides the lost flyback and catches burst on some lines and picture on others, so the APC barely pulls the crystal and its error winds rainbow bands down the screen. The tuner wanders either side of the channel: on one side the burst sinks under the killer and colour drops out in bands, on the other the sound carrier beats against the chroma. This was the scrambled channel preset before the carrier scrambler.",
    patch: {
      scramble: 0.7,
      scrambleMode: 0,
      hDetuneHz: 4,
      agc: 0.4,
      hHold: 0.3,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 8,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    // Both wander on the attractor: a crystal and a tuner drift with heat and
    // never repeat, and a steady roll reads as a filter laid over the picture.
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
      { target: 'rfMistuneMHz', source: 'lorenz', rateHz: 0.3, depth: 0.1 },
    ],
  },
  {
    name: 'turboSyncLoss',
    displayName: 'turbo sync loss',
    group: 'RF / Broadcast',
    blurb:
      'A sync-suppressed channel on a set whose horizontal oscillator has almost given up. The line oscillator sways far either side of the line rate, so slabs of picture slide across the screen and wrap round the edge, and the vertical hold lets the frame creep and jump.',
    patch: {
      scramble: 0.7,
      hDetuneHz: 0,
      agc: 0.4,
      hHold: 0.2,
      vHold: 0.6,
      vFreqHz: 58,
      syncBendUs: 15,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 8,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'hDetuneHz', source: 'lorenz', rateHz: 0.4, depth: 0.005 },
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'almostDecoded',
    displayName: 'almost decoded',
    group: 'RF / Broadcast',
    blurb:
      'A sync-suppressed channel on a set with an adaptive sync separator. The separator follows the lifted pulses down and locks the picture, and the AGC turns the gain up to chase them, so the picture holds still, blown out to pastel, while the colour keeps fighting.',
    patch: {
      scramble: 0.7,
      hDetuneHz: 4,
      agc: 0.7,
      hHold: 0.3,
      syncSlicer: 1,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 8,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'ssavi',
    displayName: 'SSAVI',
    group: 'RF / Broadcast',
    blurb:
      "Zenith's system, undecoded: suppression plus video inversion, a shearing negative. The set's slow colour loops hold whatever the mistimed burst gate averaged, so the negative comes up in bands of hue.",
    patch: {
      scramble: 0.85,
      scrambleMode: 2,
      hDetuneHz: 2,
      agc: 0.6,
      hHold: 0.25,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      noiseIre: 2,
    },
  },
  {
    name: 'triModeScrambler',
    displayName: 'tri-mode scrambler',
    group: 'RF / Broadcast',
    blurb:
      "Jerrold's tri-mode: the head-end steps the carrier attenuation between clear, 6 dB and 10 dB at random intervals of a quarter second to two seconds, on a schedule only its own decoders are told. A set without one locks for the clear stretches. Through the rest it takes the picture's shadows for sync and tears along them, and its flyback-keyed clamp and AGC read picture, so the picture and the blanking bar go light and dark in bands.",
    patch: {
      scramble: 1,
      scrambleMode: 4,
      hDetuneHz: 4,
      agc: 1,
      hHold: 0.08,
      syncSlicer: 2,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'crookedBox',
    displayName: 'crooked box',
    group: 'RF / Broadcast',
    blurb:
      'A 10 dB decoder box with its gate 3 µs late. The first part of each sync tip stays suppressed, and the box raises the left edge of the picture by 10 dB, which drives it below sync. The set locks to that strip, so the picture holds a little to one side with a black bar at its edge, and the burst the gate half covers pulls the hue across the frame.',
    patch: {
      scramble: 1,
      scrambleMode: 3,
      decoderDb: 10,
      hDetuneHz: 4,
      agc: 1,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
      decoderSkewUs: 3,
      syncSlicer: 0,
      hHold: 0.3,
    },
  },
  {
    name: 'driftingBox',
    displayName: 'drifting box',
    group: 'RF / Broadcast',
    blurb:
      "The same box with its gate timing wandering, on a set with an AC-coupled sync separator. The strip of picture the gate raises is the deepest thing on the line, so the separator and the AGC follow the picture's content there. Bright scenes at the edge drive the gain down and the frame goes dark in slabs, and the colour swings with the burst the gate leaves behind.",
    patch: {
      scramble: 1,
      scrambleMode: 3,
      decoderDb: 10,
      hDetuneHz: 4,
      agc: 1,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
      decoderSkewUs: 1.5,
      syncSlicer: 2,
      hHold: 0.08,
    },
    mod: [
      { target: 'decoderSkewUs', source: 'lorenz', rateHz: 0.3, depth: 0.12 },
    ],
  },
  {
    name: 'looseBox',
    displayName: 'loose box',
    group: 'RF / Broadcast',
    blurb:
      'The drifting box on a 6 dB channel with a 6 dB box. The strip of picture the gate raises goes less far below black, so the set holds the frame most of the time and the slabs come and go with the scene. The colour still swings with the burst the gate leaves behind.',
    patch: {
      scramble: 0.6,
      scrambleMode: 3,
      decoderDb: 6,
      hDetuneHz: 4,
      agc: 1,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
      decoderSkewUs: 1.5,
      syncSlicer: 2,
      hHold: 0.08,
    },
    mod: [
      { target: 'decoderSkewUs', source: 'lorenz', rateHz: 0.3, depth: 0.12 },
    ],
  },
  {
    name: 'earlyBox',
    displayName: 'early box',
    group: 'RF / Broadcast',
    blurb:
      "The drifting box with its gate opening 2 µs early. The gate now raises the right edge of the line before, and it closes ahead of the burst. The burst stays 10 dB down, so the set's colour control turns the chroma far up, and the frame washes out in pink and yellow slabs where the AGC lets go.",
    patch: {
      scramble: 1,
      scrambleMode: 3,
      decoderDb: 10,
      hDetuneHz: 4,
      agc: 1,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
      decoderSkewUs: -2,
      syncSlicer: 2,
      hHold: 0.08,
    },
    mod: [
      { target: 'decoderSkewUs', source: 'lorenz', rateHz: 0.3, depth: 0.12 },
    ],
  },
  {
    name: 'boxInALoop',
    displayName: 'box in a loop',
    group: 'RF / Broadcast',
    blurb:
      'The drifting box seen through a camera pointed at its own screen. Each lap passes the head-end and the box again, so the slabs and the torn edge are copied into the next frame a little larger and a little lower, and the edge grows into a column of folds.',
    patch: {
      scramble: 1,
      scrambleMode: 3,
      decoderDb: 10,
      hDetuneHz: 4,
      agc: 1,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
      decoderSkewUs: 1.5,
      syncSlicer: 2,
      hHold: 0.08,
      fbMix: 0.25,
      fbZoom: 1.003,
      fbShiftY: 0.003,
      fbGain: 1,
    },
    mod: [
      { target: 'decoderSkewUs', source: 'lorenz', rateHz: 0.3, depth: 0.12 },
    ],
  },
  {
    name: 'sixDbBox',
    displayName: '6 dB box',
    group: 'RF / Broadcast',
    blurb:
      "A cheap descrambler built for 6 dB and clear, on a tri-mode channel. It reads the key, so the clear and 6 dB fields come back clean. On the 10 dB fields it restores 6 and leaves 4, and the set takes the picture's shadows for sync and tears dark until the next step.",
    patch: {
      scramble: 1,
      scrambleMode: 4,
      decoderDb: 6,
      hDetuneHz: 4,
      agc: 1,
      hHold: 0.08,
      syncSlicer: 2,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
  },
  {
    name: 'sineWaveScrambler',
    displayName: 'sine-wave scrambler',
    group: 'RF / Broadcast',
    blurb:
      'Early Oak sine-wave scrambling: the head-end multiplies the carrier by a sine at the line rate, lowest on the sync tip and highest mid-line. The broad field pulses keep their bodies at sync level, so the frame holds still, but the line start is gone. A dark bar with lighter strips either side, the lifted sync and the picture edges round it, wiggles down the screen. The sine lifts most of the line toward white, so the colour control is turned well up, and the colour killer down so the weakened burst keeps it on.',
    patch: {
      scramble: 1,
      scrambleMode: 5,
      chromaGain: 2.2,
      hDetuneHz: 4,
      agc: 0.4,
      hHold: 0.3,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'keyedSsavi',
    displayName: 'keyed SSAVI',
    group: 'RF / Broadcast',
    blurb:
      "Zenith's SSAVI as the head-end ran it, switching at random intervals between its four modes: sync suppressed or not, picture inverted or not. The line sync in the vertical interval is always there, so the set relocks at the top of every field. Where sync is suppressed it drifts down the picture into a diagonal shear, and where sync is back the picture snaps upright, as a negative or not.",
    patch: {
      scramble: 1,
      scrambleMode: 6,
      hDetuneHz: 12,
      agc: 0.6,
      hHold: 0.25,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      noiseIre: 2,
    },
  },
  {
    name: 'lineDelay',
    displayName: 'line delay',
    group: 'RF / Broadcast',
    blurb:
      "Canal+'s Discret 11 on an NTSC set. The head-end delays the picture on each line by 0, 902 or 1804 ns, chosen by a key that changes every line and every field, and leaves sync and burst alone. The set locks and the frame stands still, but every edge breaks into three-step jaggies, and because the burst did not move, each delayed line reaches the decoder 82 or 165 degrees round the colour wheel.",
    patch: {
      aScramble: 1,
      aScrambleMode: 7,
      noiseIre: 2,
    },
  },
  {
    name: 'oakSigma',
    displayName: 'Oak Sigma',
    group: 'RF / Broadcast',
    blurb:
      "Oak's Sigma system with no decoder. The head-end removes every sync pulse, line and field, and sends three bytes of data where each line's sync was: a clock byte and two of encrypted sound. The set's sync separator catches on the data instead, so the picture hangs off a ragged edge with the data beside it as a speckled ribbon, and the ribbon's level swings fifteen times a second. The picture turns negative and back on a key that holds for at least three seconds. The vertical hold is trimmed until the frame nearly stands still, and it creeps as the oscillator warms.",
    patch: {
      scramble: 1,
      scrambleMode: 7,
      vFreqHz: 61.4,
      hDetuneHz: 4,
      agc: 0,
      abl: 0.6,
      syncSlicer: 1,
      hHold: 0.3,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 8,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    // The fixed slicer let the picture and its dark ribbon sweep across several
    // times a second, and the AGC pumped on the data's level. Together they
    // flashed the whole screen twelve times a second.
    mod: [
      {
        target: 'scDetuneKHz',
        source: 'lorenz',
        rateHz: 0.2,
        depth: 0.000003,
      },
      { target: 'vFreqHz', source: 'lorenz', rateHz: 0.1, depth: 0.0004 },
    ],
  },
  {
    name: 'videoCipher',
    displayName: 'VideoCipher II',
    group: 'RF / Broadcast',
    blurb:
      "A satellite feed in VideoCipher II on a receiver with no descrambler. Encrypted sound and addressing fill the front porch and sync of every line, the burst rides a mid-grey porch, and the picture is sent as a negative at 1.4 times its contrast. The brightest things in the scene are now the darkest things on the line, so the set's capacitor-coupled separator takes them for sync and tears around them, and the data crosses the picture as a wide speckled ribbon. The vertical interval carries no field pulses, so the vertical hold is trimmed until the frame nearly stands still.",
    patch: {
      scramble: 1,
      scrambleMode: 8,
      vFreqHz: 61.4,
      hDetuneHz: 4,
      agc: 1,
      hHold: 0.08,
      syncSlicer: 2,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
      { target: 'vFreqHz', source: 'lorenz', rateHz: 0.1, depth: 0.0004 },
    ],
  },
  {
    name: 'bootlegFight',
    displayName: 'bootleg fight',
    group: 'RF / Broadcast',
    blurb:
      "A second-generation tape of a scrambled pay-per-view. The head-end cut the carrier 6 dB through each line's blanking before the first deck recorded it, so the tape holds the scrambled signal, and two decks' worth of noise, dropouts, colour-under jitter and time-base wow sit on top. The set tears around the picture's shadows as it does on the live channel, darker and dirtier.",
    patch: {
      aScramble: 0.6,
      aScrambleMode: 3,
      dubGens: 2,
      lumaMHz: 2.2,
      lumaPeak: 1.4,
      colorUnderMix: 1,
      chromaNoiseIre: 9,
      underJitterDeg: 10,
      tbJitterNs: 400,
      tbWowNs: 900,
      headSwitchShiftUs: 1.6,
      headSwitchNoise: 0.8,
      dropoutRate: 25,
      dropoutLenUs: 9,
      fmOverdev: 0.7,
      hDetuneHz: 4,
      agc: 1,
      hHold: 0.08,
      syncSlicer: 2,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'marbledChannel',
    displayName: 'marbled channel',
    group: 'RF / Broadcast',
    blurb:
      'A camera pointed at a set showing the scrambled channel, mixed back in at about a quarter. Each lap is scrambled and torn again, around its own shadows, so the tears compound into ribbons that flow across the screen while the live picture shows through them.',
    patch: {
      scramble: 0.6,
      scrambleMode: 3,
      fbMix: 0.28,
      fbZoom: 1,
      fbGain: 1,
      hDetuneHz: 4,
      agc: 1,
      hHold: 0.08,
      syncSlicer: 2,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 2,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'verticalHoldGone',
    displayName: 'vertical roll',
    group: 'Sync / Deflection',
    blurb:
      'Vertical oscillator detuned past its pull-in range: the picture scrolls forever, VBI bar and all, hooking sideways at every seam.',
    patch: {
      vFreqHz: 54,
      vHold: 0.35,
      syncBendUs: 7,
      hHold: 0.2,
      noiseIre: 2.5,
    },
    // A free-running vertical oscillator hunts: the roll speeds up and slows
    // as the divider drifts, which is the difference between a set that has
    // lost hold and a picture being scrolled at a constant rate.
    mod: [{ target: 'vFreqHz', source: 'smooth', rateHz: 0.08, depth: 0.015 }],
  },
  {
    name: 'bentScan',
    displayName: 'bent scan',
    group: 'Sync / Deflection',
    blurb:
      'Deflection bowed hard across the glass. The blanking interval itself curves through the picture.',
    patch: { bendUs: 24, bendShape: 2, syncBendUs: 4, noiseIre: 2 },
  },
  {
    name: 'supplyChaos',
    displayName: 'supply chaos',
    group: 'Sync / Deflection',
    blurb:
      'Beam current bending its own scan through a sagging HV supply, on a channel scrambled at the head-end. Every line lands at its own offset, and an unsynced second deck beats its colour across the slabs. Slow colour loops in the set hold each hue for bands of lines.',
    patch: {
      hvSagUs: 16,
      hvRing: 0.25,
      scramble: 0.6,
      hDetuneHz: 6,
      hHold: 0.2,
      chromaGain: 1.8,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      matrixClip: 1,
      bGain: 0.55,
      bLineHz: 0.9,
      bDetuneHz: 130,
      bRollLps: 0.2,
      bRing: 0.3,
      noiseIre: 2,
    },
  },
  {
    name: 'fullCollapse',
    displayName: 'full collapse',
    group: 'Sync / Deflection',
    blurb:
      'Every deflection fault at once, feeding the mixer loop, on an SSAVI channel with no decoder: sync suppressed and the video inverted. Bend, roll and beam load chase each other frame to frame, and slow colour loops hold each hue for bands of lines.',
    patch: {
      hvSagUs: 20,
      hvRing: 0.3,
      scramble: 0.8,
      scrambleMode: 2,
      hDetuneHz: 6,
      chromaGain: 2.2,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 60,
      matrixClip: 1,
      bendUs: 12,
      bendShape: 2,
      vFreqHz: 58.5,
      vHold: 0.4,
      syncBendUs: 6,
      hHold: 0.18,
      bGain: 0.6,
      bLineHz: 0.9,
      bDetuneHz: 130,
      bRollLps: 0.2,
      cfbMix: 0.45,
      cfbLines: 3,
      noiseIre: 3,
    },
  },
  {
    name: 'bassSmack',
    displayName: 'bass smack',
    group: 'Sync / Deflection',
    blurb:
      'Every kick slams the HV supply and knocks vertical hold loose, then it snaps back. Pick a sound at ♪ above the presets.',
    patch: {
      audioRoll: 5,
      audioTear: 130,
      audioLoad: 2.2,
      // a little standing sag for character, most of it on the onset so the
      // tube sits nearly still between hits and the kick actually lands
      hvSagUs: 4,
      audioSagUs: 24,
      hvRing: 0.5,
      vHold: 0.45,
      hHold: 0.3,
      noiseIre: 2,
    },
  },
  {
    name: 'lineNineteen',
    displayName: 'VIR correction',
    group: 'Decoder',
    blurb:
      'A VIR set trimming itself against the reference on line 19, given a third-generation dub whose amplifier is bent against brightness. The reference sits at burst phase on a 70 IRE pedestal, so the set rotates and re-gains the whole picture until that one level decodes right. A correction that is exact at 70 IRE is wrong everywhere else. What was already near the pedestal comes back true while everything under it leans the other way: the window returns to green as the red chair goes electric magenta, which shows where the reference sat. The saturation half is why none of it is subtle. Three generations of colour-under have eaten the reference as well as the picture, and a weak reference reads to the corrector as a set that needs more colour, so a worn dub arrives garish rather than washed out, the opposite of what the tape did to it.',
    patch: {
      vir: 1,
      virLag: 90,
      diffPhaseDeg: 45,
      diffGain: 0.5,
      dubGens: 3,
      colorUnderMix: 1,
      chromaGain: 1.2,
      noiseIre: 1.2,
    },
    // The error the corrector is measuring, walked slowly. What this shows that
    // a still frame cannot is the lag: the hue on the glass is where the
    // reference was a second and a half ago, never where it is now.
    mod: [
      { target: 'diffPhaseDeg', source: 'smooth', rateHz: 0.04, depth: 0.2 },
    ],
  },
  {
    name: 'collapsedAxes',
    displayName: 'bent colour wheel',
    group: 'Decoder',
    blurb:
      'A cheap decoder with its whole colour reference out. The two demodulators sit 90° apart only because that network says so, and here they have drifted toward reading the same phase twice, which squashes the colour plane onto a single line. This shears the wheel rather than rotating it, so hues that were opposite stop being opposite. Some come through at full strength and their neighbours land on colours nothing in the scene had. The crystal is pulled a few kilohertz off with it, so hue also ramps along every line, and the reconstruction lattice samples the result four samples coarse, which lays the squashed palette down in blocks. The guns are left to hit their own rails, so what survives arrives fluorescent. The drift moves: down to both axes reading as one, up through quadrature and out the far side where the plane stretches and folds, so green comes back gold while nothing in the picture has moved.',
    patch: {
      demodAxisDeg: 30,
      scDetuneKHz: 6,
      chromaCoarse: 4,
      chromaGain: 2.6,
      matrixClip: 1,
      noiseIre: 1.2,
    },
    mod: [
      { target: 'demodAxisDeg', source: 'sine', rateHz: 0.025, depth: 0.42 },
    ],
  },
  {
    name: 'tornPaper',
    displayName: 'torn paper',
    group: 'Feedback loops',
    blurb:
      "A deck's dropout patcher firing on the highlights, inside a mixer loop that comes back inverted and 24 lines lower on every lap. The bright parts of the picture rip into black and white bands with ragged coloured edges, and the dark parts stay whole.",
    patch: {
      misfireMode: 1,
      misfireLevelIre: 60,
      cfbMix: 0.9,
      cfbGain: -1.05,
      cfbLines: 24,
      cfbKey: 0.7,
      cfbDelayUs: 0.279,
      cfbGenlock: 1,
      noiseIre: 2,
      agc: 1,
      chromaGain: 1.8,
      crtSat: 1.4,
    },
  },
  {
    name: 'diodeTrails',
    displayName: 'diode trails',
    group: 'Feedback loops',
    blurb:
      "The mixer's loop fader rebuilt with two diodes, so the brighter of the live picture and its own past wins at every point. Highlights plough layered ribbons behind them and keep their colour, and the shadows stay live.",
    patch: {
      cfbMix: 0.96,
      cfbDiode: 1,
      cfbGenlock: 1,
      cfbDelayUs: 0.279,
      cfbLines: 1,
      noiseIre: 1.5,
      dropoutRate: 8,
      dropoutLenUs: 9,
      killThresh: 0,
      chromaGain: 1.4,
    },
  },
  {
    name: 'mixerLoop',
    displayName: 'mixer loop',
    group: 'Feedback loops',
    blurb: 'Composite fed back into itself — each line echoes into the next.',
    patch: {
      cfbMix: 0.85,
      cfbDelayUs: 1.117,
      cfbLines: 3,
      noiseIre: 1.5,
      cfbGenlock: 1,
      cfbGain: 1.023,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'moltenOutlines',
    displayName: 'molten outlines',
    group: 'Feedback loops',
    blurb:
      "The mixer's output goes back in upside down, sixty lines on and keyed on brightness, so whatever is bright melts to black a little further along, with a thin bright edge left round it. The set runs off a weak supply, which drags the lines sideways under bright picture. An enhancer bent close to the colour subcarrier rings along each line, and the set reads the ringing as slow bands of colour across anything flat. It needs some picture to work on: over a frame that is nearly black the bands are all there is.",
    patch: {
      cfbMix: 1,
      cfbGain: -1.22,
      cfbDelayUs: 2.4,
      cfbLines: 60,
      cfbKey: 1,
      cfbKeyLevel: 72,
      cfbKeySoft: 10,
      cfbKeyExt: 1,
      cfbRing: 1,
      cfbGenlock: 1,
      enhPeakMHz: 3.5,
      enhPeakQ: 0.77,
      enhPeakBoost: 0.18,
      enhScrapeMHz: 0.3,
      // The loop's bright bands set a separator that couples through a capacitor
      // hunting, which flashes the whole picture ten times a second.
      syncSlicer: 1,
      agc: 0,
      hHold: 0.15,
      hvSagUs: 25,
      hvRing: 0.6,
      abl: 0.6,
      killThresh: 0,
      colorUnderMix: 1,
      underJitterDeg: 5,
      chromaNoiseIre: 7,
      noiseIre: 3,
      lumaMHz: 2.6,
      demodMHz: 0.45,
      tbWowNs: 500,
      headSwitchNoise: 0.8,
      headSwitchShiftUs: 1.5,
      dropoutRate: 8,
      dropoutLenUs: 9,
      chromaGain: 1.9,
      crtSat: 1.3,
    },
  },
  {
    name: 'strobeTrails',
    displayName: 'strobe trails',
    group: 'Feedback loops',
    blurb: 'Held frames blended forward, smearing motion into long trails.',
    patch: {
      cfbMix: 0.9,
      cfbTrail: 0.9,
      cfbHold: 3,
      cfbDelayUs: 1.676,
      cfbFraming: 1,
      noiseIre: 2,
      cfbGenlock: 1,
      cfbGain: 1.014,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'keyLoop',
    displayName: 'key loop',
    group: 'Feedback loops',
    blurb:
      'Luma-keyed feedback. Only bright areas re-enter the loop and tunnel.',
    patch: {
      cfbMix: 0.85,
      cfbKey: 0.85,
      cfbKeyLevel: 45,
      cfbKeySoft: 8,
      cfbDelayUs: 1.537,
      cfbLines: 2,
      noiseIre: 1.5,
      cfbGenlock: 1,
      cfbGain: 0.98,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'paperDolls',
    displayName: 'paper dolls',
    group: 'Feedback loops',
    blurb:
      'A camera pointed at a set showing keyed SSAVI, with the sync suppressed lightly enough that the set holds. Each lap of the loop goes through the head-end again, so the copy comes back one step to the side and, while the key says invert, as a negative of the lap before. The subject stands in a row of copies that alternate positive and negative, and the row changes when the key does.',
    patch: {
      scramble: 0.3,
      scrambleMode: 6,
      fbMix: 0.7,
      fbZoom: 1.005,
      fbGain: 1,
      hDetuneHz: 12,
      agc: 0.6,
      hHold: 0.25,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      noiseIre: 2,
    },
  },
  {
    name: 'fbBloom',
    displayName: 'camera bloom',
    group: 'Feedback loops',
    blurb:
      'Camera-style zoom + rotate feedback blooming outward into a tunnel.',
    patch: {
      fbMix: 0.82,
      fbZoom: 1.045,
      fbRotateDeg: 2.5,
      fbGain: 1.18,
      fbFocus: 1.3,
      fbBlack: 0.05,
      fbKnee: 0.65,
      fbVign: 0.35,
      noiseIre: 1.5,
    },
    // Nobody holds a camera that still. A degree of sway on the mount is also
    // what keeps the loop from settling into one fixed pattern and sitting
    // there — the tunnel keeps finding new structure to breed.
    mod: [{ target: 'fbRotateDeg', source: 'sine', rateHz: 0.05, depth: 0.02 }],
  },
  {
    name: 'woundSpiral',
    displayName: 'wound spiral',
    group: 'Feedback loops',
    blurb:
      'The camera turned a few degrees on its mount and the exposure pushed past unity. Each pass lands rotated and brighter than the last, so the subject smears into a spiral instead of a tunnel.',
    patch: {
      fbMix: 0.78,
      fbZoom: 1.015,
      fbRotateDeg: 3.2,
      fbShiftX: 0.03,
      fbGain: 1.1,
      fbFocus: 1.4,
      fbKnee: 0.6,
      fbVign: 0.45,
      fbBlack: 0.04,
      noiseIre: 2,
    },
  },
  {
    name: 'shadowLadder',
    displayName: 'shadow ladder',
    group: 'Feedback loops',
    blurb:
      'Loop key inverted so only the dark areas re-enter, stepped four lines every trip. The shadows climb the frame in rungs while the highlights stay put.',
    patch: {
      cfbMix: 0.9,
      cfbKey: -0.7,
      cfbLines: 4,
      cfbDelayUs: 0.14,
      noiseIre: 1.5,
      cfbGenlock: 1,
      cfbGain: 1.05,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'ladderClimb',
    displayName: 'ladder climb',
    group: 'Feedback loops',
    blurb:
      "Frame store walking six lines up per pass with its peak hold left on, so trails stack into a ladder and tear the picture off its own edges. The hold records every other frame, and the store keeps colour framing on its return, so the frames it holds come back on the live frame's phase and the rungs keep their colour.",
    patch: {
      cfbMix: 0.9,
      cfbGain: 1.014,
      cfbLines: -6,
      cfbTrail: 0.85,
      cfbDelayUs: 0.279,
      cfbFraming: 1,
      noiseIre: 1.5,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'subcarrierSiren',
    displayName: 'subcarrier resonance',
    group: 'Feedback loops',
    blurb:
      'Resonance in the loop set on the colour subcarrier and driven past unity. The filter stops responding to the picture and starts generating its own, in bands of pure hue.',
    patch: {
      cfbMix: 0.55,
      cfbFilterMHz: 3.6,
      cfbFilterQ: 0.85,
      cfbFilterBoost: 2.6,
      noiseIre: 1.5,
      cfbGenlock: 1,
    },
    // What makes it a siren rather than a drone: an oscillator this close to
    // unity walks its own centre frequency as the loop warms, and the bands
    // sweep with it. Cheap to modulate — the loop resonance is designed per
    // frame in the shader, not baked into the FIR bank.
    mod: [
      { target: 'cfbFilterMHz', source: 'sine', rateHz: 0.04, depth: 0.03 },
    ],
  },
  {
    name: 'huntingServos',
    displayName: 'hunting servos',
    group: 'Feedback loops',
    blurb:
      "Two underdamped gain servos, the beam limiter and the camera's auto-iris, each metering a loop it is inside. Neither can settle while the other moves, and their unequal rhythms beat: bloom, clamp, collapse, reopen, on a rhythm no content is writing.",
    patch: {
      abl: 0.8,
      fbIris: 0.9,
      fbMix: 0.6,
      fbZoom: 1.04,
      agc: 0.6,
      hvSagUs: 4,
      hvRing: 0.45,
      crtBloom: 0.3,
      fbGain: 1.1,
    },
  },
  {
    name: 'meltdown',
    group: 'Feedback loops',
    blurb:
      "The loop's delay trimmer driven by its own video bus, so every lap the picture rewrites its own timing and hue, with a ring mod folding the products back in and every servo in the rack hunting. The image dissolves into flowing terrain that never repeats, because the displacement field is the picture one generation late.",
    patch: {
      cfbMix: 0.7,
      cfbGain: 1.06,
      cfbLines: 2,
      cfbDelayUs: 0.35,
      cfbServoUs: -4.5,
      cfbRing: 0.5,
      abl: 0.75,
      fbIris: 0.85,
      fbMix: 0.45,
      fbZoom: 1.03,
      hvSagUs: 5,
      hvRing: 0.5,
      accLagLines: 18,
      agc: 0.6,
      chromaGain: 1.8,
      crtSat: 1.3,
    },
  },
  {
    name: 'zoomBloom',
    displayName: 'zoom bloom',
    group: 'Feedback loops',
    blurb:
      'The camera pushed in two percent a pass, with the loop above unity so the geometry accumulates instead of dimming out. A highlight grows inward toward the middle and never quite arrives, because every generation is a little larger than the one it grew from.',
    patch: {
      fbMix: 0.82,
      fbGain: 1.13,
      fbZoom: 1.02,
      fbBlack: 0.05,
      // The glass's warm floor, compounding a lap at a time, is what gives the
      // bloom its sepia; the stock floor is too faint to survive the black cut.
      crtGlow: 0.5,
    },
    // The gain is the one thing standing between this and a white field, so
    // walking it is walking how close to the edge the loop runs — slow, and
    // narrow enough that the bottom of the sweep still accumulates.
    mod: [{ target: 'fbGain', source: 'smooth', rateHz: 0.06, depth: 0.03 }],
  },
  // The three below hold the camera within a percent of unity zoom, and their
  // gain sits just over what the lens, the black cut and the vignette take out
  // each lap. A still picture then keeps its own exposure, and the loop shows
  // only where something moves. A gain tuned for a zoom that spreads the light
  // each lap would pile it onto the same spot here and wall out to white.
  {
    name: 'aimedAHairOff',
    displayName: 'offset echo',
    group: 'Feedback loops',
    blurb:
      'The feedback camera is squared up to its monitor and nudged a fraction off axis, so each lap lands a few pixels up and to one side. Anything that moves leaves a short stack of echoes stepping away in that one direction, and a still picture keeps its own exposure.',
    patch: {
      fbMix: 0.75,
      fbGain: 1.06,
      fbZoom: 1.006,
      fbShiftX: 0.004,
      fbShiftY: -0.002,
      fbFocus: 0,
    },
  },
  {
    name: 'turnedAHair',
    displayName: 'rotated echo',
    group: 'Feedback loops',
    blurb:
      "The feedback camera frames the monitor at exactly its size and sits turned under a degree on its mount. Each lap is the last one rotated about the centre, so a moving edge leaves echoes swung round in an arc, and the arcs widen towards the picture's edge.",
    patch: {
      fbMix: 0.75,
      fbGain: 1.06,
      fbZoom: 1,
      fbRotateDeg: 0.8,
      fbFocus: 0,
    },
  },
  {
    name: 'theIrisHoldsTheEdge',
    displayName: 'auto-iris loop',
    group: 'Feedback loops',
    blurb:
      'This camera loop runs past unity, pushed in a percent and turned a third of a degree, with the auto-iris metering it. Unmetered, it would walk to white in a second. The iris closes as the picture brightens, which pulls the loop back to the edge and holds it there, breathing a little as the servo overshoots.',
    patch: {
      fbMix: 0.7,
      fbGain: 1.5,
      fbZoom: 1.01,
      fbRotateDeg: 0.3,
      fbIris: 0.5,
      fbFocus: 0,
    },
  },
  {
    name: 'tunnelOut',
    displayName: 'tunnel out',
    group: 'Feedback loops',
    blurb:
      'The same loop pulled the other way. Each pass is a shade smaller than the last, so the picture recedes down a corridor rather than growing out of the frame. The vignette gives the corridor its walls.',
    patch: {
      fbMix: 0.9,
      fbGain: 1.25,
      fbZoom: 0.95,
      fbVign: 0.45,
    },
    mod: [{ target: 'fbZoom', source: 'sine', rateHz: 0.04, depth: 0.008 }],
  },
  {
    name: 'spiral',
    group: 'Feedback loops',
    blurb:
      'Three degrees of rotation a pass on top of a slight zoom. Either alone gives a ring or a corridor. The two together make the picture wind, because a generation lands rotated *and* displaced from the one under it.',
    patch: {
      fbMix: 0.9,
      fbGain: 1.22,
      fbZoom: 0.955,
      fbRotateDeg: 5,
    },
    // Through zero, so the wind reverses: the arms unwind, stall, and go back
    // the other way, which a fixed rotation never does.
    mod: [{ target: 'fbRotateDeg', source: 'sine', rateHz: 0.03, depth: 0.02 }],
  },
  {
    name: 'subcarrierComb',
    displayName: 'subcarrier comb',
    group: 'Feedback loops',
    blurb:
      'A mixer loop delayed 140 nanoseconds, two samples or half a subcarrier cycle. Each frame turns the subcarrier half a cycle as well, so the two cancel and every generation comes back in phase with the live picture, and the echoes stack their colour. The delay drifts by a fraction of a sample on a Lorenz attractor, which walks the stacked colour round the wheel with every colour control at rest.',
    patch: {
      cfbMix: 0.82,
      cfbGain: 0.98,
      cfbDelayUs: 0.14,
      chromaGain: 1.3,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'ringLoop',
    displayName: 'ring loop',
    group: 'Feedback loops',
    blurb:
      'The loop bus multiplied against the live picture instead of summed with it. Subcarrier against subcarrier lands colour at sum and difference phases neither frame contained, and every product goes round to be multiplied again, so the spectrum folds over itself generation after generation rather than settling.',
    patch: {
      cfbMix: 0.9,
      cfbGain: 1.014,
      cfbDelayUs: 2.095,
      cfbRing: 0.65,
      chromaGain: 1.2,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbRing', source: 'smooth', rateHz: 0.08, depth: 0.25 },
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'ringLadder',
    displayName: 'ring ladder',
    group: 'Feedback loops',
    blurb:
      'The loop offset two dozen lines a lap, with the return multiplied against the live program rather than summed into it. The offset and the delay stack generations down the frame in diagonal rungs. Both inputs to the multiplier sit on one crystal, so the products land as brightness, and where the program is dark the product is zero and the rung goes black. Each lap lands in phase with the one before, so the rungs keep the colour of the picture that drew them.',
    patch: {
      cfbMix: 0.8,
      cfbGain: 1.02,
      cfbDelayUs: 1.537,
      cfbLines: 24,
      cfbRing: 0.7,
      chromaGain: 1.4,
      cfbGenlock: 1,
    },
  },
  {
    name: 'ringStorm',
    displayName: 'ring storm',
    group: 'Feedback loops',
    blurb:
      'Feedback and a multiplier, with the depth of the multiply on a Lorenz attractor. Summed, a loop returns what it was given. Multiplied, every lap beats the last generation against the live one and folds in frequencies neither carried, then sends the products round to be multiplied again. The knob deciding between those two is driven by something that never returns to where it was, so the loop is never in the same regime twice, and the peak hold keeps each state on the glass long enough for the next one to multiply it.',
    patch: {
      cfbMix: 0.9,
      cfbGain: 1,
      cfbDelayUs: 0.838,
      cfbFraming: 1,
      cfbLines: 2,
      cfbRing: 0.55,
      cfbTrail: 0.8,
      chromaGain: 1.5,
      cfbGenlock: 1,
    },
    mod: [{ target: 'cfbRing', source: 'lorenz', rateHz: 0.6, depth: 0.45 }],
  },
  {
    name: 'ringOnTheBeat',
    displayName: 'beat ring',
    group: 'Feedback loops',
    blurb:
      'The same two mechanisms with the bass deciding between them. The loop rests as a plain echo, delayed, offset and summed, and every kick switches the multiplier in for as long as the envelope lasts, so the trails that were accumulating suddenly beat against the live frame and come back in sum-and-difference colour. It settles between hits, which is what makes the hits legible. Patch something with a low end into the audio input.',
    patch: {
      cfbMix: 0.72,
      cfbGain: 1.02,
      cfbDelayUs: 0.419,
      cfbFraming: 1,
      cfbLines: 3,
      cfbTrail: 0.6,
      chromaGain: 1.4,
      cfbGenlock: 1,
    },
    // The bass-onset follower rather than an LFO: this is the one control here
    // that should move on the music instead of on a clock.
    mod: [{ target: 'cfbRing', source: 'hit', rateHz: 1, depth: 0.7 }],
  },
  {
    name: 'invertedRungs',
    displayName: 'inverted rungs',
    group: 'Feedback loops',
    blurb:
      'The loop returning below zero, so every lap comes back as the opposite polarity of the one before it, dropped sixty lines each time. The frame fills with a stack of generations alternating positive and negative down the screen. The multiplier holds them apart. Summed, the alternating laps cancel into vertical smear and the copies stop being legible. Multiplied, each rung lands hard-edged and in a palette the rung above it did not have.',
    patch: {
      cfbMix: 0.78,
      cfbGain: -1.1,
      cfbDelayUs: 1.117,
      cfbLines: 60,
      cfbRing: 0.9,
      chromaGain: 1.6,
      cfbGenlock: 1,
    },
  },
  {
    name: 'flipChain',
    displayName: 'flip chain',
    group: 'Feedback loops',
    blurb:
      'The loop returning below zero and keyed on brightness, so only the lit subject goes round. Each lap comes back 3 µs to the right and inverted against the lap before it: the bright subject returns as a black copy, that copy returns bright, and the next black again. A chain of alternating black and bright copies trails anything lit, over a picture that is otherwise left alone. At positive gain the same chain piles up into a white-hot smear.',
    patch: {
      cfbMix: 0.78,
      cfbGain: -1.1,
      cfbDelayUs: 3,
      cfbKey: 1,
      cfbKeyLevel: 36,
      chromaGain: 1.6,
      cfbGenlock: 1,
    },
  },
  {
    name: 'ringInTheHighlights',
    displayName: 'highlight ring',
    group: 'Feedback loops',
    blurb:
      "The loop return keyed on brightness, so the multiply can only happen where the picture is already lit. Highlights grow scalloped trails sideways and everything under the slice, a dark subject or a saturated backing, stays photographic. That is the difference between feedback that follows the subject and feedback that floods the frame. Keyed and summed, the trail is a grey smear of the highlight itself. Keyed and multiplied, the same trail comes back through the spectrum, because the loop against the live picture lands at the sums and differences of the two pictures' frequencies.",
    patch: {
      cfbMix: 0.92,
      cfbGain: 1.02,
      cfbDelayUs: 1.1,
      cfbLines: 1,
      cfbRing: 1,
      cfbKey: 1,
      cfbKeyLevel: 50,
      cfbKeySoft: 10,
      chromaGain: 1.8,
      cfbGenlock: 1,
    },
  },
  {
    name: 'ringInTheShadows',
    displayName: 'shadow ring',
    group: 'Feedback loops',
    blurb:
      "The same key wired the other way up. The return is gated where the signal is low, so the multiply happens everywhere the picture is not lit. That is a bigger change than it sounds, because the key is watching a composite line and the darkest thing on a composite line is not a shadow. It is blanking and the sync tip. So the strongest return of every lap lands on the receiver's own timing reference. The frame shears and rolls while the shadows fill with product, and a lit subject sits through it photographic. The slice moves, so the boundary climbs the picture's own gradient instead of sitting where it was put.",
    patch: {
      cfbMix: 0.92,
      cfbGain: 1.14,
      cfbDelayUs: 0.8,
      cfbLines: 2,
      cfbRing: 1,
      cfbKey: -1,
      cfbKeyLevel: 32,
      cfbKeySoft: 14,
      chromaGain: 1.6,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbKeyLevel', source: 'smooth', rateHz: 0.06, depth: 0.18 },
    ],
  },
  {
    name: 'warpInTheHighlights',
    displayName: 'highlight warp',
    group: 'Feedback loops',
    blurb:
      "The same key on the varactor instead of the multiplier. What comes back is the highlight in the wrong place. The varactor pulls the loop's own delay by the brightness passing through it, and the key only lets the pulled return land where the picture was already lit. A lit subject tears sideways into ribbons that recolour as they go, every 70 ns of pull being another 90 degrees of hue, and a dark subject or a saturated backing sits through it in register. Feedback that displaces geometry, keyed so it displaces only what it was pointed at.",
    patch: {
      cfbMix: 0.8,
      cfbGain: 1.06,
      cfbDelayUs: 1,
      cfbLines: 1,
      cfbServoUs: 44,
      cfbKey: 1,
      cfbKeyLevel: 50,
      cfbKeySoft: 12,
      chromaGain: 1.3,
      cfbGenlock: 1,
    },
  },
  {
    name: 'warpInTheShadows',
    displayName: 'shadow warp',
    group: 'Feedback loops',
    blurb:
      "The varactor keyed the other way up, which lands it on the one thing a composite line keeps below every shadow: blanking, and the sync tip under that. The deepest part of the wire pulls the delay hardest, and now it is also the only part the key lets through, so the pull moves each line's sync into its neighbour's territory and the receiver's problems compound on their own. The frame shears into bands and rolls. A lit subject rides it photographic. The slice drifts, so which shadows are doing the pulling changes without anyone moving it.",
    patch: {
      cfbMix: 0.92,
      cfbGain: 1.12,
      cfbDelayUs: 0.8,
      cfbLines: 2,
      cfbServoUs: 36,
      cfbKey: -1,
      cfbKeyLevel: 30,
      cfbKeySoft: 14,
      chromaGain: 1.5,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbKeyLevel', source: 'smooth', rateHz: 0.05, depth: 0.16 },
    ],
  },
  {
    name: 'rungsInTheLight',
    displayName: 'highlight rungs',
    group: 'Feedback loops',
    blurb:
      'The inverted loop and its sixty-line drop, but keyed, so the ladder of alternating-polarity generations is only built where the picture is lit and the shadows underneath never join in. That makes the rungs hard. With the whole frame feeding back the positive and negative laps overlap into vertical smear. With only the lit areas feeding back, each rung stands against unfed picture and keeps its edge. A subject comes back as a stack of plates in polarities the plate above it did not have.',
    patch: {
      cfbMix: 0.8,
      cfbGain: -1.14,
      cfbDelayUs: 1.2,
      cfbLines: 60,
      cfbRing: 0.9,
      cfbKey: 1,
      cfbKeyLevel: 48,
      cfbKeySoft: 8,
      chromaGain: 1.6,
      cfbGenlock: 1,
    },
  },
  {
    name: 'ringingInTheHighlights',
    displayName: 'highlight resonance',
    group: 'Feedback loops',
    blurb:
      "A resonant network across the loop instead of a multiplier, brought just far enough that the round trip passes unity inside its band and the loop starts generating a pattern from nothing. Unkeyed, that pattern is the whole frame and the picture is gone. Keyed, the oscillation can only stand where the picture is bright, so a fine mesh grows on a white shirt and a lit window and stops at their edges, and the mesh is at the network's own frequency rather than anything in the scene. The rest of the picture is unaffected by the oscillation.",
    patch: {
      cfbMix: 0.7,
      cfbGain: 1.08,
      cfbDelayUs: 0.3,
      cfbLines: 1,
      cfbFilterMHz: 2.6,
      cfbFilterQ: 0.55,
      cfbFilterBoost: 1.1,
      cfbKey: 1,
      cfbKeyLevel: 58,
      cfbKeySoft: 8,
      chromaGain: 1.4,
      cfbGenlock: 1,
    },
    // The slice, not the network: the mesh keeps its pitch and changes how much
    // of the picture is allowed to carry it.
    mod: [
      { target: 'cfbKeyLevel', source: 'smooth', rateHz: 0.05, depth: 0.12 },
    ],
  },
  {
    name: 'chasingItsOwnColour',
    displayName: 'chroma-keyed loop',
    group: 'Feedback loops',
    blurb:
      'A chroma keyer in the loop return where the luma one was. The box slices the phase of the signal instead of its level, so what decides whether a region may keep regenerating is the colour it came back as. That makes it self-limiting, because the loop delay is a hue rotation. A region regenerates, its own return turns a little further round the wheel every lap, and at some lap it leaves the wedge and stops. The territory then goes to whatever has turned into the wedge behind it. Nothing draws the boundary, nothing holds it still, and the frame ends up shredded along its own colour edges rather than its brightness ones.',
    patch: {
      cfbMix: 0.9,
      cfbGain: 1.14,
      cfbDelayUs: 1.1,
      cfbLines: 1,
      cfbRing: 0.9,
      cfbKey: 1,
      cfbKeyAcceptDeg: 60,
      cfbKeyHueDeg: 180,
      cfbKeySoft: 10,
      chromaGain: 1.6,
      cfbGenlock: 1,
    },
  },
  {
    name: 'carvedByTheLivePicture',
    displayName: 'live-keyed trails',
    group: 'Feedback loops',
    blurb:
      "The keyer's key input moved off the loop return and onto program, so the boundary is drawn by what is in front of the camera now rather than by what the loop was doing a generation ago. The trails still grow and still come back through the spectrum, but they are cut off cleanly at the live subject's edge instead of smearing across it. The accumulation cannot follow a subject that moves, so a hand crossing the frame carves its own shape out of everything the loop has built. Compare it against the self-keyed version: same product, same delay, and the only difference is which cable the key is on.",
    patch: {
      cfbMix: 0.92,
      cfbGain: 0.92,
      cfbDelayUs: 1.1,
      cfbLines: 1,
      cfbRing: 1,
      cfbKey: 1,
      cfbKeyExt: 1,
      cfbKeyLevel: 50,
      cfbKeySoft: 10,
      chromaGain: 1.8,
      cfbGenlock: 1,
    },
  },
  {
    name: 'burnthrough',
    group: 'Feedback loops',
    blurb:
      "The runaway camera loop and the keyed mixer loop stacked in one signal path. The camera loop blooms toward white and the beam limiter drags it back down, which alone washes the whole picture to grey. The mixer loop after it keys on the live picture, so the bloom is cut off at the subject's edge and the trails that survive come back through the spectrum in colour.",
    patch: {
      fbMix: 0.55,
      fbGain: 1.12,
      fbZoom: 1.03,
      fbIris: 0.5,
      abl: 0.8,
      cfbMix: 0.92,
      cfbGain: 0.92,
      cfbDelayUs: 1.1,
      cfbLines: 1,
      cfbRing: 1,
      cfbKey: 1,
      cfbKeyExt: 1,
      cfbKeyLevel: 50,
      cfbKeySoft: 10,
      chromaGain: 1.8,
      cfbGenlock: 1,
    },
    mod: [{ target: 'fbGain', source: 'sine', rateHz: 0.08, depth: 0.08 }],
  },
  {
    name: 'theHoleTheSubjectKeeps',
    displayName: 'inverted live key',
    group: 'Feedback loops',
    blurb:
      'The live key inverted, so the loop is allowed everywhere the picture is not lit and the subject holds a clean hole in it. What fills the rest is generations of product beating against generations of product, which drains most of the colour out of itself and changes far faster than anything in the scene, fast enough that no two frames hold the same palette. The hole does not change. It is redrawn from live picture every frame, so it stays photographic and stays wherever the subject went, and the boundary between the two is the only still thing on the screen.',
    patch: {
      cfbMix: 0.93,
      cfbGain: 1.06,
      cfbDelayUs: 0.8,
      cfbLines: 2,
      cfbRing: 1,
      cfbKey: -1,
      cfbKeyExt: 1,
      cfbKeyLevel: 42,
      cfbKeySoft: 12,
      chromaGain: 1.6,
      cfbGenlock: 1,
    },
  },
  {
    name: 'itOnlyEatsTheRed',
    displayName: 'red hue key',
    group: 'Feedback loops',
    blurb:
      "Both of the keyer's connectors at once: it slices hue rather than level, and it slices the live picture rather than the loop's own past. So the loop is confined to a colour (103 degrees is where red lands on the wheel the subcarrier carries) and confined to wherever that colour is right now. A red chair goes to rainbow striping and everything green or neutral beside it stays a photograph, with no mask anywhere and nothing tracking anything. Move the key hue and the loop switches to a different part of the room.",
    patch: {
      cfbMix: 0.94,
      cfbGain: 1.16,
      cfbDelayUs: 1.1,
      cfbLines: 1,
      cfbRing: 1,
      cfbKey: 1,
      cfbKeyExt: 1,
      cfbKeyAcceptDeg: 40,
      cfbKeyHueDeg: 103,
      cfbKeySoft: 10,
      chromaGain: 1.7,
      cfbGenlock: 1,
    },
  },
  {
    name: 'theFaceStaysOutOfIt',
    displayName: 'skin-keyed chroma loop',
    group: 'Feedback loops',
    blurb:
      'A loop that returns only its colour, behind a hue keyer that slices the live picture and is turned inside out, so the loop tints everything except one wedge of hue. The wedge sits at 123 degrees, the I axis, which is where skin lands on the wheel the subcarrier carries and why NTSC gave the I channel the wider band. A face stays a photograph while the room around it feeds back, with no mask and nothing tracking it. On the camera page a tap moves the wedge to the colour under the finger.',
    patch: {
      cfbMix: 0.88,
      cfbGain: 1.02,
      cfbDelayUs: 0.35,
      cfbLines: 2,
      cfbReturn: 1,
      cfbRing: 1,
      cfbRingSrc: 1,
      cfbKey: -1,
      cfbKeyExt: 1,
      cfbKeyAcceptDeg: 22,
      cfbKeyHueDeg: 123,
      cfbKeySoft: 8,
      chromaGain: 1.8,
      crtSat: 1.2,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
  },
  {
    name: 'theWrongClock',
    displayName: 'fast read clock',
    group: 'Feedback loops',
    blurb:
      "The loop's frame store read out three thousandths fast. Every line is stretched from where it started, which on its own is a small squeeze. But the subcarrier is in the samples being re-clocked, so the carrier comes back off the lattice the decoder measures against and hue turns further the further a sample sits from the line start. One pass is a rainbow fanning left to right across the picture. The next pass re-clocks the picture that came out of the first, so the fan opens again, and again, until the right-hand side has been round the wheel several times while the left edge is still the colour it started. Neither loop's geometry knobs do this and no lens could. A camera moves a picture, and a clock rewrites where its colour sits while it moves it.",
    patch: {
      cfbMix: 0.85,
      cfbGain: 1.02,
      cfbClockPct: 0.3,
      cfbDelayUs: 0.279,
      cfbLines: 1,
      chromaGain: 1.9,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbClockPct', source: 'smooth', rateHz: 0.04, depth: 0.06 },
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'clockAndCrystal',
    displayName: 'rainbow smear',
    group: 'Feedback loops',
    blurb:
      'The read clock fans hue along every line, and a second crystal is what makes the hue there is to fan. One lap invents colour out of brightness on an oscillator the house reference has no hold over. The next lap reads that colour back at a rate half a percent off the one it was written at, so what arrived on a single phase comes out spread along the line, further round the wheel the further a sample sits from the line start. Then the modulator works on the spread. Two boxes writing hue by different arithmetic, each of them handed what the other did a lap ago.',
    patch: {
      cfbMix: 0.85,
      cfbGain: 1.02,
      cfbClockPct: 0.5,
      cfbDelayUs: 0.15,
      cfbLines: 1,
      cfbRing: 0.95,
      cfbRingSrc: 1,
      cfbCarrierKHz: 16,
      chromaGain: 1.8,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
    // The width of the fan: how far each line is stretched from its own start,
    // and with it how far round the wheel the right-hand edge sits from the
    // left one.
    mod: [
      { target: 'cfbClockPct', source: 'smooth', rateHz: 0.04, depth: 0.06 },
    ],
  },
  {
    name: 'livingCells',
    displayName: 'living cells',
    group: 'Feedback loops',
    blurb:
      "An old tube camera filming its own screen through a worn tape. The charge a bright shape leaves on each tube pulls the reading beam over the shape's edge, so every lap swells the last lap's shapes until they round off and press together into cells, in deep colours taken from the picture. The luma tube's glass keeps a slow negative of whatever has been bright, which puts each cell out after a moment, and new ones come up where the glass has rested. The live picture shows through underneath.",
    patch: {
      fbMix: 0.6,
      fbGain: 2,
      fbZoom: 1.004,
      fbShiftX: 0.006,
      fbFocus: 3,
      fbBlack: 0.04,
      fbKnee: 1,
      fbHalo: 1.35,
      fbHaloPx: 17,
      fbPullPx: 7,
      fbStick: 1,
      fbStickS: 0.3,
      fbLag: 0.5,
      fbComet: 0.5,
      crtBloom: 0.5,
      crtHalation: 0.4,
      scanBloom: 0.4,
      crtSat: 1.3,
      chromaGain: 1.5,
      colorUnderMix: 1,
      noiseIre: 3,
      chromaNoiseIre: 7,
      underJitterDeg: 5,
      lumaMHz: 2.6,
      demodMHz: 0.45,
      tbWowNs: 500,
      headSwitchNoise: 0.8,
      headSwitchShiftUs: 1.5,
      dropoutRate: 8,
      dropoutLenUs: 9,
      hvSagUs: 5,
      hvRing: 0.6,
      abl: 0.6,
      agc: 0.6,
      syncSlicer: 2,
      hHold: 0.25,
      killThresh: 0,
    },
  },
  {
    name: 'colourInTheDark',
    displayName: 'colour in the dark',
    group: 'Feedback loops',
    blurb:
      "The separator's chroma wire round the loop and the live brightness taken from the picture, so only the colour is fed back. Each lap lands in phase, so hue accumulates lap after lap while the picture under it stays sharp and current, and the delay drifts by a fraction of a sample to walk that colour round the wheel. What builds up is colour detached from the thing that cast it, drifting across a subject that has not moved. Nothing is smeared, because brightness never enters the loop: the edges are as crisp as the source and the colour on them is minutes old. The slice is on nothing here and the key is out.",
    patch: {
      cfbMix: 0.88,
      cfbGain: 1.02,
      cfbDelayUs: 0.419,
      cfbLines: 2,
      cfbReturn: 1,
      chromaGain: 2.2,
      crtSat: 1.3,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'greyUnderTheColour',
    displayName: 'luma-only loop',
    group: 'Feedback loops',
    blurb:
      "The other wire off the same separator, with the live colour recombined over it. Brightness alone goes round, so the trails a moving subject leaves are grey rungs stacking four lines up a lap, and the colour laid over them is the picture's own, current and in the wrong place, because it belongs to where the subject is now rather than to the ladder of where it was. The sync tip is on the luma wire too, so this return still disturbs the receiver. The accumulation pulls at where each line starts, and the ladder tears along with the picture instead of sitting behind it.",
    patch: {
      cfbMix: 0.9,
      cfbGain: 1.014,
      cfbDelayUs: 0.14,
      cfbLines: -4,
      cfbReturn: 2,
      cfbTrail: 0.45,
      hHold: 0.5,
      chromaGain: 1.3,
      noiseIre: 1.5,
      cfbGenlock: 0.6,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'noColourToTrade',
    displayName: 'luma ring mod',
    group: 'Feedback loops',
    blurb:
      "The separator's luma wire round the loop, into the ring modulator's own oscillator. That arrangement trades a picture's light for its hue and its hue for its light, and the trade needs both — this return carries one. Brightness and the sync tip go round; the separator took the colour off before the loop ever saw it. So every lap lifts brightness up into the chroma band and no lap has any colour to bring back down, and the invented hue accumulates because nothing is spending it. Over the top of it the recombiner lays the live picture's own colour, current and in the right place, on a wash the machine made out of where the light used to be.",
    patch: {
      cfbMix: 0.9,
      cfbGain: 1.02,
      cfbDelayUs: 0.5,
      cfbLines: 2,
      cfbReturn: 2,
      cfbRing: 0.9,
      cfbRingSrc: 1,
      cfbCarrierKHz: 6,
      chromaGain: 1.6,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
  },
  {
    name: 'theLightIsALapBehind',
    displayName: 'chroma ring mod',
    group: 'Feedback loops',
    blurb:
      "The other wire off the same separator, so the loop carries the colour and the live picture supplies the brightness, and the modulator then trades the two. What it lifts into the chroma band is brightness that arrived this frame. What it drops down into brightness is the colour that has been round the loop, turning through the delay's rotation the whole way. So the frame's light is a record of hue that is seconds old and its hue is a record of light that is now, and a subject crossing the picture writes its shape into the colour and reads it back out as brightness a lap later.",
    patch: {
      cfbMix: 0.88,
      cfbGain: 1.02,
      cfbDelayUs: 0.35,
      cfbLines: 2,
      cfbReturn: 1,
      cfbRing: 1,
      cfbRingSrc: 1,
      chromaGain: 1.8,
      crtSat: 1.2,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
  },
  {
    name: 'lightBecomesHue',
    displayName: 'modulator loop',
    group: 'Feedback loops',
    blurb:
      "The ring modulator's other input taken off the program and put on the box's own subcarrier oscillator, which turns the bridge into an encoder's chroma modulator. Against a carrier at 3.58 MHz the return's brightness is translated up into the chroma band, where the decoder can only read it as colour, and the return's own colour is translated down to where it is read as brightness. Each lap trades the two: a lit face comes back as a saturated field, that field comes back as light, and the light is translated again. What settles out is a picture drawn entirely in colours nothing in the room has, arranged exactly where the brightness was. Multiplied against the program instead, this same knob makes none of it. Both sides are on one crystal there, and their products land where the chroma filter discards them.",
    patch: {
      cfbMix: 0.9,
      cfbGain: 1,
      cfbDelayUs: 0.4,
      cfbLines: 1,
      cfbRing: 0.9,
      cfbRingSrc: 1,
      chromaGain: 1.5,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
  },
  {
    name: 'theSecondCrystal',
    displayName: 'detuned modulator',
    group: 'Feedback loops',
    blurb:
      'The same modulator with its oscillator pulled twelve kilohertz off the house crystal. On frequency the colour it makes out of brightness lands on one phase, so the loop comes back monochrome in a hue you picked. Off frequency the phase it writes with ramps continuously through the frame, so the invented colour turns along every line and further down every line after it, and the whole picture barber-poles through the wheel at a rate the detune sets. It is a crystal in another box, so nothing pulls it back into step. Because the loop re-modulates its own output, the hue a region arrives at is the hue it was given a lap ago turned again by however far the two crystals have drifted since. The detune wanders, so the pitch of the barber pole leans while it runs.',
    patch: {
      cfbMix: 0.84,
      cfbGain: 1.02,
      cfbDelayUs: 0.9,
      cfbLines: -3,
      cfbRing: 1,
      cfbRingSrc: 1,
      cfbCarrierKHz: 12,
      chromaGain: 1.8,
      noiseIre: 1.5,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbCarrierKHz', source: 'smooth', rateHz: 0.05, depth: 0.06 },
    ],
  },
  {
    name: 'keyedOnWhatItMade',
    displayName: 'modulator hue key',
    group: 'Feedback loops',
    blurb:
      'The modulator paints a hue out of brightness and the keyer is set to that hue, so the only thing allowed to keep regenerating is colour the box invented a lap ago. It cannot hold on to any of it. The loop delay turns every return a little further round the wheel, so a region feeds itself until its own product leaves the acceptance wedge and stops there, and the territory goes to whatever has turned into the wedge behind it. Nothing in front of the camera decides where those boundaries fall. What decides is how long ago each patch of screen was manufactured.',
    patch: {
      cfbMix: 0.9,
      cfbGain: 1.1,
      cfbDelayUs: 1,
      cfbLines: 1,
      cfbRing: 1,
      cfbRingSrc: 1,
      cfbCarrierKHz: 5,
      cfbKey: 1,
      cfbKeyAcceptDeg: 55,
      cfbKeyHueDeg: 200,
      cfbKeySoft: 10,
      chromaGain: 1.6,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
  },
  {
    name: 'layeredByBrightness',
    displayName: 'DG/DP loop',
    group: 'Feedback loops',
    blurb:
      "The loop's frame store taps the bus after the tape, so the amplifier bent against brightness is inside the loop and every lap goes through it again. A delay at 3.58 MHz is a phase shift, so the hue rotation the loop delay applies stops being one number and becomes a function of the light each part of the trail carries. A lit edge turns further per generation than the shadow beside it, and after four or five laps one trail has separated into layers ordered by how bright each layer started. The differential gain alongside it drains the highlights' saturation as they go, so the layers differ in how much colour they have as well as which. The far end of a bright trail arrives pale and rotated where the dark end is still deep and near where it began.",
    patch: {
      cfbMix: 0.8,
      cfbGain: 1.01,
      cfbDelayUs: 0.55,
      cfbLines: 3,
      diffPhaseDeg: 42,
      diffGain: 0.4,
      chromaGain: 1.7,
      noiseIre: 1.5,
      cfbGenlock: 1,
    },
    // The bend walked slowly, because what this look is about only shows as the
    // layer spacing changes: the trail restacks itself while nothing in front
    // of the camera has moved.
    // Base and depth both inside the control: 55 with a depth of 0.3 swings
    // 36 degrees on a span that ends at 60, so it would spend much of its run
    // pinned there — a routing against a clamp is a routing that is not
    // running (docs/CURATION.md).
    mod: [
      { target: 'diffPhaseDeg', source: 'smooth', rateHz: 0.05, depth: 0.15 },
    ],
  },
  {
    name: 'intermodLoop',
    displayName: 'intermod loop',
    group: 'Feedback loops',
    blurb:
      "A tuner off channel feeding a loop that taps the bus behind it. With the sound carrier out of its trap the video detector multiplies it against everything else on the wire, so chroma comes back at 920 kHz and 920 kHz picture detail comes back at 3.58 MHz, where the decoder reads it as colour. That much is a mistuned set. The loop makes the look: the manufactured colour is on the bus when the frame store captures, so next lap it is picture, and the detector multiplies it again. Each generation folds the last one's invented chroma back through the same arithmetic. Fine detail rainbows, the rainbow becomes detail, and the herringbone the loose carrier lays over everything goes round with it.",
    patch: {
      cfbMix: 0.88,
      cfbGain: 1,
      cfbDelayUs: 0.978,
      cfbLines: -2,
      rfMistuneMHz: 1.4,
      chromaGain: 1.8,
      noiseIre: 2,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'rfMistuneMHz', source: 'smooth', rateHz: 0.04, depth: 0.15 },
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'whereTheProductsLand',
    displayName: 'skewed-axis ring',
    group: 'Feedback loops',
    blurb:
      'A ring loop read by a decoder whose colour reference has drifted. The multiplier fills the bus with products at phases neither frame was carrying, and the two demodulators that have to make colour out of them are no longer 90 degrees apart, so the plane those products land on is sheared rather than turned. Hues that were opposite stop being opposite. Some of what the loop makes arrives at full strength, its neighbour a few degrees round arrives as a colour nothing in the room has, and the pair that would have cancelled reinforce instead. The guns are left to hit their own rails, so whatever survives the shear arrives fluorescent. The axis drifts through quadrature and out the far side where the plane folds through itself, which is the same loop being read two incompatible ways while nothing about the loop changes.',
    patch: {
      cfbMix: 0.84,
      cfbGain: 1,
      cfbDelayUs: 1.2,
      cfbLines: 2,
      cfbRing: 0.85,
      // The multiplier on its oscillator, not on the program. Against the
      // program both sides share one crystal and the products land where the
      // chroma filter throws them away — measured at sat 0.032 on a
      // monochrome source, which is a sheared demodulator handed nothing to
      // shear. On the oscillator the same patch reads 0.318.
      cfbRingSrc: 1,
      demodAxisDeg: 34,
      matrixClip: 1,
      chromaGain: 1.8,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
    // 0.38 of a 180-degree span is 68 degrees either way, which from a base of
    // 34 spends a third of the sine below zero and clamped there.
    mod: [
      { target: 'demodAxisDeg', source: 'sine', rateHz: 0.03, depth: 0.15 },
    ],
  },
  {
    name: 'shearedAndStacked',
    displayName: 'sheared and stacked',
    group: 'Feedback loops',
    blurb:
      'The modulator on its own oscillator with the loop stepping twenty lines a lap, so the frame fills with bands and each band down it has been through the bridge one more time than the one above: light, then hue, then light again. The demodulator reading them sits off quadrature, so the plane the products land on is sheared, and two bands one trade apart arrive in colours with no relation to each other. The offset walks, which re-lays the whole stack at a new pitch while the trading carries on underneath it.',
    patch: {
      cfbMix: 0.82,
      cfbGain: 1.02,
      cfbDelayUs: 1.1,
      cfbLines: 20,
      cfbRing: 0.95,
      cfbRingSrc: 1,
      cfbCarrierKHz: 4,
      demodAxisDeg: 62,
      chromaGain: 1.7,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
    // The offset, walked slowly. A band's colour says how many trades deep it
    // is, so moving where the bands fall re-dates every one of them.
    mod: [
      { target: 'cfbLines', source: 'triangle', rateHz: 0.03, depth: 0.05 },
    ],
  },
  {
    name: 'servoWarp',
    displayName: 'servo warp',
    group: 'Feedback loops',
    blurb:
      "A varactor on the loop's own delay, driven by the video going through it. Bright picture pulls its own timebase, so the frame that comes back is bent where it was lit. The bend is a map of the last generation's brightness, which is why it moves with the picture instead of across it.",
    patch: {
      cfbMix: 0.74,
      cfbGain: 1.02,
      cfbDelayUs: 1.2,
      cfbServoUs: 34,
      cfbGenlock: 0.85,
    },
    // Through zero again: the pull reverses, so the warp leans one way, flattens
    // and leans back.
    mod: [{ target: 'cfbServoUs', source: 'sine', rateHz: 0.05, depth: 0.3 }],
  },
  {
    name: 'bothLoops',
    displayName: 'dual loop',
    group: 'Feedback loops',
    blurb:
      "Camera and mixer running at once, each modest. The optical loop's own camera can only do what a lens can (zoom, rotate, cut a black level) and the electrical one carries the subcarrier round with it, so the two disagree about what the picture is and the disagreement is the look.",
    patch: {
      fbMix: 0.8,
      fbGain: 1.15,
      fbZoom: 1.014,
      fbRotateDeg: -1.5,
      cfbMix: 0.8,
      cfbGain: 1.04,
      cfbDelayUs: 1.537,
      cfbGenlock: 1,
      chromaGain: 1.15,
    },
    // One routing, on the optical half only. Walking both at once makes a look
    // that never holds still long enough to read as either machine.
    mod: [{ target: 'fbZoom', source: 'smooth', rateHz: 0.05, depth: 0.03 }],
  },
  {
    name: 'runaway',
    group: 'Feedback loops',
    blurb:
      'A camera loop pushed past unity with the beam limiter working against it. The picture blooms toward white, the limiter senses the beam current and pulls the drive down, and the loop climbs again: a cycle set by two servos disagreeing rather than by anything on screen. The auto-iris is in the loop too, hunting, so the bloom never reaches the same brightness twice.',
    patch: {
      fbMix: 0.8,
      fbGain: 1.2,
      fbZoom: 1.03,
      fbIris: 0.7,
      abl: 0.8,
      chromaGain: 1.2,
    },
    // Slow, and through the region where the loop crosses unity: above it the
    // structure breeds, below it decays, and the look is the crossing.
    mod: [{ target: 'fbGain', source: 'sine', rateHz: 0.08, depth: 0.12 }],
  },
  {
    name: 'syncInTheLoop',
    displayName: 'rolling loop',
    group: 'Feedback loops',
    blurb:
      'The picture already coming apart before the camera gets to it. The vertical hold is marginal, so what the loop photographs is a frame mid-roll, and it feeds the roll back in to be photographed again. The seam accumulates instead of passing through, and the loop ends up holding several rolls at once at different ages.',
    patch: {
      fbMix: 0.85,
      fbGain: 1.12,
      fbZoom: 1.02,
      vHold: 0.06,
      vFreqHz: 59.85,
      hHold: 0.4,
      chromaGain: 1.3,
    },
    // A hold this marginal does not drift steadily — it wanders, and the roll
    // rate wanders with it, which is what keeps the stack of seams uneven.
    mod: [{ target: 'vFreqHz', source: 'smooth', rateHz: 0.06, depth: 0.02 }],
  },
  {
    name: 'lorenzLoop',
    displayName: 'Lorenz loop',
    group: 'Feedback loops',
    blurb:
      "The mixer loop's delay driven by a Lorenz attractor over a fraction of a sample. Each lap lands within a few tens of degrees of in phase, so the two-microsecond echoes keep their colour, and the attractor walks that colour round the wheel on a path that never repeats and never settles.",
    patch: {
      cfbMix: 0.82,
      cfbGain: 1.02,
      cfbDelayUs: 1.956,
      cfbLines: 1,
      chromaGain: 1.4,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'strobeBloom',
    displayName: 'strobe bloom',
    group: 'Feedback loops',
    blurb:
      'The beam cut for most of each cycle and let through in flashes, inside a loop running above unity. The loop photographs the dark frames as well as the lit ones, so instead of running steady it pumps at the strobe rate, and the phosphor is long enough that each flash is still on the glass when the next one lands.',
    patch: {
      strobeHz: 6,
      strobeMs: 40,
      fbMix: 0.82,
      fbGain: 1.16,
      fbZoom: 1.025,
      phosphor: 0.92,
      chromaGain: 1.3,
    },
    // Sample and hold rather than an LFO: the rate should jump to a new value
    // and sit there, because a strobe sliding continuously through its rates
    // reads as a broken strobe rather than as one being played.
    mod: [{ target: 'strobeHz', source: 'hold', rateHz: 0.4, depth: 0.3 }],
  },
  // The eight below are one round, and they share a premise worth stating once:
  // the camera loop's round trip is a whole encode/decode generation. The
  // return re-enters at `compose`, ahead of the encoder, so the encoder, the
  // channel, the receiver and the tube face are all inside the lap and each
  // applies once per generation. Only the camera's own knobs are lens-like.
  // Everything the set does wrong is in there with them, and a fault a still
  // picture wears once is a fault the loop applies to its own output forever.
  // docs/CURATION.md carries the round these came out of, including the nine
  // that put a tape fault in the *mixer* loop instead and all came back grey.
  //
  // The trap that follows from the same fact: `chromaGain` and `crtSat` are
  // inside that lap, so in a camera loop they multiply once per generation
  // where in a mixer loop they trim once. None of these carries either, and
  // 1.4 on one of them is not a trim — it is a chroma gain of ten by the fifth
  // lap, which pins the picture to the primaries and flattens its luma with it.
  {
    name: 'beamBendsItsOwnScan',
    displayName: 'beam sag',
    group: 'Feedback loops',
    blurb:
      'Beam-current sag inside the optical loop. Bright picture loads the supply, which drags the scan sideways and lets the raster swell around the load. The camera photographs the bent frame, and the brightness of that frame decides where the next lap bends. Zoom, rotation and shift are the only geometry a camera loop is usually given, and all three are affine: a generation lands scaled and turned, so what it settles into is a tunnel or a spiral. A supply under load is not affine. The displacement field here is the picture one generation back, so the raster bows around whatever was bright a lap ago and never settles into a tunnel.',
    patch: {
      hvSagUs: 25,
      hvRing: 0.55,
      abl: 0.2,
      fbMix: 0.9,
      fbGain: 1.28,
      fbZoom: 0.965,
      fbVign: 0.08,
      fbBlack: 0.015,
      fbKnee: 0.75,
    },
    // The vignette and the black cut are nearly out on purpose: a bend pushes
    // content off the raster and none of it comes back, so this loop loses
    // light every lap before anything else takes any. Smooth noise on the
    // depth, because a supply drifts and never repeats.
    mod: [{ target: 'hvSagUs', source: 'smooth', rateHz: 0.06, depth: 0.15 }],
  },
  {
    name: 'flagOnEveryLap',
    displayName: 'flagging loop',
    group: 'Feedback loops',
    blurb:
      'The hook a set throws into the top few lines coming out of vertical retrace, inside the loop. Every generation lands with its top displaced further than its bottom, on a generation that was already displaced, so the skew adds where a zoom would only have multiplied. What builds is an arch: lines near the top have been bent five or six times over and lines near the bottom hardly at all, with a hard bright rim where the two meet that the loop redraws every lap.',
    patch: {
      bendUs: 34,
      bendShape: 0,
      bendPeriod: 120,
      fbMix: 0.9,
      fbGain: 1.22,
      fbZoom: 0.965,
      fbVign: 0.12,
      fbBlack: 0.02,
      fbKnee: 0.65,
      chromaGain: 1.15,
    },
    mod: [{ target: 'bendUs', source: 'sine', rateHz: 0.04, depth: 0.1 }],
  },
  {
    name: 'colourKeepsWalking',
    displayName: 'late chroma spin',
    group: 'Feedback loops',
    blurb:
      "Chroma running late against luma inside the loop, in a transport that is mostly rotation. One pass puts a subject's colour a fraction of a microsecond to the right of the shape it belongs to. The next pass turns that displaced colour six degrees and moves it the same distance right of where it now is, so the colour winds away from its own object into a spiral whose arms are ordered by age. The luma stays where the camera put it, which is what makes the separation legible.",
    patch: {
      ycDelayNs: 700,
      fbMix: 0.9,
      fbGain: 1.16,
      fbZoom: 0.985,
      fbRotateDeg: 6,
      fbVign: 0.3,
      fbBlack: 0.03,
    },
    mod: [
      { target: 'ycDelayNs', source: 'triangle', rateHz: 0.03, depth: 0.12 },
    ],
  },
  {
    name: 'shearedEveryGeneration',
    displayName: 'skewed demod loop',
    group: 'Feedback loops',
    blurb:
      'The two synchronous demodulators thirty-five degrees off quadrature, inside the loop. The plane the colour lands on is sheared instead of turned, so hues that were opposite stop being opposite and the pair that would have cancelled reinforce. Then the loop hands what that made back to be sheared again. Skewed-axis ring shears a mixer loop full of ring products; here the shear is the whole mechanism, applied once a lap to a picture that keeps coming back.',
    patch: {
      demodAxisDeg: 55,
      fbMix: 0.9,
      fbGain: 1.16,
      fbZoom: 0.955,
      fbVign: 0.3,
      chromaGain: 1.05,
    },
    // 0.12 of a 180-degree span is 22 degrees either side of 55, which stays
    // clear of both ends and of quadrature, where the shear stops.
    mod: [
      { target: 'demodAxisDeg', source: 'sine', rateHz: 0.03, depth: 0.12 },
    ],
  },
  {
    name: 'encoderWiredBackwards',
    displayName: 'inverted encoder',
    group: 'Feedback loops',
    blurb:
      'Active video inverted at the encoder, sync tip left alone, inside a rotating loop. Every lap is the negative of the lap under it, so what comes back is a stack of generations alternating polarity, and the transport turns each one a couple of degrees further than the last. It draws a pinwheel of hard light and dark wedges with the live picture at the hub. The raster is untouched throughout: the inversion is on the picture and not on the waveform the receiver locks to, which is what separates this from a polarity flip on the cable.',
    patch: {
      invert: 1,
      fbMix: 0.88,
      fbGain: 1.14,
      fbZoom: 0.945,
      fbRotateDeg: 2.4,
      fbVign: 0.4,
      fbBlack: 0.05,
      fbKnee: 0.6,
    },
    // Without a rotation this converges: concentric rings, and a strip four
    // seconds long that barely changes. The wedges are the rotation.
    mod: [{ target: 'fbRotateDeg', source: 'sine', rateHz: 0.03, depth: 0.02 }],
  },
  {
    name: 'wheelBehindTheSubject',
    displayName: 'tint spiral',
    group: 'Feedback loops',
    blurb:
      "The set's tint knob inside the loop, with the round trip held just under unity. Every lap decodes the picture with the colour reference turned another thirty degrees, so a ring of the accumulation says how many generations old it is by what colour it is. Under unity the structure decays about as fast as it builds, which is what leaves the live picture in front of the wheel instead of underneath it. Take the gain past unity and the subject goes.",
    patch: {
      tintDeg: 30,
      fbMix: 0.8,
      fbGain: 1.2,
      fbZoom: 0.96,
      fbRotateDeg: 1.5,
      fbVign: 0.2,
      fbBlack: 0.03,
      fbKnee: 0.7,
    },
    mod: [{ target: 'tintDeg', source: 'smooth', rateHz: 0.05, depth: 0.08 }],
  },
  {
    name: 'handOnTheChassis',
    displayName: 'shorted loop',
    group: 'Feedback loops',
    blurb:
      "A wire from ground held on the chroma demodulator's reference network, about a contact a second, over a loop that is otherwise a clean collapse. Between contacts it runs photographic. While the metal is down the set stops trusting the burst and its two demodulators stop being ninety degrees apart, and the loop keeps what that made for several seconds after the hand has moved on. The gaps are exponential, so two bites land together and then nothing for a second and a half, and no two of them land on the same accumulation.",
    patch: {
      clipHz: 1.2,
      clipPoint: 3,
      clipBite: 0.95,
      clipDwellMs: 140,
      clipChatter: 0.5,
      fbMix: 0.9,
      fbGain: 1.18,
      fbZoom: 0.95,
      fbVign: 0.35,
      fbBlack: 0.04,
    },
  },
  {
    name: 'colourWalksOffTheEdges',
    displayName: 'late chroma loop',
    group: 'Feedback loops',
    blurb:
      'A camera loop a little under unity, pointed at a set whose chroma runs half a microsecond behind its luma, on colour-under tape. Every lap prints the colour another half microsecond to the right of the edge that cast it, so hue smears off whatever moves while the brightness stays sharp. The chroma delay wanders on a Lorenz attractor, and the smear stretches and shrinks with it.',
    patch: {
      chromaGain: 1.4,
      colorUnderMix: 1,
      ycDelayNs: 490,
      fbMix: 0.75,
      fbZoom: 1.004,
      fbGain: 1.05,
      fbFocus: 0,
    },
    mod: [{ target: 'ycDelayNs', source: 'lorenz', rateHz: 0.2, depth: 0.1 }],
  },
  {
    name: 'colourInPieces',
    displayName: 'colour in pieces',
    group: 'Feedback loops',
    blurb:
      'The same late-chroma camera loop into a set with its colour killer off, its burst-lock loops thirty and forty lines slow, and differential phase turning hue with brightness. The decoder chases colour that every lap moves further off its edge and never catches it, so the frame breaks into slabs of red and green that follow the subject around.',
    patch: {
      chromaGain: 1.4,
      matrixClip: 1,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      colorUnderMix: 1,
      ycDelayNs: 490,
      diffGain: 0.4,
      diffPhaseDeg: 40,
      fbMix: 0.75,
      fbZoom: 1.004,
      fbGain: 1.05,
      fbFocus: 0,
    },
    mod: [
      { target: 'ycDelayNs', source: 'lorenz', rateHz: 0.2, depth: 0.1 },
      { target: 'diffPhaseDeg', source: 'lorenz', rateHz: 0.15, depth: 0.15 },
    ],
  },
  {
    name: 'shadowsHalfDecoded',
    displayName: 'half-decoded shadows',
    group: 'Feedback loops',
    blurb:
      "A mixer loop keyed to the dark parts of the picture and stepped four lines a lap, on a scrambled channel the set is half managing to decode. The receiver's burst lock lags the scrambler, so the shadows come round blue, violet and green, climb the frame in rungs, and keep the wrong colour while the highlights stay as they were shot.",
    patch: {
      chromaGain: 1.4,
      burstLock: 0.65,
      matrixClip: 0.5,
      scDetuneKHz: 0.03,
      killThresh: 5,
      accLagLines: 15,
      afpcLagLines: 20,
      hHold: 0.32,
      syncSlicer: 1,
      hvSagUs: 7,
      hvRing: 0.35,
      hDetuneHz: 2,
      scramble: 0.35,
      noiseIre: 2.5,
      agc: 0.35,
      cfbMix: 0.9,
      cfbGain: 1.05,
      cfbDelayUs: 0.14,
      cfbLines: 4,
      cfbKey: -0.7,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.000025 },
    ],
  },
  {
    name: 'negativeZebra',
    displayName: 'negative zebra',
    group: 'Feedback loops',
    blurb:
      'The same shadow-keyed loop on an SSAVI channel, whose scrambler inverts the picture on some lines and not others. The loop feeds those inverted lines back into the shadows four lines higher every lap, so the dark parts of the picture fill with black-and-white stripes that climb over a pale, negative-tinted subject.',
    patch: {
      chromaGain: 1.4,
      matrixClip: 0.5,
      killThresh: 1,
      accLagLines: 15,
      afpcLagLines: 20,
      hHold: 0.3,
      hvSagUs: 7,
      hvRing: 0.35,
      hDetuneHz: 1,
      scramble: 0.43,
      scrambleMode: 2,
      noiseIre: 2.5,
      agc: 0.3,
      cfbMix: 0.9,
      cfbGain: 1.05,
      cfbDelayUs: 0.14,
      cfbLines: 4,
      cfbKey: -0.7,
      cfbGenlock: 1,
    },
  },
  {
    name: 'acidZebra',
    displayName: 'acid zebra',
    group: 'Feedback loops',
    blurb:
      "The shadow-keyed loop on an Oak Sigma channel, into a set with its colour killer off and its burst-lock loops thirty and forty lines slow. The scrambler's inverted lines climb the shadows four lines a lap in black-and-white rungs, and the decoder, chasing a burst it cannot hold, paints the negative picture around them lime, yellow and green.",
    patch: {
      chromaGain: 2,
      burstLock: 0.65,
      matrixClip: 1,
      scDetuneKHz: 0.03,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      hHold: 0.32,
      vFreqHz: 60.7,
      hvSagUs: 7,
      hvRing: 0.35,
      hDetuneHz: 2,
      scramble: 0.5,
      scrambleMode: 7,
      noiseIre: 2.5,
      agc: 0.2,
      cfbMix: 0.9,
      cfbGain: 1.05,
      cfbDelayUs: 0.14,
      cfbLines: 4,
      cfbKey: -0.7,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.000025 },
      { target: 'rfMistuneMHz', source: 'lorenz', rateHz: 0.3, depth: 0.05 },
      { target: 'vFreqHz', source: 'lorenz', rateHz: 0.1, depth: 0.0002 },
    ],
  },
  {
    name: 'combedByAMagnet',
    displayName: 'combed by a magnet',
    group: 'Feedback loops',
    blurb:
      'A camera pointed at its own screen, through a tube that rings every highlight with dark, so the loop grows into stripes. A magnet wanders over the glass and turns slowly from one pole to the other. It twists the screen a little and the camera films that again on every lap, so the stripes comb out straight, curl round the magnet and curl back the other way.',
    patch: {
      colorUnderMix: 1,
      underJitterDeg: 5,
      lumaMHz: 2.6,
      demodMHz: 0.45,
      killThresh: 0,
      hvRing: 0.6,
      abl: 0.6,
      agc: 0.6,
      syncSlicer: 2,
      hHold: 0.25,
      chromaNoiseIre: 7,
      noiseIre: 3,
      tbWowNs: 500,
      headSwitchNoise: 0.8,
      headSwitchShiftUs: 1.5,
      dropoutRate: 8,
      dropoutLenUs: 9,
      hvSagUs: 6,
      magPull: 0.08,
      magReach: 0.4,
      magStain: 0.3,
      magX: 0.52,
      magY: 0.48,
      fbMix: 0.6,
      fbGain: 1.3,
      fbZoom: 1.004,
      fbFocus: 3,
      fbBlack: 0.04,
      fbKnee: 1,
      fbVign: 0.2,
      fbLag: 0.3,
      fbHalo: 1.6,
      fbHaloPx: 18,
      crtBloom: 0.5,
      chromaGain: 1.7,
      crtSat: 1.25,
    },
    mod: [
      { target: 'magField', source: 'sine', rateHz: 0.2, depth: 0.42 },
      { target: 'magX', source: 'smooth', rateHz: 0.35, depth: 0.32 },
      { target: 'magY', source: 'smooth', rateHz: 0.27, depth: 0.28 },
    ],
  },
  {
    name: 'zebraOnAndOff',
    displayName: 'blinking zebra',
    group: 'Feedback loops',
    blurb:
      'The shadow-keyed loop on a keyed SSAVI channel, whose head-end switches inversion on and off as its key changes. While the key says invert, the picture goes pale and negative and the loop fills its shadows with climbing stripes. When the key changes, the picture comes back warm and positive with the stripes still fading out of it.',
    patch: {
      chromaGain: 1.4,
      matrixClip: 0.5,
      killThresh: 1,
      accLagLines: 15,
      afpcLagLines: 20,
      hHold: 0.3,
      hvSagUs: 7,
      hvRing: 0.35,
      hDetuneHz: 6,
      scramble: 0.5,
      scrambleMode: 6,
      noiseIre: 2.5,
      agc: 0.3,
      cfbMix: 0.9,
      cfbGain: 1.05,
      cfbDelayUs: 0.14,
      cfbLines: 4,
      cfbKey: -0.7,
      cfbGenlock: 1,
    },
  },
  {
    name: 'violetTears',
    displayName: 'violet tears',
    group: 'Feedback loops',
    blurb:
      "The shadow-keyed loop on a channel under a tri-mode scrambler at a little under half strength. The set holds the picture, dark and violet, but the scrambler's sync suppression tears the line starts, and the loop carries each torn edge up the shadows four lines a lap, so they glow magenta and blue along the tears.",
    patch: {
      burstLock: 0.72,
      matrixClip: 0.4,
      scDetuneKHz: 0.024,
      accLagLines: 12,
      afpcLagLines: 16,
      hHold: 0.24,
      syncSlicer: 2,
      hvSagUs: 5.6,
      hvRing: 0.38,
      hDetuneHz: 2,
      scramble: 0.4,
      scrambleMode: 4,
      noiseIre: 2.3,
      agc: 0.4,
      cfbMix: 0.9,
      cfbGain: 1.05,
      cfbDelayUs: 0.14,
      cfbLines: 4,
      cfbKey: -0.7,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00002 },
    ],
  },
  {
    name: 'warmTornShadows',
    displayName: 'warm torn shadows',
    group: 'Feedback loops',
    blurb:
      "Two loops. The mixer loop, keyed to the shadows, multiplies its return by its own oscillator running 6 kHz off the house crystal, which turns the shadows' brightness into hue that slides along each line. A camera loop turning a quarter of a degree a lap sits over it, and the set's chroma runs late. The shadows tear sideways in rainbow fringes while the lit parts of the picture stay hot and hold still.",
    patch: {
      chromaGain: 1.6,
      ycDelayNs: 420,
      fbMix: 0.6,
      fbRotateDeg: 0.25,
      fbGain: 1.04,
      fbFocus: 0,
      cfbMix: 0.92,
      cfbGain: 1.14,
      cfbDelayUs: 0.8,
      cfbLines: 2,
      cfbKey: -1,
      cfbKeyLevel: 32,
      cfbKeySoft: 14,
      cfbRing: 1,
      cfbRingSrc: 1,
      cfbCarrierKHz: 6,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbCarrierKHz', source: 'lorenz', rateHz: 0.2, depth: 0.04 },
      { target: 'ycDelayNs', source: 'lorenz', rateHz: 0.2, depth: 0.1 },
    ],
  },
  {
    name: 'swimmingRainbow',
    displayName: 'swimming rainbow',
    group: 'Feedback loops',
    blurb:
      "A synth oscillator at field rate sweeps a delay line in input A's cable, so the picture sways down the frame and its hue turns with the sway. That goes into the late-chroma camera loop, which stacks each lap's turned colour on the last, so the sway leaves flowing rainbow bands. On a dark source the bands take over the subject.",
    patch: {
      synthAHz: 60,
      synthDriftPct: 3,
      synthJitterUs: 8,
      synthDelayUs: 6,
      chromaGain: 1.4,
      colorUnderMix: 1,
      ycDelayNs: 490,
      fbMix: 0.75,
      fbZoom: 1.004,
      fbGain: 1.05,
      fbFocus: 0,
    },
    mod: [{ target: 'synthDelayUs', source: 'level', rateHz: 1, depth: 0.1 }],
  },
  {
    name: 'slabsInTheDark',
    displayName: 'slabs in the dark',
    group: 'Feedback loops',
    blurb:
      "Two ramp oscillators in a dirty comparator switch a delay line in input A's cable between two lengths, so uneven slabs of the picture jump sideways and some of them go ragged. A mixer loop then sends only the colour round and takes brightness from the live picture, so each slab keeps sharp edges while the colours of earlier laps pile up behind it.",
    patch: {
      synthAHz: 180,
      synthBHz: 120,
      synthShape: 0,
      synthMix: 3,
      synthDriftPct: 0.5,
      synthJitterUs: 40,
      synthDirt: 1,
      synthDelayUs: 9,
      chromaGain: 2.2,
      noiseIre: 1.2,
      crtSat: 1.3,
      cfbMix: 0.88,
      cfbGain: 1.02,
      cfbDelayUs: 0.419,
      cfbLines: 2,
      cfbReturn: 1,
      cfbGenlock: 1,
    },
    mod: [{ target: 'synthDelayUs', source: 'level', rateHz: 1, depth: 0.1 }],
  },
  {
    name: 'crushedSyncInTheDark',
    displayName: 'crush in the dark',
    group: 'Feedback loops',
    blurb:
      'Crushed sync under colour in the dark. A pulse oscillator just above line rate turns input A down along leaning diagonals, and inside them the set loses the line start and the picture goes black. Between the bars the picture holds, and the mixer loop sends only its colour round over live brightness, so the colour between the bars builds up lap after lap and drifts from pink to yellow-green as the subject moves.',
    patch: {
      synthAHz: 15900,
      synthDriftPct: 2,
      synthJitterUs: 8,
      synthVca: 0.85,
      synthShape: 3,
      chromaGain: 2.2,
      noiseIre: 1.2,
      crtSat: 1.3,
      cfbMix: 0.88,
      cfbGain: 1.02,
      cfbDelayUs: 0.419,
      cfbLines: 2,
      cfbReturn: 1,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'tornCircleInTheDark',
    displayName: 'circle in the dark',
    group: 'Feedback loops',
    blurb:
      "Torn circle under colour in the dark. The synth's circle generator, on a dirty oscillator below a hertz, pulls input A's sync low inside the circle, so the set loses the line there and a black hole with torn edges wanders through the picture. Round it the picture holds, and the mixer loop sends only its colour round over live brightness, so the colour by the hole builds up and drifts as it moves.",
    patch: {
      synthAHz: 0.4,
      synthDriftPct: 6,
      synthJitterUs: 3,
      synthBSrc: 2,
      synthShapeSize: 1.4,
      synthDirt: 1,
      synthSyncIre: 45,
      synthShape: 0,
      synthMix: 3,
      chromaGain: 2.2,
      syncSlicer: 2,
      noiseIre: 1.2,
      crtSat: 1.3,
      cfbMix: 0.88,
      cfbGain: 1.02,
      cfbDelayUs: 0.419,
      cfbLines: 2,
      cfbReturn: 1,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'diamondTearInTheDark',
    displayName: 'diamond in the dark',
    group: 'Feedback loops',
    blurb:
      "Circle in the dark with the synth's diamond in place of the circle. The shape generator adds its two rectified ramps into a diamond and folds it twice into nested diamonds, and a Lorenz attractor slides it across the picture and swells and shrinks it. Where the shape pulls input A's sync low the set loses the line, so a diamond with torn edges wanders through the picture. The mixer loop sends only colour round over live brightness, so the colour along its path builds up and drifts.",
    patch: {
      synthAHz: 0.4,
      synthDriftPct: 6,
      synthJitterUs: 3,
      synthBSrc: 1,
      synthShapeSize: 1.1,
      synthShapeFold: 2,
      synthDirt: 1,
      synthSyncIre: 45,
      synthShape: 0,
      synthMix: 3,
      chromaGain: 2.2,
      syncSlicer: 2,
      noiseIre: 1.2,
      crtSat: 1.3,
      cfbMix: 0.88,
      cfbGain: 1.02,
      cfbDelayUs: 0.419,
      cfbLines: 2,
      cfbReturn: 1,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
      { target: 'synthShapeX', source: 'lorenz', rateHz: 0.12, depth: 0.25 },
      { target: 'synthShapeSize', source: 'lorenz', rateHz: 0.2, depth: 0.08 },
    ],
  },
  {
    name: 'heldGhostsInTheDark',
    displayName: 'ghosts in the dark',
    group: 'Feedback loops',
    blurb:
      "Colour in the dark's loop with its frame store holding still. The store grabs a frame every twenty-nine frames and holds it, and the loop's key, on the live picture, lets the held frame back only where the live picture is dark. A moving subject leaves a ghost of where it stood in the shadows, and the next grab moves the ghost on. The whole waveform goes round, and the store keeps colour framing on its return, so the held frame comes back on the live frame's phase and the ghosts keep their colour.",
    patch: {
      cfbMix: 0.88,
      cfbGain: 1,
      cfbDelayUs: 0.559,
      cfbLines: 2,
      cfbHold: 29,
      cfbFraming: 1,
      cfbKey: -0.8,
      cfbKeyLevel: 35,
      cfbKeySoft: 10,
      cfbKeyExt: 1,
      chromaGain: 2.2,
      crtSat: 1.3,
      noiseIre: 1.2,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.3, depth: 0.0006 },
    ],
  },
  {
    name: 'cleanDissolve',
    displayName: 'clean dissolve',
    group: 'A/B mixing',
    blurb:
      'Source B genlocked to the house reference and dissolved half over A: a clean switcher mix, with no beat or roll.',
    patch: {
      bGenlock: 1,
      bGain: 0.5,
    },
  },
  {
    name: 'dirtyMix',
    displayName: 'dirty mix',
    group: 'A/B mixing',
    blurb:
      'Source B bleeds in off-frequency and off-line, tearing the horizontal sync.',
    patch: {
      bGain: 0.55,
      bLineHz: 0.6,
      bDetuneHz: 120,
      bRollLps: 0.2,
      hHold: 0.22,
      noiseIre: 2,
    },
  },
  {
    name: 'ringMix',
    displayName: 'ring mix',
    group: 'A/B mixing',
    blurb:
      'Both faders nearly shut and the ring mod up, so the two composite signals barely meet in the summing amplifier and meet properly only in the multiplier. Two subcarriers multiplied land colour at their sum and their difference, so the screen comes back in hues neither source is carrying. The product of two sync tips is a bright spike rather than a sync tip, so the receiver is left hunting for an edge wherever the two decks happen to agree.',
    patch: {
      aGain: 0.3,
      bGain: 0.15,
      bRing: 0.8,
      bDetuneHz: 25,
      bLineHz: 0.4,
      bRollLps: 0.05,
      hHold: 0.3,
      chromaGain: 1.4,
      noiseIre: 2,
    },
  },
  {
    name: 'outOfVolts',
    displayName: 'out of volts',
    group: 'A/B mixing',
    blurb:
      "Both faders wide open into a summing amplifier with no headroom left. Two full composites added is twice what one stage was built to carry, so it spends most of every line against its supply. A stage against its supply is a multiplier rather than a limiter: its gain falls as the sum rises, and a falling gain multiplies the two signals sharing the bus by each other. B's subcarrier is running thirty hertz off A's, so the beat between them lands inside the chroma band and comes back as colour. This is what the ring mod does deliberately, arriving because the box ran out of volts rather than because anybody patched a multiplier. The sync tips are squashed along with the picture, so neither deck's pulse wins the line start by as much as it should and the frame hunts between two geometries while the colour churns.",
    patch: {
      // Eight tenths each rather than wide open. Two composites at full sum to
      // twice what the stage carries and the survey put the driven look at mean
      // 225 with the spread collapsing — which is the blown-out reading
      // docs/CURATION.md already flags on the other multiplier. At 0.8 the sum
      // is still well over the stage's headroom, so the mechanism is untouched,
      // and the picture keeps its contrast: mean 166, spread 77.
      aGain: 0.8,
      bGain: 0.8,
      busClip: 0.75,
      bDetuneHz: 30,
      bLineHz: 0.6,
      bRollLps: 0.04,
      hHold: 0.4,
      chromaGain: 1.6,
      noiseIre: 1.5,
    },
    mod: [{ target: 'busClip', source: 'smooth', rateHz: 0.05, depth: 0.12 }],
  },
  {
    name: 'pauseFight',
    displayName: 'pause fight',
    group: 'A/B mixing',
    blurb:
      "The old rig: a VCR on pause into the dirty mixer. The held frame shreds through the live picture in torn bands. The paused deck free-runs with its servo defeated, the mistrack stripe moves, hue flickers between the drum's two reads, and when the stripe crosses B's vertical interval the sync fight turns into a roll.",
    patch: {
      bGain: 0.5,
      bPause: 0.8,
      bLineHz: 0.2,
      bDetuneHz: 25,
    },
  },
  {
    name: 'relayMidFrame',
    displayName: 'relay snap',
    group: 'A/B mixing',
    blurb:
      "A cheap A/B box pressed wherever the scan happened to be. From the seam to the bottom of the frame the whole bus is B's, sync and burst included, so the receiver sees A's timing above the seam and B's below it and has to find lock across the join. The seam hooks sideways, and the lines under it slide as B's clock walks away from the house. A slow drift moves the seam up and down the picture.",
    patch: {
      busCut: 0.45,
      bLineHz: 0.35,
      bDetuneHz: 60,
      bRollLps: 0.05,
    },
    mod: [{ target: 'busCut', source: 'triangle', rateHz: 0.08, depth: 0.18 }],
  },
  {
    name: 'leakingFader',
    displayName: 'leaking fader',
    group: 'A/B mixing',
    blurb:
      "B's fader is shut and B, a video synth, is still on the wire. Stray capacitance passes the high end of it, its subcarrier and its edges, and none of its flat areas, so no picture comes through. B's carrier is detuned against the burst, so broad bands of colour that belong to nothing on screen crawl across A and the line edges of B ripple along them. The set's colour is turned up.",
    sourceB: 'synth',
    patch: {
      bLeak: 0.3,
      bDetuneHz: 60,
      bLineHz: 0.3,
      bRollLps: 0.08,
      synthColor: 1,
      chromaGain: 2,
    },
  },
  {
    name: 'genlockLosesGrip',
    displayName: 'slipping genlock',
    group: 'A/B mixing',
    blurb:
      "A clean dissolve whose genlock has a narrow window. B's own clock wanders, and the lock holds it only while the error stays inside the capture range. Where it does not, the lines are not held: B tears sideways with its colour rotating against the burst, in a band that creeps down the frame and snaps back to a clean dissolve where lock returns.",
    patch: {
      bGenlock: 1,
      bGain: 0.6,
      bWanderUs: 7,
      bCaptureUs: 2.5,
    },
  },
  {
    name: 'pirateFeed',
    displayName: 'pirate feed',
    group: 'A/B mixing',
    blurb:
      'A premium channel on input A, its carrier cut 10 dB through every blanking interval at the head-end, and a pirate box summing a little clean B in as substitute sync. The receiver locks to the borrowed pulses and holds the picture still while the grey blanking bar of A drifts through it, which is how the real boxes worked. Pull B gain to zero and the picture tears.',
    patch: {
      aScramble: 1,
      aScrambleMode: 3,
      bGain: 0.22,
      bLineHz: 0.05,
      bDetuneHz: 15,
      bRollLps: 0,
    },
  },
  {
    name: 'negativeDrifter',
    displayName: 'negative drifter',
    group: 'A/B mixing',
    blurb:
      "SSAVI scrambling on input B alone. Its sync is suppressed before the mix, so A holds the raster steady while B's picture leaks through as a negative: a ghost image in complementary luma drifting and beating through the program.",
    patch: {
      bScramble: 1,
      bScrambleMode: 2,
      bGain: 0.6,
      bDetuneHz: 60,
      bRollLps: 0.15,
    },
  },
  {
    name: 'shadowPuppets',
    displayName: 'shadow puppets',
    group: 'A/B mixing',
    blurb:
      "A diode mixer with the darker input winning, and B line-locked to A. At each instant the lower of the two voltages has the bus, so every shadow in one picture cuts its shape into the other and the bright areas of both are lost. B's subcarrier runs 25 Hz off A's, so the colour inside B's shapes turns round the wheel while A's holds.",
    patch: {
      bGain: 1,
      busDiode: -1,
      bLineHz: 0,
      bRollLps: 0,
      bDetuneHz: 25,
      chromaGain: 1.5,
    },
  },
  {
    name: 'neonLace',
    displayName: 'neon lace',
    group: 'A/B mixing',
    blurb:
      "The same diode mixer with the lighter input winning. Each picture's highlights show through the other's shadows, and B's highlights arrive in a hue that walks against A's burst. Each sync tip is covered by the other picture, and the set holds because the two sources share their line timing.",
    patch: {
      bGain: 1,
      busDiode: 1,
      bLineHz: 0,
      bRollLps: 0,
      bDetuneHz: 25,
      chromaGain: 1.5,
    },
  },
  {
    name: 'houseDeckHeld',
    displayName: 'paused reference deck',
    group: 'A/B mixing',
    blurb:
      "The pause button on the deck feeding input A, which is the house reference itself. Every line of the program scatters around the defeated servo's wander, a mistrack stripe creeps through the picture, and the clean B summed underneath starts winning sync contests it used to lose.",
    patch: {
      aPause: 0.75,
      bGain: 0.35,
      bLineHz: 0.1,
      bDetuneHz: 30,
    },
  },
  {
    name: 'differenceKey',
    displayName: 'difference key',
    group: 'A/B mixing',
    blurb:
      "Source A's picture inverted in its encoder and summed with B. The inverter flips the picture and leaves sync upright, so both decks keep the line locked. Where the two pictures agree they cancel to flat grey, and where they differ the mix lights up, with a slow chroma beat passing through. A fader turned negative would invert A's sync too, cancelling B's, and the set would lose the line.",
    patch: {
      invert: 1,
      aGain: 0.65,
      bGain: 0.5,
      bLineHz: 0,
      bDetuneHz: 30,
      bRollLps: 0,
      noiseIre: 1.5,
    },
  },
  {
    name: 'greenScreen',
    displayName: 'green screen',
    group: 'A/B mixing',
    blurb:
      "A chroma keyer across the mixer, slicing B's green out so A shows through it. B's hue is trimmed round so the two inputs disagree even when they are the same picture. The keyed band comes back in A's own colour while everything else stays rotated. Put different things in the two slots for the real thing, and note the edge: the keyer is on the bus, so it slices the chroma the encoder made, and that filter has no vertical term. The matte is soft across and sharp down, the way every composite key was.",
    patch: {
      bGenlock: 1,
      bGain: 1,
      bHueDeg: 150,
      bKey: 1,
      // Green's 241 on B's own wheel, turned 150 by B's hue trim on the bus.
      bKeyHueDeg: 31,
      bKeyAcceptDeg: 34,
      bKeyClip: 0.06,
      bKeySoft: 0.04,
      bKeySpill: 0.8,
    },
  },
  {
    name: 'matteFlood',
    displayName: 'matte flood',
    group: 'A/B mixing',
    blurb:
      "The keyer's own matte generator poured through an inverted key, so a single flat encoded colour floods part of the picture. Inverted, the wedge is the only thing the box keeps. Everything more than 130 degrees off the backing is cut and the fill comes up behind it. The fill is a flat field on the house carrier rather than an RGB value pasted on, so it dot-crawls and demodulates like any other colour the chain carries. Its boundary is hard and organic, shaped by where the picture's own colour happens to sit. The backing hue sweeps, so the boundary migrates through the picture's colours and the flood takes over a different part of the room as it goes.",
    patch: {
      bGenlock: 1,
      bGain: 1,
      bKey: -1,
      bKeyHueDeg: 200,
      bKeyAcceptDeg: 130,
      bKeyClip: 0.02,
      bKeyFill: 1,
      bKeyMatteY: 0.6,
      bKeyMatteSat: 0.6,
      bKeyMatteHueDeg: 200,
      chromaGain: 2.5,
      demodMHz: 0.4,
    },
    mod: [
      { target: 'bKeyHueDeg', source: 'smooth', rateHz: 0.03, depth: 0.08 },
    ],
  },
  {
    name: 'keySweep',
    displayName: 'key sweep',
    group: 'A/B mixing',
    blurb:
      "The keyer's backing colour moved round the wheel by an LFO, so the transparent hue travels and the picture dissolves into A one colour at a time. Its colorizer turns level into hue, so B is a moving ramp *through* the wheel and the key cuts a band out of it. The acceptance angle becomes the width of the hole and the key hue becomes where it sits, with nothing anywhere drawing a stripe.",
    sourceB: 'synth',
    patch: {
      bGenlock: 1,
      bGain: 1,
      bKey: 1,
      bKeyAcceptDeg: 34,
      bKeyClip: 0.05,
      bKeySoft: 0.06,
      bKeySpill: 0.5,
      // Parked mid-wheel so the sweep below has room either side of it. The
      // control clamps at 0 and 360, and a sweep that runs into a clamp parks
      // the hole off the end of the picture for most of its cycle — which
      // reads as the preset doing nothing, not as a key at the end of its
      // travel.
      bKeyHueDeg: 180,
      synthShape: 0,
      synthAHz: 15754,
      synthColor: 1,
    },
    // Half depth over a 0..360 control: 90° to 270°, so the transparent hue
    // walks through green at 241 and out the other side without ever hitting
    // the rail.
    mod: [{ target: 'bKeyHueDeg', source: 'sine', rateHz: 0.09, depth: 0.5 }],
  },
  {
    name: 'extrudedRibbons',
    displayName: 'extruded ribbons',
    group: 'A/B mixing',
    blurb:
      "The keyer's edge generator set to extrude, over the video synth's colorizer bands. The key cuts the green band out of B so A shows through, and the edge generator runs the key through a chain of sample and line delays down and to the right and fills behind every copy with a copper matte, dimmer the further the copy is delayed. Each band left standing sits on a slab of its own outline, lit where it meets the band and falling into shadow, a 3D look built from delay lines. The slab steps where the copies part, and its edges have the key's soft-across, sharp-down composite edge, because the slab is the key moved.",
    sourceB: 'synth',
    patch: {
      bGenlock: 1,
      bGain: 1,
      bKey: 1,
      bKeyHueDeg: 241,
      bKeyAcceptDeg: 35,
      bKeyClip: 0.05,
      bKeySoft: 0.04,
      bKeyEdge: 3,
      bKeyEdgeUs: 2.5,
      bKeyEdgeY: 0.6,
      bKeyEdgeSat: 0.3,
      bKeyEdgeHueDeg: 120,
      synthShape: 2,
      synthMix: 1,
      synthColor: 1,
    },
  },
  {
    name: 'keyOffADub',
    displayName: 'dub key',
    group: 'A/B mixing',
    blurb:
      "A chroma key fed from a worn tape. B's feed carries snow and dropouts, and the keyer is a box on the bus, so the damage is in the chroma it slices. A colour well inside the acceptance wedge holds. The teal bands sit near its edge, and every frame the noise pushes their samples across it and back, so they boil into grain with A showing through. Each dropout tears a streak through the key along the line it hit.",
    sourceB: 'synth',
    patch: {
      bGenlock: 1,
      bGain: 1,
      bKey: 1,
      bKeyHueDeg: 241,
      bKeyAcceptDeg: 40,
      bKeyClip: 0.05,
      bKeySoft: 0.04,
      bNoiseIre: 3,
      bDropoutRate: 80,
      synthShape: 2,
      synthMix: 1,
      synthColor: 1,
    },
  },
  {
    name: 'keyIntoTheLoop',
    displayName: 'keyed fill loop',
    group: 'A/B mixing',
    blurb:
      "The mixer's own output patched into the keyer's fill input, so the feedback only regenerates inside the shape the key cut. What grows is the silhouette of whatever was the backing colour. The loop is bounded by a matte the picture is making for itself, and every lap it comes back a little further round the hue the delay turns it.",
    patch: {
      bGenlock: 1,
      bGain: 1,
      bHueDeg: 150,
      bKey: 1,
      bKeyHueDeg: 31,
      bKeyAcceptDeg: 40,
      bKeySpill: 0.4,
      bKeyFill: 2,
      cfbMix: 0.62,
      cfbGain: 0.92,
      cfbDelayUs: 0.3,
      cfbLines: 2,
    },
  },
  {
    name: 'zebraTrails',
    displayName: 'zebra trails',
    group: 'A/B mixing',
    blurb:
      "A cutout on B keyed over A by its own alpha, with the mixer's frame store on the loop bus filling the hole, so a moving subject leaves a train of copies. The store records every third frame, each copy passes the store's hue trim again and comes back thirty degrees further round the wheel, and the copies fade slowly into A. The channel is SSAVI-scrambled into a set with no decoder box, so the scrambler inverts the picture on some lines and not others, and the trails pile up in hot, shifting colour. It needs a source with transparency on B: a PNG, WebP or WebM with an alpha channel.",
    patch: {
      bGain: 1,
      bGenlock: 1,
      bKey: 1,
      bKeySource: 1,
      bKeyFill: 2,
      bKeyFillFraming: 1,
      bKeyFillMixA: 0.05,
      bKeyFillHueDeg: 30,
      cfbHold: 3,
      chromaGain: 1.4,
      crtSat: 1.3,
      scramble: 0.43,
      scrambleMode: 2,
      hHold: 0.3,
      noiseIre: 2.5,
      killThresh: 1,
    },
  },
  {
    name: 'ghostOutlines',
    displayName: 'outlined ghosts',
    group: 'A/B mixing',
    blurb:
      "A cutout on B keyed over A by its own alpha, with the keyer's border on and the mixer's frame store filling the hole. Twice a second the store records the keyed picture, border and all, and holds it. Each recording passes the store's hue trim again, so every frozen copy of the subject and its outline come back twenty degrees further round the wheel, and the picture behind them changes colour with them. A subject that moves leaves a stack of outlined ghosts in different colours. The preset needs a source with transparency on B, such as a PNG, WebP or WebM with an alpha channel.",
    patch: {
      bGain: 1,
      bGenlock: 1,
      bKey: 1,
      bKeySource: 1,
      bKeyFill: 2,
      bKeyFillFraming: 1,
      bKeyFillMixA: 0,
      bKeyFillHueDeg: 20,
      cfbHold: 29,
      bKeyEdge: 1,
      bKeyEdgeUs: 0.5,
      bKeyEdgeY: 0.7,
      bKeyEdgeHueDeg: 167,
      bKeyEdgeSat: 0.6,
      chromaGain: 1.4,
      crtSat: 1.2,
    },
  },
  {
    name: 'rainbowGhosts',
    displayName: 'rainbow ghosts',
    group: 'A/B mixing',
    blurb:
      "A subject on a green screen on B, keyed over A with the mixer's frame store filling the hole. B's hue trim goes round and round and the key hue goes with it, so the cut holds while the subject and the border round them run through every colour. Twice a second the store records the keyed picture and holds it, so each frozen copy keeps the colour it was recorded in and a moving subject leaves a rainbow. It plays off a worn tape into a set with a weak supply. The preset needs a green screen on B.",
    patch: {
      bGain: 1,
      bGenlock: 1,
      bKey: 1,
      bKeyHueDeg: 246,
      bKeyAcceptDeg: 40,
      bKeySpill: 0.8,
      bKeyFill: 2,
      bKeyFillFraming: 1,
      bKeyFillHueDeg: 20,
      cfbHold: 29,
      bKeyEdge: 1,
      bKeyEdgeUs: 0.5,
      bKeyEdgeY: 0.7,
      bKeyEdgeHueDeg: 167,
      bKeyEdgeSat: 0.6,
      colorUnderMix: 1,
      underJitterDeg: 5,
      chromaNoiseIre: 7,
      noiseIre: 3,
      lumaMHz: 2.6,
      demodMHz: 0.45,
      tbWowNs: 500,
      headSwitchNoise: 0.8,
      headSwitchShiftUs: 1.5,
      dropoutRate: 8,
      dropoutLenUs: 9,
      killThresh: 0,
      agc: 0.6,
      syncSlicer: 2,
      hHold: 0.25,
      hvSagUs: 14,
      hvRing: 0.6,
      abl: 0.6,
      chromaGain: 1.9,
      crtSat: 1.3,
    },
    // One rate for all three, which is what keeps them in step.
    mod: [
      { target: 'bHueDeg', source: 'turn', rateHz: 0.25, depth: 1 },
      { target: 'bKeyHueDeg', source: 'turn', rateHz: 0.25, depth: 1 },
      { target: 'bKeyEdgeHueDeg', source: 'turn', rateHz: 0.25, depth: 1 },
    ],
  },
  {
    name: 'wipeFight',
    displayName: 'wipe fight',
    group: 'A/B mixing',
    blurb:
      'Two sources across a slowly sweeping wipe, with sync struggling to hold.',
    patch: {
      bGain: 0.6,
      bLineHz: 1.2,
      bDetuneHz: 150,
      bRollLps: 0.15,
      wipeMode: 1,
      wipeSoft: 0.03,
      wipeRate: 0.25,
      hHold: 0.25,
      noiseIre: 2,
    },
  },
  {
    name: 'negative',
    group: 'Cross-wired',
    blurb:
      'Reversed polarity on the composite line. Luma and every hue flip to their complement.',
    patch: { invert: 1 },
  },
  {
    name: 'signalAndGroundSwapped',
    displayName: 'swapped shield',
    group: 'Cross-wired',
    blurb:
      "The centre pin and the shell swapped at a connector, so the whole line arrives upside down: sync pointing up, picture below blanking. The set's separator charges to the deepest thing it can find, which is now the peak whites, and slices there, so the flywheel follows the bright content and the raster tears round it. Nothing in the vertical interval reads as a broad pulse any more, so the frame rolls. With no pulses keying its clamp, the coupling floats until the picture's mean sits at mid-grey, and what comes out around that is a ghostly negative.",
    patch: {
      polarityFlip: 1,
      hHold: 0.35,
    },
  },
  {
    name: 'sVideoMiswire',
    displayName: 'S-video miswire',
    group: 'Cross-wired',
    blurb:
      'An S-video lead jammed into a composite jack, with the chroma pin making the best contact and the luma pin a poor one. A little under half the luma and the sync arrive, so the picture is dark and the colour, turned up at the set, glows hot over it. The sync tips are shallow enough that the deepest colour in the picture nearly reaches the slicer, and the set holds lock only until a saturated patch or a burst of noise pulls the line start away, then rolls.',
    patch: {
      aChromaPin: 0.54,
      chromaGain: 2.6,
      hHold: 0.15,
      noiseIre: 2,
    },
  },
  {
    name: 'onlyTheChromaPin',
    displayName: 'chroma pin only',
    group: 'Cross-wired',
    blurb:
      "An S-video lead in a composite jack with its luma pin barely touching, so what reaches the set is the source's colour and burst with less than half its luma and sync. That sync is too shallow to hold the line oscillator, which runs on its own, so the burst gate lands on the burst on some lines and on picture colour on others, and the hue swings across the wheel from one field to the next, dropping to grey when the colour killer finds no burst at all. The colour still carries every outline, so the face reads through it.",
    patch: {
      aChromaPin: 0.6,
      chromaGain: 1.6,
      hHold: 0.15,
    },
  },
  {
    name: 'crossedLeads',
    displayName: 'crossed leads',
    group: 'Cross-wired',
    blurb:
      "Two decks on S-video breakout leads with their plugs crossed at the mixer: A's luma plug is in its jack and B's chroma plug is in the other. A's picture and sync arrive in black and white, and the only colour and burst on the bus are B's. The set locks to A and takes its hue from whatever part of B sits in A's back porch, so B's colours lie over A's picture, turn through the wheel in bands as B's raster slips past, and drop to grey on the lines where the gate finds no burst.",
    patch: {
      aChromaPin: -1,
      bChromaPin: 1,
      bGain: 1.3,
      bLineHz: 0.04,
      bDetuneHz: 0,
      bRollLps: 0.02,
    },
  },
  {
    name: 'halfSeatedPlugs',
    displayName: 'half-seated plugs',
    group: 'Cross-wired',
    blurb:
      "Both decks on S-video leads with the plugs half out of the mixer's jacks, each making and breaking in bands of lines that are rolled again every frame. A's chroma pin is the loose one, so bands of A go black and white. B's luma pin is the loose one, so bands of B fall to colour alone, and in those bands the set has only A's sync to hold and B's colour lies over A's picture.",
    patch: {
      aConnector: 0.8,
      aConnectorMode: 4,
      bConnector: 0.8,
      bConnectorMode: 3,
      bGain: 1,
      bLineHz: 0.02,
      bDetuneHz: 0,
      bRollLps: 0.02,
    },
  },
  {
    name: 'mirroredLead',
    displayName: 'mirrored lead',
    group: 'Cross-wired',
    blurb:
      "An S-video lead wired as the mirror image of its plug, into an S-video to composite adapter. The adapter's 470 pF capacitor is meant for the chroma wire and is now in series with the luma, so the picture arrives as its edges in relief and each sync pulse as two spikes too shallow to slice. The colour comes round the capacitor whole. The set free-runs, its coupling settles at mid-grey, and the colour drifts over an embossed picture.",
    patch: {
      aSeriesCapMHz: 3,
    },
  },
  {
    name: 'inRelief',
    displayName: 'in relief',
    group: 'Cross-wired',
    blurb:
      "A's mirrored lead with a larger capacitor in the adapter, summed with B. A reaches the bus as its edges and its colour, and B arrives whole, so the set locks to B and shows B's picture with A pressed into it in relief and tinted with A's colours. A's raster slips against B's, so the relief drifts across the picture.",
    patch: {
      aSeriesCapMHz: 0.5,
      bGain: 1,
      bLineHz: 0.02,
      bDetuneHz: 0,
      bRollLps: 0.02,
    },
  },
  {
    name: 'noTerminator',
    displayName: 'no terminator',
    group: 'Bad cables',
    blurb:
      'Unterminated line running hot: blown highlights and edges ringing from the reflected wave.',
    patch: { termination: 0.7, agc: 0.3 },
  },
  {
    name: 'daisyChained',
    displayName: 'daisy-chained',
    group: 'Bad cables',
    blurb:
      'Two monitors on one line double-terminate it: dim, washed out, sync barely holding.',
    // AGC now reaches the sync separator (it slices post-IF-gain), so a
    // strong AGC would quietly rescue this fault; a weak one keeps the look
    // the blurb promises while still breathing the way a real set's would.
    patch: { termination: -1.0, agc: 0.2, hHold: 0.5, noiseIre: 2 },
  },
  {
    name: 'looseConnector',
    displayName: 'loose connector',
    group: 'Bad cables',
    blurb:
      'Intermittent contact: bands of the picture cut to snow and flicker as the plug wiggles.',
    patch: { connectorGlitch: 0.45, noiseIre: 2 },
  },
  {
    name: 'bentEnhancer',
    displayName: 'bent enhancer',
    group: 'Circuit bent',
    blurb:
      'Output bridged back to input through a resonant network, keyed by its own brightness: the band rings past unity and a woven oscillation eats into the picture wherever the loop finds light.',
    patch: {
      cfbMix: 0.55,
      cfbGain: 1.0,
      cfbDelayUs: 0.25,
      cfbLines: 1,
      cfbFilterMHz: 1.3,
      cfbFilterQ: 0.75,
      cfbFilterBoost: 2.0,
      cfbKey: 0.8,
      cfbKeyLevel: 52,
      cfbKeySoft: 10,
      noiseIre: 1.5,
    },
  },
  {
    name: 'contourLines',
    displayName: 'contour lines',
    group: 'Circuit bent',
    blurb:
      "The video synth patched over slot A with the picture's own brightness driving its oscillator. Frequency rather than phase, so the wave runs faster through bright picture and slower through dark, equal-brightness regions fall into step, and the image draws itself as contour lines. The colorizer turns those bands into hue, and the encoder downstream gets a picture full of contour edges.",
    patch: {
      synthOver: 0.6,
      synthShape: 1,
      synthAHz: 32000,
      synthFm: 90000,
      synthColor: 0.75,
      synthLevel: 1.4,
      lumaPeak: 1.1,
      chromaGain: 1.2,
    },
  },
  {
    name: 'crushedContours',
    displayName: 'crushed contours',
    group: 'Circuit bent',
    blurb:
      "Contour lines with a pulse oscillator's crushing added to the same cable. The oscillator that draws the contours turns input A's whole signal down along leaning diagonals, sync tips included, and inside them the set loses its place. The contour lines tear into huge diagonal bars, each slice shifted and landing on its own colour, and the oscillator's timing noise frays every edge.",
    patch: {
      synthOver: 0.6,
      synthShape: 1,
      synthAHz: 32066,
      synthFm: 90000,
      synthColor: 0.75,
      synthLevel: 1.4,
      synthVca: 0.85,
      synthJitterUs: 8,
      synthDriftPct: 2,
      lumaPeak: 1.1,
      chromaGain: 1.2,
    },
  },
  {
    name: 'pouredColour',
    displayName: 'poured colour',
    group: 'Circuit bent',
    blurb:
      "Both synth oscillators run down at frame rate rather than across at line rate, ninety hertz against thirty-seven, so one fits a cycle and a half down the picture and the other under half of one. Their product is a slow beat with no fine structure anywhere. The colorizer then turns level into hue, which on a signal that only changes over hundreds of lines means the whole screen is a few enormous fields of saturated colour rather than the fringing that appears whenever colour is carried on detail. The set's chroma bandwidth is turned down to keep it that way. A narrow colour filter cannot follow an edge, so it holds the fields flat and soft where a wide one would put a rainbow on every line of the picture underneath. What is left of the picture reads through the colour as brightness alone.",
    patch: {
      synthOver: 0.8,
      synthAHz: 90,
      synthBHz: 37,
      synthMix: 2,
      synthShape: 1,
      synthColor: 1,
      synthLevel: 1.8,
      // Mid-range so the routing below has room both ways: the bay's LFOs are
      // bipolar and a control resting at its own end loses half its swing.
      synthHueDeg: 180,
      demodMHz: 0.4,
      chromaGain: 4,
      crtSat: 1.6,
    },
    // The palette turns while the fields stay where they are, which is the
    // colorizer's whole trick: rotating all three phase shifts together slides
    // the wheel without moving the pattern that is being coloured.
    mod: [
      { target: 'synthHueDeg', source: 'smooth', rateHz: 0.04, depth: 0.4 },
    ],
  },
  {
    name: 'silkscreen',
    group: 'Circuit bent',
    blurb:
      "A colorizer wired the way one was actually sold, video in and colour out with its oscillators out of circuit, and slicing rather than phase-shifting. Three comparators sit at three levels and each gun is switched fully on or off at its own threshold, so the output can only be one of eight corners of the colour cube. The cat comes back as a flat yellow shape inside a red outline on a dark green ground, with every area of equal brightness taking the same colour however far apart the two are on screen. The box's own input filter is wide open ahead of it, which keeps the regions large. A slicer given a sharp picture finds a threshold crossing on every piece of detail, and given a soft one it finds a few long boundaries. That filter is on the colorizer's input alone, so the picture reaching the screen keeps all of its detail and the result is a sharp image with flat colour on it. The hue knob slides all three thresholds together, so the colours hold still and the boundaries move through the picture's tonal range.",
    patch: {
      synthOver: 0.9,
      synthColor: 1,
      synthColorSrc: 1,
      synthColorMode: 1,
      synthHueDeg: 180,
      synthColorSoftPx: 14,
      demodMHz: 0.4,
      chromaGain: 3,
      crtSat: 1.6,
    },
    mod: [
      { target: 'synthHueDeg', source: 'smooth', rateHz: 0.03, depth: 0.25 },
    ],
  },
  {
    name: 'falseColour',
    displayName: 'false colour',
    group: 'Circuit bent',
    blurb:
      "The same box with the phase shifter back in it, so level turns continuously through the wheel instead of being sliced into corners. Pointed at the picture, it maps the whole tonal range onto the whole colour wheel. Shadows land at one hue, mid tones a third of the way round, highlights two thirds, and every area of equal brightness comes back the same colour wherever it sits. It looks like the picture reprinted as a heat map. The tones are the image's own, and the only thing added is the decision to read them as hue. Turning the phase rotates the entire palette while the boundaries between the fields stay exactly where the picture's brightness put them.",
    patch: {
      synthOver: 0.9,
      synthColor: 1,
      synthColorSrc: 1,
      synthHueDeg: 180,
      synthColorSoftPx: 14,
      demodMHz: 0.4,
      chromaGain: 3,
      crtSat: 1.6,
      crtSpot: 4,
      crtBloom: 0.6,
    },
    mod: [
      { target: 'synthHueDeg', source: 'smooth', rateHz: 0.03, depth: 0.4 },
    ],
  },
  {
    name: 'tornBands',
    displayName: 'torn bands',
    group: 'Circuit bent',
    blurb:
      "The video synth drives a delay line in input A's cable, with the synth itself kept off screen. A ramp at twice line rate is compared against a second ramp near line rate, so the comparator steps the delay between two values and the picture splits into bands that sit at two different positions. A delay step of a fraction of a microsecond also slides the colour subcarrier against the burst, so alternate bands come back in a different hue. Both oscillators are cheap free-running ones with 12 µs of timing noise and 3 % of drift, so the band edges tear and the bands lurch, and every beat in the soundtrack adds a burst of extra jitter.",
    patch: {
      synthDelayUs: 1.2,
      synthAHz: 31600,
      synthBHz: 15770,
      synthShape: 0,
      synthMix: 3,
      synthJitterUs: 12,
      synthDriftPct: 3,
      fbMix: 0.35,
      fbZoom: 1.005,
      fbRotateDeg: 0.05,
    },
    mod: [{ target: 'synthJitterUs', source: 'hit', rateHz: 3, depth: 0.4 }],
  },
  {
    name: 'tornCircle',
    displayName: 'torn circle',
    group: 'Circuit bent',
    blurb:
      "The synth's shape generator builds a circle out of two ramps locked to H and V drive. Its worn circuits bow the ramps, so the circle comes out lopsided, and noise on the comparator frays its edge. A slow ramp on the comparator's other input opens the circle and resets it every two and a half seconds. The comparator's output is subtracted from input A's cable, so the dark picture inside the circle drops below the set's slicer and arrives as sync. The set's line oscillator is pulled toward it, so lines tear and flag colour where the circle crosses the picture. The circle drifts around the frame, and the soundtrack's loudness deepens the false sync.",
    patch: {
      synthSyncIre: 45,
      syncSlicer: 2,
      synthDirt: 1,
      synthAHz: 0.4,
      synthShape: 0,
      synthBSrc: 2,
      synthMix: 3,
      synthJitterUs: 3,
      synthDriftPct: 6,
      synthShapeSize: 1.4,
    },
    mod: [
      { target: 'synthShapeX', source: 'smooth', rateHz: 0.07, depth: 0.3 },
      { target: 'synthShapeY', source: 'smooth', rateHz: 0.05, depth: 0.3 },
      { target: 'synthSyncIre', source: 'level', rateHz: 1, depth: 0.15 },
    ],
  },
  {
    name: 'jitteryRingMod',
    displayName: 'jittery ring mod',
    group: 'Circuit bent',
    blurb:
      "Two unstable synth oscillators through a ring modulator, and the product drives a delay line in input A's cable. The level is turned up until the product runs into its rails, so the delay steps between two values and the picture splits into patches shifted sideways, each in its own hue where the subcarrier slid against the burst. A ring modulator left unclipped sweeps the delay smoothly instead, and the hue then turns several times along each line and averages to grey. The soundtrack is patched into the first oscillator's frequency input as well, so a bass note bends the patches into a wave down the field.",
    patch: {
      synthDelayUs: 1.2,
      synthAHz: 15900,
      synthBHz: 140,
      synthShape: 2,
      synthMix: 2,
      synthLevel: 4,
      synthJitterUs: 10,
      synthDriftPct: 4,
      synthAudioFm: 1500,
      fbMix: 0.3,
      fbRotateDeg: 0.05,
    },
  },
  {
    name: 'tornSlabs',
    displayName: 'torn slabs',
    group: 'Circuit bent',
    blurb:
      "Two ramp oscillators near multiples of the field rate meet in a comparator, which switches a delay line in input A's cable between two lengths. Slabs of the picture jump sideways, no two the same height, and creep down the screen, and the jump turns their hue. Where the two levels sit close together the noise on the comparator's inputs makes it chatter, so that slab frays into loose lines. The soundtrack's loudness pushes the slabs further.",
    patch: {
      synthDelayUs: 6,
      synthAHz: 240,
      synthBHz: 120,
      synthShape: 0,
      synthMix: 3,
      synthDriftPct: 0.5,
      synthJitterUs: 40,
      synthDirt: 1,
      chromaGain: 1.4,
    },
    mod: [{ target: 'synthDelayUs', source: 'level', rateHz: 1, depth: 0.1 }],
  },
  {
    name: 'crushedSync',
    displayName: 'crushed sync',
    group: 'Circuit bent',
    blurb:
      "A pulse oscillator just above line rate drives a VCA in input A's cable. Each pulse turns the whole signal down, sync tips included, along a diagonal that leans with the oscillator's error against line rate. Inside the diagonals the sync falls short of the set's slicer, so the set loses its place there: the picture tears into shifted slices, the burst goes with it and the colour of each slice lands somewhere new. The oscillator's timing noise frays every edge.",
    patch: {
      synthVca: 0.85,
      synthAHz: 15900,
      synthShape: 3,
      synthJitterUs: 8,
      synthDriftPct: 2,
    },
  },
  {
    name: 'lostOnTheBeat',
    displayName: 'lost on the beat',
    group: 'Circuit bent',
    blurb:
      "The same VCA in input A's cable, driven by a slow 60 Hz oscillator and opened further on every beat of the soundtrack. Between beats it lays a dim band over the picture that the set's AGC mostly hides. On a beat the band deepens until its sync drops below the slicer, and the set loses vertical lock: the picture slips and rolls, then the oscillator lets go and the set pulls it back.",
    patch: {
      synthVca: 0.45,
      synthAHz: 59,
      synthShape: 2,
      synthJitterUs: 6,
      synthDriftPct: 3,
    },
    mod: [{ target: 'synthVca', source: 'hit', rateHz: 2, depth: 0.5 }],
  },
  {
    name: 'blockColour',
    displayName: 'block colour',
    group: 'Circuit bent',
    blurb:
      'The same two slow oscillators as the poured preset, into the comparator instead of the multiplier. A comparator has two output levels and nothing in between, so the second oscillator on its reference input decides only where the boundary falls. With both running down the frame at a few cycles, that boundary is a handful of horizontal edges that drift. The colorizer maps level to hue, and a signal with two levels lands on two opposite hues, so the screen becomes hard-edged slabs of red and cyan with the picture reading through each slab as brightness alone. Measured the flattest thing in the table: the fewest hues of any coloured look and less colour edging than a clean signal has.',
    patch: {
      synthOver: 0.8,
      synthAHz: 90,
      synthBHz: 37,
      synthMix: 3,
      synthShape: 1,
      synthColor: 1,
      synthLevel: 1.8,
      synthHueDeg: 180,
      demodMHz: 0.4,
      chromaGain: 4,
      crtSat: 1.6,
    },
    mod: [
      { target: 'synthHueDeg', source: 'smooth', rateHz: 0.04, depth: 0.4 },
    ],
  },
  {
    name: 'litAtTheEdges',
    displayName: 'modulator tint',
    group: 'Feedback loops',
    blurb:
      "The carrier making hue out of brightness, with the loop kept well under unity so it colours the picture instead of building structure out of it. Where the colour lands is the thing to know, and it is not where you would guess. Translating brightness onto the subcarrier puts the *fast* part of the brightness into the chroma band, so the flat areas of the picture come back nearly neutral and everything the light changes across arrives saturated. A subject is drawn in colour along its own edges (bones, a rim, the line where a shadow starts) with the fields between them left grey, and the loop's delay turns each of those edges a little further round the wheel than the one beside it. The beam is opened to a wide spot so it is laid down as light on glass rather than as pixels.",
    patch: {
      cfbMix: 0.6,
      cfbGain: 0.65,
      cfbDelayUs: 0.9,
      cfbRing: 1,
      cfbRingSrc: 1,
      cfbCarrierKHz: 10,
      demodMHz: 0.15,
      combMode: 2,
      chromaGain: 9,
      crtSat: 2.2,
      crtSpot: 5,
      crtBloom: 0.8,
      cfbGenlock: 1,
    },
    mod: [
      { target: 'cfbCarrierKHz', source: 'smooth', rateHz: 0.04, depth: 0.05 },
    ],
  },
  {
    name: 'contoursOnContours',
    displayName: 'contours on contours',
    group: 'Circuit bent',
    blurb:
      "The same patch with the oscillator's frequency input moved off the deck and onto the camera loop's return, which is this stage's own output one frame ago with the synth already drawn into it. So the contours are traced on last frame's contours rather than on the picture, and the frequency at any point is set by how bright the oscillator's own drawing was there the time before. A little defocus in the lens keeps that from collapsing into single-pixel noise, and a slightly turned lens means each generation lands rotated off the one it grew from. The result is banding that reorganises continuously and never settles, over a subject you can still recognise, with the colorizer turning the whole thing through hue.",
    patch: {
      synthOver: 0.55,
      synthShape: 1,
      synthAHz: 26000,
      synthFm: 110000,
      synthFmSrc: 1,
      synthColor: 0.8,
      synthLevel: 1.3,
      // Mid-range, not at the 0 the control rests at: the bay's LFOs are
      // bipolar, so a routing based at an end spends its run against the clamp
      // (docs/CURATION.md). Based here the palette walks the whole wheel.
      synthHueDeg: 180,
      fbMix: 0.55,
      fbGain: 1.02,
      fbRotateDeg: 0.6,
      fbFocus: 2.5,
      fbBlack: 0.04,
      chromaGain: 1.3,
    },
    mod: [
      { target: 'synthHueDeg', source: 'smooth', rateHz: 0.05, depth: 0.35 },
    ],
  },
  {
    name: 'ringPlaid',
    displayName: 'ring plaid',
    group: 'Circuit bent',
    blurb:
      "Both synth oscillators into the balanced multiplier and the result laid over the picture. One fits eight cycles across a line, the other twenty-one down the frame, so what comes out is a weave neither of them contains. The picture's own brightness is on oscillator A's frequency input, which pulls the bars running across the line tighter through the highlights and lets them out through the shadows, so the fabric is woven at the image's own contours with nothing anywhere drawing an edge.",
    patch: {
      synthOver: 0.7,
      synthMix: 2,
      synthShape: 2,
      // Eight cycles across a line and twenty-one down the frame, both a little
      // off the exact multiple: the weave leans and creeps instead of standing
      // still like something drawn.
      synthAHz: 125800,
      synthBHz: 1260,
      synthFm: 80000,
      synthLevel: 1.8,
      synthColor: 0.8,
      chromaGain: 1.3,
    },
    // How hard the picture pulls the oscillator, walked slowly: the weave
    // tightens and loosens over the image while the image holds still.
    mod: [{ target: 'synthFm', source: 'smooth', rateHz: 0.05, depth: 0.12 }],
  },
  {
    name: 'twoMultipliers',
    displayName: 'interference weave',
    group: 'Circuit bent',
    blurb:
      "A ring modulator in the synth feeding a ring modulator in the loop. The first beats two oscillators against each other and lays the product over the picture. The second beats that against the machine's own last frame, so every product is an input to the next multiply. With two balanced bridges in series, nothing on screen is at a frequency either oscillator is set to, and the pattern reorganises itself every few seconds without a single control moving.",
    patch: {
      synthOver: 0.6,
      synthMix: 2,
      synthShape: 0,
      synthAHz: 15754,
      synthBHz: 900,
      synthLevel: 1.5,
      synthColor: 0.6,
      cfbMix: 0.6,
      cfbGain: 0.98,
      cfbDelayUs: 0.28,
      cfbLines: 1,
      cfbRing: 0.8,
      chromaGain: 1.3,
      cfbGenlock: 1,
    },
  },
  {
    name: 'punchIn',
    displayName: 'punch in',
    group: 'Circuit bent',
    blurb:
      'A punch to the horizontal hold and the deflection bend. Click it and the picture is knocked out of lock and recovers on its own, a fast envelope and a slow one together.',
    patch: {
      hHold: 0.5,
      bendPeriod: 40,
      noiseIre: 1.5,
      lumaMHz: 3.2,
    },
    // Two rates on purpose: the fast one is the hit and the slow one is the
    // settle, and firing them together reads as one event with a tail rather
    // than two envelopes ending at different times.
    mod: [
      { target: 'hHold', source: 'trig', rateHz: 4, depth: 0.35 },
      { target: 'bendUs', source: 'trig', rateHz: 1.1, depth: 0.3 },
    ],
  },
  {
    name: 'rainbowStorm',
    displayName: 'rainbow storm',
    group: 'Circuit bent',
    blurb:
      'The 3.58 MHz crystal pulled far off-frequency: hue shears across every line and barber-poles down the frame faster than the burst loop can chase it.',
    patch: {
      scDetuneKHz: 7,
      burstLock: 0.55,
      chromaGain: 1.2,
      hHold: 0.25,
      noiseIre: 2,
    },
    // A crystal pulled off frequency does not sit still — it wanders with
    // temperature, which is why the barber pole in a real one never holds a
    // steady pitch. Smooth noise rather than a sine for the same reason.
    mod: [
      { target: 'scDetuneKHz', source: 'smooth', rateHz: 0.05, depth: 0.02 },
    ],
  },
  {
    name: 'neonTube',
    displayName: 'neon tube',
    group: 'Phosphor / CRT',
    blurb:
      'A camcorder pointed at a CRT at night: beam cutoff crushes the background to true black, gamma blooms the cores white-hot, and saturated colour stays electric at the clipping point.',
    patch: {
      crtCutoff: 0.12,
      crtGamma: 2.4,
      crtSat: 1.4,
      crtBloom: 0.6,
      crtHalation: 0.5,
      crtGlow: 0.3,
      chromaGain: 1.5,
    },
  },
  {
    name: 'strobedTube',
    displayName: 'strobed tube',
    group: 'Phosphor / CRT',
    blurb:
      'The blanking gate held on. The guns are cut for most of each cycle and let through in short flashes, over a long-persistence phosphor. It does not cut to black. The gate is upstream of the phosphor, so the light already on the glass keeps decaying through the dark, shifting toward green as red and blue die first. The beam limiter sees the beam current collapse and opens up, so the first field after each dark stretch surges before the servo catches it. Lock the rate to the beat with ♩.',
    patch: {
      strobeHz: 3.5,
      strobeMs: 30,
      phosphor: 0.86,
      phosphorSkew: 0.5,
      phosphorBleed: 0.18,
      crtCutoff: 0.08,
      crtGamma: 1.7,
      crtHalation: 0.6,
      abl: 0.7,
      scanBeam: 0.62,
    },
  },
  {
    name: 'roundTube',
    displayName: 'round tube',
    group: 'Phosphor / CRT',
    blurb:
      'Early-60s colorimetry: the deep 1953 phosphors on an Illuminant-C white. Green and red pull in, whites cool, bright lines fatten between visible scanlines, and a soft-focus gun bleeds every sample into its neighbours.',
    patch: {
      phosphorMode: 2,
      crtCutoff: 0.06,
      crtGamma: 2.2,
      crtSpot: 1.3,
      crtGrain: 0.16,
      crtBloom: 0.3,
      crtHalation: 0.3,
      crtGlow: 0.15,
      scanBeam: 0.74,
      scanBloom: 0.7,
    },
  },
  {
    name: 'burnedIn',
    displayName: 'burned in',
    group: 'Phosphor / CRT',
    blurb:
      "A set left on the same channel for years, run at a rate of years per second. The deck's display sits still over the picture and wears the blue phosphor under it fastest, so after a few seconds its letters are etched into the glass as a dark yellow-brown ghost. Change the source and the ghost stays. The wear survives every preset after this one; burn-in depth at 0 wipes it.",
    patch: {
      burnRate: 0.6,
      osd: 1,
      osdHoldS: 30,
      osdSize: 2,
      crtBloom: 0.3,
      crtGlow: 0.12,
    },
  },
  {
    name: 'degauss',
    group: 'Phosphor / CRT',
    blurb:
      'The degaussing coil at switch-on. Click it and the coil drives an alternating field across most of the glass: the mask is magnetised first one way and then the other, so the three beams land on the wrong phosphors and pull apart, and a stain sweeps across the glass, turning hue as it goes, while the coil shakes the raster. Each swing is smaller than the last and the colours settle back within a second or two.',
    patch: {
      crtPurityX: 0.5,
      crtPurityY: 0.5,
      crtPuritySize: 1.2,
      bendShape: 2,
      crtBloom: 0.3,
    },
    mod: [
      { target: 'crtPurity', source: 'ring', rateHz: 4, depth: 0.5 },
      { target: 'crtPurityX', source: 'ring', rateHz: 2.5, depth: 0.35 },
      { target: 'crtPurityY', source: 'ring', rateHz: 1.7, depth: 0.3 },
      { target: 'crtConverge', source: 'ring', rateHz: 5, depth: 0.3 },
      { target: 'vSize', source: 'ring', rateHz: 7, depth: 0.04 },
      { target: 'bendUs', source: 'ring', rateHz: 9, depth: 0.02 },
    ],
  },
  {
    name: 'greenTerminal',
    displayName: 'green terminal',
    group: 'Phosphor / CRT',
    blurb:
      'Long-persistence mono green tube (P1 family). Everything lands on one phosphor, and motion leaves a seconds-long tail that sums like light rather than paint. It keeps scattering sideways in the layer while it lingers, so old light goes soft and cloudy while the fresh edge stays sharp.',
    patch: {
      phosphorMode: 3,
      phosphor: 0.99,
      phosphorBleed: 0.35,
      crtCutoff: 0.08,
      crtGamma: 2.2,
      crtSpot: 1.2,
      crtGrain: 0.22,
      crtBloom: 0.5,
      scanBeam: 0.8,
      scanBloom: 0.5,
    },
  },
  {
    name: 'radarTube',
    displayName: 'radar tube',
    group: 'Phosphor / CRT',
    blurb:
      'A P7 cascade, the two-layer phosphor radar and oscilloscope tubes were coated with. The beam lands on a fast blue layer and releases most of its light there at once, but what it excites underneath is a slow yellow-green that keeps emitting long after the blue has gone. So the tail changes colour as it fades: the fresh edge is white, a few tenths of a second back it is amber, and what is still glowing seconds later is green. The three channels are given the decay rates the two layers have, and the colour change follows from them dying at different speeds.',
    patch: {
      // Green holds ~2.5s; the skew puts red at a quarter of that and blue at a
      // seventh, which is the cascade. Bleed is high because the long layer is
      // what scatters — the old light in a scope tube goes cloudy while the
      // trace itself stays sharp.
      phosphor: 0.9925,
      phosphorSkew: 3,
      phosphorBleed: 0.3,
      // A scope tube is a dim tube read in a dark room: crushed black for the
      // tail to register against, and a real haze on the glass.
      crtCutoff: 0.1,
      crtGamma: 2.2,
      crtGlow: 0.35,
      crtGrain: 0.18,
      crtSpot: 1.3,
      // The trace is enormously brighter than anything around it, which is the
      // case keyed halation exists for: the live edge throws light well into the
      // faceplate while the decayed tail keeps a tight halo.
      crtBloom: 0.5,
      crtHalation: 0.4,
      crtHaloKey: 2,
      scanBeam: 0.4,
      scanBloom: 0.6,
    },
    // A tube like this says nothing on a still picture — the whole look is what
    // motion leaves behind it, so the preset brings its own sweep.
    mod: [{ target: 'bendUs', source: 'smooth', rateHz: 0.12, depth: 0.1 }],
  },
  {
    name: 'noseAgainstTheGlass',
    displayName: 'magnifier',
    group: 'Phosphor / CRT',
    blurb:
      'The magnifier, turned up: close enough to see what the picture is made of. Grille triads, the gaps between scan lines, the granular deposit, and the beam spot bleeding one sample into the next. Drag the magnifier x/y sliders in Screen to move around the glass.',
    patch: {
      crtZoom: 5,
      // parked on the portrait's eye, where the beam spot's ramp across the
      // iris and lashes is the thing to look at
      crtZoomX: 0.44,
      crtZoomY: 0.42,
      crtSpot: 1.4,
      crtGrain: 0.3,
      maskAmt: 0.55,
      maskPitch: 3,
      scanBeam: 0.88,
      scanBloom: 0.45,
      crtCutoff: 0.05,
      crtGamma: 2.1,
      crtGlow: 0.12,
    },
  },
  {
    name: 'bentDetailer',
    displayName: 'bent detailer',
    group: 'Circuit bent',
    blurb:
      "Jumper across the enhancer's peaking coil. The stage is regenerative, so the sync pulse at the head of every line sets it ringing and the bars build across the picture into the amplifier's rails.",
    patch: {
      enhPeakMHz: 2.5,
      enhPeakQ: 0.86,
      enhPeakBoost: 0.36,
      enhDroopUs: 120,
      noiseIre: 1.5,
      crtCutoff: 0.05,
      crtGamma: 2.1,
    },
  },
  {
    name: 'throughAnAudioMixer',
    displayName: 'through an audio mixer',
    group: 'Circuit bent',
    blurb:
      'Video plugged into a cheap audio mixer and out again. The mixer is built for 20 kHz, so everything blurs to the right and sync arrives late. The set then takes its colour reference from the left edge of the picture instead of the burst, and the hues change in bands with whatever is there.',
    patch: {
      deskOn: 1,
      deskQuality: 0.14,
      syncSlicer: 2,
      killThresh: 0,
      vHold: 0.3,
      chromaGain: 8,
      accLagLines: 60,
      afpcLagLines: 24,
    },
    mod: [
      { target: 'deskQuality', source: 'smooth', rateHz: 0.15, depth: 0.12 },
    ],
  },
  {
    name: 'mixerFeedback',
    displayName: 'mixer feedback',
    group: 'Circuit bent',
    blurb:
      'An audio mixer in the video line with its output patched back into its input. Every edge in the picture rings, so ripples run off the shapes and follow their outlines.',
    patch: {
      deskOn: 1,
      deskQuality: 0.42,
      deskGain: 5,
      deskHowl: 0.42,
      syncSlicer: 2,
      killThresh: 0,
      chromaGain: 3,
      accLagLines: 60,
      afpcLagLines: 24,
    },
  },
  {
    name: 'pedalOnTheSend',
    displayName: 'pedal on the send',
    group: 'Circuit bent',
    blurb:
      'A guitar delay pedal on the auxiliary send of an audio mixer the video runs through. Each repeat is a blurred copy landing a little lower a frame later, sync pulses and all, so the top of the picture leans over and the colours turn.',
    patch: {
      deskOn: 1,
      deskQuality: 0.3,
      deskSend: 0.7,
      deskEchoLines: 16.05,
      syncSlicer: 2,
      killThresh: 0,
      vHold: 0.3,
      chromaGain: 7,
      accLagLines: 60,
      afpcLagLines: 24,
    },
  },
  {
    name: 'slowSurge',
    displayName: 'slow surge',
    group: 'Circuit bent',
    blurb:
      'An audio mixer beside the picture with its bass up and its output patched back into its input. Light builds until the mixer runs out of supply, then drains until the picture is nearly night, over and over. A worn deck records it, and its dropout patcher fills the bright half with rippling old lines while a camera pointed at the screen lets the light burn on.',
    patch: {
      deskOn: 1,
      deskQuality: 0.4,
      deskLeakPct: 0,
      deskDry: 0.95,
      deskFader: 0.12,
      deskGain: 10,
      deskBassDb: 12,
      deskBoom: 1.15,
      deskBoomHz: 0.7,
      syncSlicer: 1,
      deckAfterMixer: 1,
      misfireMode: 1,
      misfireLevelIre: 70,
      misfireNoiseIre: 20,
      misfireWanderUs: 9,
      noiseIre: 3,
      chromaGain: 2.6,
      hvSagUs: 5,
      fbMix: 0.35,
      fbGain: 1,
      fbZoom: 1.05,
    },
  },
  {
    name: 'mirrorPedal',
    displayName: 'mirror pedal',
    group: 'Circuit bent',
    blurb:
      'A reverse delay pedal on an audio mixer the video runs through, playing back one line at a time. A line of video played backwards is a mirror image, so everything in the picture meets its own reflection and the trails turn over on every lap.',
    patch: {
      deskOn: 1,
      deskQuality: 0.55,
      deskFader: 0.6,
      deskSend: 0.85,
      deskEchoLines: -0.07,
      deskPedalSpeed: -1,
      deskPedalChunk: 2,
      deskPedalKHz: 900,
      syncSlicer: 2,
      killThresh: 0,
      vHold: 0.3,
      chromaGain: 3.5,
      accLagLines: 60,
      afpcLagLines: 24,
    },
  },
  {
    name: 'negativeMirror',
    displayName: 'negative mirror',
    group: 'Circuit bent',
    blurb:
      "The mirror pedal with its output upside down, so the reflection is a negative and eats into the picture's sync pulses. The frame buckles around whatever is bright, a deck's one-line colour delay runs the colours down it, and each kick buckles it harder. Pick a sound at ♪ above the presets.",
    patch: {
      lineLoopGain: 1.015,
      lineLoopFeed: 0.09,
      deskOn: 1,
      deskQuality: 0.55,
      deskSend: 0.7,
      deskPedalFlip: 1,
      deskEchoLines: -0.07,
      deskPedalSpeed: -1,
      deskPedalChunk: 2,
      deskPedalKHz: 900,
      syncSlicer: 2,
      killThresh: 0,
      vHold: 0.3,
      chromaGain: 3.5,
      accLagLines: 60,
      afpcLagLines: 24,
    },
    mod: [{ target: 'deskAudioV', source: 'hit', rateHz: 1, depth: 0.06 }],
  },
  {
    name: 'runningColour',
    displayName: 'running colour',
    group: 'Circuit bent',
    blurb:
      "A worn tape in a deck whose one-line colour delay is patched back into itself. Each line's colour runs into the line below, so it pours down the picture and changes hue on the way, while the brightness stays where it was.",
    patch: {
      lineLoopGain: 1.015,
      lineLoopFeed: 0.09,
      colorUnderMix: 1,
      noiseIre: 3,
      chromaNoiseIre: 7,
      underJitterDeg: 5,
      lumaMHz: 2.6,
      demodMHz: 0.45,
      tbWowNs: 500,
      headSwitchNoise: 0.8,
      headSwitchShiftUs: 1.5,
      dropoutRate: 8,
      dropoutLenUs: 9,
      killThresh: 0,
      hvRing: 0.6,
      hvSagUs: 5,
      abl: 0.6,
      agc: 0.6,
      syncSlicer: 2,
      hHold: 0.25,
      chromaGain: 1.3,
    },
  },
  {
    name: 'mistunedDish',
    displayName: 'mistuned dish',
    group: 'RF / Broadcast',
    blurb:
      'A satellite receiver tuned to one side of the satellite. The link is FM, so the brightest parts of the picture are the frequencies nearest the edge of its filter. Past the edge there is only noise, and flames, skies and white walls tear open around whatever is dark.',
    patch: {
      dishOn: 1,
      dishOffMHz: 3,
      hHold: 0.25,
      hvRing: 0.6,
      hvSagUs: 5,
      abl: 0.6,
      agc: 0.6,
    },
  },
  {
    name: 'driftingSatellite',
    displayName: 'drifting satellite',
    group: 'RF / Broadcast',
    blurb:
      'A satellite receiver whose tuning will not hold still. Drifting one way it loses the bright parts of the picture, which tear out to black. Drifting the other way it loses the shadows and then the sync pulses, and the picture rolls. In between it is nearly clean.',
    patch: { dishOn: 1, dishOffMHz: 0 },
    mod: [{ target: 'dishOffMHz', source: 'lorenz', rateHz: 1.2, depth: 0.5 }],
  },
  {
    name: 'dishInTheLoop',
    displayName: 'dish in the loop',
    group: 'Feedback loops',
    blurb:
      'A camera pointed at a set that is fed by a mistuned satellite receiver, and the camera feeds the satellite. The holes the receiver tears in the highlights are filmed and sent round again, so they fill with colour the picture never had.',
    patch: {
      dishOn: 1,
      dishOffMHz: 2.4,
      fbMix: 0.75,
      fbGain: 1.03,
      fbZoom: 1.01,
      fbRotateDeg: 0.4,
    },
  },
  {
    name: 'latchedEnhancer',
    displayName: 'latched enhancer',
    group: 'Circuit bent',
    blurb:
      "Jumper from the enhancer's output back to its first stage. The two inverting stages make the loop positive feedback, so the picture snaps to black or white wherever it crosses the threshold and holds until the coupling capacitor lets go. Colour survives only on the transitions.",
    patch: {
      enhLoopGain: 0.92,
      enhLoopUs: 7,
      noiseIre: 1.5,
    },
  },
  {
    name: 'latchedCameraLoop',
    displayName: 'latched camera loop',
    group: 'Circuit bent',
    blurb:
      "A camera pointed at the set, with a latching enhancer inline between them. The enhancer snaps each line to black or white, the camera feeds that back a little zoomed, and the next pass latches on the stripes the last one drew. The stripes grow outward from the subject's edges and keep moving with it.",
    patch: {
      enhLoopGain: 0.9,
      enhLoopUs: 7,
      fbMix: 0.35,
      fbZoom: 1.03,
      noiseIre: 1.5,
    },
  },
  {
    name: 'howlroundLoom',
    displayName: 'howlround loom',
    group: 'Circuit bent',
    blurb:
      "The enhancer's peaking coil regenerative and generating its own sync, fed into a loop whose delay its video is pulling and whose ring mod re-multiplies every product. The howl, the servo warp and the raster lock combine into a full-field electric pattern with no picture left in it.",
    patch: {
      enhPeakMHz: 1.9,
      enhPeakQ: 0.95,
      enhPeakBoost: 3,
      enhSync: 0.8,
      enhSliceIre: 35,
      cfbMix: 0.6,
      cfbGain: 1.05,
      cfbServoUs: 3,
      cfbRing: 0.45,
      cfbLines: 1,
      abl: 0.7,
      fbIris: 0.8,
      fbMix: 0.35,
      fbZoom: 1.04,
      agc: 0.8,
      accLagLines: 14,
      chromaGain: 2,
      matrixClip: 0.7,
      crtSat: 1.4,
    },
  },
  {
    name: 'falseSync',
    displayName: 'false sync',
    group: 'Circuit bent',
    blurb:
      "The stabilizer's sync slicer raised into picture territory. Every dark area produces pulses of its own mid-line, and the set tears wherever the image goes dark.",
    patch: {
      enhSync: 1,
      enhSliceIre: 14,
      enhClampUs: 6,
      hHold: 0.6,
      noiseIre: 2,
    },
  },
  {
    name: 'paperclipChroma',
    displayName: 'shorted chroma',
    group: 'Circuit bent',
    blurb:
      "A wire from ground held on the chroma reference network three times a second, a fifth of a second at a time. While the short is down the set stops trusting the burst and its two demodulators stop sitting 90° apart, so hue shears rather than rotating: some colours come through the bite and their opposites do not. The colour AGC has tens of lines of burst memory here, so its gain responds to each short a good part of a frame late and colour blooms down the picture instead of snapping at either edge of the contact. A bite the set takes two or three frames to show takes five or six to let go of, so every one arrives quicker than it leaves. The gaps between contacts are random rather than counted off a clock, so two land together and then a stretch of nothing, which is what makes this read as somebody's hand instead of a machine.",
    patch: {
      // Three contacts a second at a fifth of a second each: the board is
      // shorted about half the time counting the tails, which is what makes
      // this a look rather than a clean picture with an occasional event in it.
      // The gaps still read, and they are what the rate is for.
      clipHz: 3.2,
      clipPoint: 3,
      clipBite: 1,
      clipDwellMs: 200,
      clipChatter: 0.25,
      accLagLines: 36,
      lumaMHz: 3.4,
      noiseIre: 2,
    },
  },
  {
    name: 'blackRestore',
    displayName: 'black restore',
    group: 'Phosphor / CRT',
    blurb:
      'Just the beam transfer: cutoff and gun gamma with no bloom. Lifts the decoded pedestal off the floor for a clean tube with a genuinely black background.',
    patch: {
      crtCutoff: 0.08,
      crtGamma: 2.2,
    },
  },
  {
    name: 'swingingMagnet',
    displayName: 'swinging magnet',
    group: 'Phosphor / CRT',
    blurb:
      'A big magnet wandering over the glass and turning slowly from one pole to the other. It bends the beams on their way to the screen, so the picture winds up round it, unwinds and winds up the other way. The beams also land on the wrong phosphors, which lays bands of every colour round the magnet. The tape is worn and the set has a weak supply, so the edges of the picture tear.',
    patch: {
      colorUnderMix: 1,
      underJitterDeg: 5,
      lumaMHz: 2.6,
      demodMHz: 0.45,
      killThresh: 0,
      hvRing: 0.6,
      abl: 0.6,
      agc: 0.6,
      syncSlicer: 2,
      hHold: 0.25,
      chromaNoiseIre: 7,
      noiseIre: 4,
      tbWowNs: 1500,
      headSwitchNoise: 0.8,
      headSwitchShiftUs: 8,
      dropoutRate: 12,
      dropoutLenUs: 40,
      accLagLines: 30,
      afpcLagLines: 40,
      hvSagUs: 16,
      magPull: 0.22,
      magReach: 0.45,
      magStain: 2,
      magX: 0.52,
      magY: 0.48,
      chromaGain: 1.5,
      crtSat: 1.25,
    },
    mod: [
      { target: 'magField', source: 'sine', rateHz: 0.25, depth: 0.42 },
      { target: 'magX', source: 'smooth', rateHz: 0.35, depth: 0.32 },
      { target: 'magY', source: 'smooth', rateHz: 0.27, depth: 0.28 },
    ],
  },
  {
    name: 'magnetised',
    group: 'Phosphor / CRT',
    blurb:
      'A speaker left against the cabinet, or a set moved without degaussing. A patch of mask stays magnetised and bends all three beams together. A triad is three dots 120° apart, so the same nudge over-excites the one it moves toward and starves the one opposite. The stain turns hue across itself instead of tinting flat, and it is fixed on the glass, so a rolling picture travels through it.',
    patch: {
      crtPurity: 1.1,
      crtPurityX: 0.31,
      crtPurityY: 0.63,
      crtPuritySize: 0.34,
      maskAmt: 0.45,
      maskPitch: 3,
      crtCutoff: 0.08,
      crtGamma: 2.2,
      crtSpot: 1.1,
      scanBeam: 0.68,
      scanBloom: 0.5,
    },
  },
  {
    name: 'misconverged',
    group: 'Phosphor / CRT',
    blurb:
      'Three guns firing through one mask from three positions, registered only in the middle. Sharp at the centre and fringing red and blue harder toward every corner. With the scan-velocity trick wired in on top, edges also get the asymmetric relief consumer sets used to fake sharpness: a white overshoot one side, a black notch the other.',
    patch: {
      crtConverge: 2.6,
      crtSvm: 1.2,
      crtSvmWidth: 3,
      crtSpot: 1.4,
      scanBeam: 0.74,
      scanBloom: 0.55,
      crtCutoff: 0.08,
      crtGamma: 2.2,
    },
  },
  // Stacks rather than single mechanisms: several stages misbehaving at once,
  // interfering with each other. The rest of the table is deliberately one
  // fault per preset — it is what makes a chip teachable — but the looks people
  // actually keep are usually three of them at the same time, and nothing here
  // reached that on its own.
  {
    name: 'transmissionFault',
    displayName: 'transmission fault',
    group: 'Full board',
    blurb:
      'Sync suppressed at the head-end while the colour crystal sits off frequency. Every line lands at its own offset and in a hue the line above it did not have.',
    patch: {
      scramble: 0.35,
      agc: 0.5,
      hHold: 0.3,
      hDetuneHz: 30,
      syncBendUs: 5,
      scDetuneKHz: 5,
      burstLock: 0.6,
      chromaGain: 1.6,
      encChromaMHz: 1.7,
      demodMHz: 1.1,
      noiseIre: 8,
      crtBloom: 0.4,
      crtGamma: 1.4,
    },
  },
  {
    name: 'nightMonitor',
    displayName: 'night monitor',
    group: 'Full board',
    blurb:
      'A monitor run hot in a dark room with a camera on it. The loop grows halos out of the highlights and the faceplate scatters them across the glass.',
    patch: {
      fbMix: 0.55,
      fbZoom: 1.01,
      fbGain: 1.06,
      fbFocus: 2,
      fbKnee: 0.7,
      fbVign: 0.6,
      crtBloom: 2,
      crtHalation: 2.5,
      crtGlow: 0.8,
      crtCutoff: 0.06,
      crtGamma: 1.5,
      crtSat: 1.3,
      noiseIre: 2,
    },
    // A loop sitting a hair over unity is a knife edge, and a tube warming up
    // does not hold a bias steady. Drifting the exposure across that edge is
    // what makes the halos breathe instead of settling.
    mod: [{ target: 'fbGain', source: 'smooth', rateHz: 0.03, depth: 0.01 }],
  },
  // Past the redline: every patch below sets at least one control beyond the
  // range it was tuned to, so none of these were reachable before the travel
  // was widened — which is the argument for writing them down rather than
  // leaving the extra range to be found by dragging a slider into its stop.
  //
  // Still the house rule: model the mechanism, let the look emerge. What is
  // different out here is only that the mechanisms are being driven past
  // anything the hardware would have survived, so what they interfere into is
  // no longer a broken television. They are aimed at disagreeing across the
  // frame rather than pumping all of it together — eight heads at uneven
  // spacing, arcs that cluster, a loop ringing against its own rails.
  {
    name: 'everyColourButOne',
    displayName: 'inverted skin key',
    group: 'Past the redline',
    blurb:
      "The loop's chroma keyer inverted and fed from the live picture. A wedge forty degrees either side of skin tone holds the loop out, so skin, orange and red stay a photograph. Every other hue, and every grey and white, goes over to the loop and smears into bands of its own colour. The frame store rewrites sync and burst, so the set stays locked and the surviving hue keeps its true colour. The wedge drifts a little, so the edge of what is still a picture moves. Tap the picture on the camera page to choose the colour that survives.",
    patch: {
      cfbMix: 0.72,
      cfbGain: 0.95,
      cfbDelayUs: 1.1,
      cfbLines: 1,
      cfbRing: 0.6,
      cfbServoUs: 0.1,
      cfbKey: -1,
      cfbKeyExt: 1,
      cfbKeyAcceptDeg: 40,
      cfbKeyHueDeg: 123,
      cfbKeySoft: 12,
      cfbGenlock: 1,
      chromaGain: 1.5,
    },
    // A walk of 27 degrees either side keeps the wedge on skin. A quarter-span
    // walk carried it off the face for most of its cycle.
    mod: [
      { target: 'cfbKeyHueDeg', source: 'smooth', rateHz: 0.04, depth: 0.075 },
    ],
  },
  {
    name: 'pastTheYoke',
    displayName: 'overscan',
    group: 'Past the redline',
    blurb:
      'The scan magnified far past anything the tube would frame, and bowed with it. A narrow band of raster stands in for a picture, barrelling against its own beam current.',
    patch: {
      vSize: 3.4,
      bendUs: 70,
      bendShape: 2,
      hvSagUs: 60,
      hvRing: 0.9,
      abl: 0.5,
      hDetuneHz: 900,
      noiseIre: 3,
    },
  },
  {
    name: 'arcStorm',
    displayName: 'arc storm',
    group: 'Past the redline',
    blurb:
      'Eighteen arcs a frame at three times peak white, over a tape that has shed most of its oxide. The hits arrive clustered and the stick-slip shear moves under them, so nothing lands twice in the same place.',
    patch: {
      impulseRate: 18,
      impulseIre: 320,
      strikeRate: 11,
      dropoutRate: 220,
      dropoutLenUs: 40,
      // Enough snow to read as a failing front end, not so much that it buries
      // the arcs and the shear — those are the mechanisms this is about, and
      // past about 40 IRE the uniform noise is all that is left.
      noiseIre: 32,
      tbStickNs: 8000,
      tbJitterNs: 2200,
    },
  },
  {
    name: 'railSlam',
    displayName: 'rail slam',
    group: 'Past the redline',
    blurb:
      'The composite bus fed back at more than unity, ninety lines up, through a resonance that howls. The loop clips to a square and stays there. It cannot run away, so it rings instead.',
    patch: {
      // Just over unity, not far over. The loop clips instead of diverging, so
      // gain this side of the rail rings and gain well past it just pins every
      // sample to +110 and hands back a flat white frame — the saturation is
      // the sound, but only while something still gets through unsaturated.
      cfbMix: 0.93,
      cfbGain: 1.1,
      cfbTrail: 0.96,
      cfbLines: 90,
      cfbDelayUs: 22,
      cfbFilterMHz: 2.4,
      cfbFilterQ: 0.85,
      cfbFilterBoost: 5,
      cfbRing: 0.5,
      noiseIre: 2,
    },
  },
  {
    name: 'chromaRails',
    displayName: 'chroma rails',
    group: 'Past the redline',
    blurb:
      "Colour driven six times past the knob's top into output stages with no headroom left, under a colorized pulse laid over the picture. The guns hit their rails one at a time, so every hue on screen slides to whichever corner of the cube it reached first and the picture comes back in four colours.",
    patch: {
      // The two together are the look; either alone is not it. Gain past 1
      // with the matrix fitting back into gamut (matrixClip 0) just makes
      // vivid colour, and the hard rails do nothing to a picture whose chroma
      // never reaches them — so the palette only collapses to primaries
      // when the overdrive and the clipping are both on.
      chromaGain: 6,
      matrixClip: 1,
      // Twenty-one cycles down the frame rather than twenty: an exact multiple
      // stands still and reads as a texture somebody drew, and the whole point
      // is that nobody drew it. The odd hertz makes the stack creep.
      synthOver: 0.55,
      synthAHz: 638,
      synthShape: 3,
      synthLevel: 2.2,
      // The colorizer is what puts the bars on the wheel; without it they are
      // grey and clip to white, and white is the one thing this palette has
      // none of.
      synthColor: 0.8,
      synthHueDeg: 40,
      // A comb rather than the stock trap, which is the one place this patch
      // asks for a better receiver instead of a worse one. A colorized pulse
      // hands the encoder more chroma sideband than the notch can tell from
      // detail, so on trap every bar comes back shredded into line-rate hash
      // and the flat blocks the clipping is supposed to produce never appear.
      combMode: 2,
      crtSat: 2,
      // A mistrack stripe up at the top edge, where a head switch would sit.
      trackAmt: 0.3,
      trackPos: 0.04,
      noiseIre: 3,
    },
    // Colorizer phase rather than anything in the picture: rotating all three
    // phase shifts together slides the palette round the wheel without moving
    // a single edge, so the bars stay exactly where the oscillator put them
    // and only which four colours survive the rails changes. Slow, and short
    // of a full turn — a wire that carousels the whole wheel reads as a demo
    // of the colorizer rather than as a set drifting.
    mod: [{ target: 'synthHueDeg', source: 'sine', rateHz: 0.04, depth: 0.35 }],
  },
  {
    name: 'outOfHeadroom',
    displayName: 'out of headroom',
    group: 'Past the redline',
    blurb:
      'Two controls and nothing else: colour driven nine times up, into output amplifiers that simply hit their rails. Every hue on screen slides to whichever corner of the RGB cube it reached first, and the picture comes back in primaries. The mechanism on its own, to lay over whatever is already on the board.',
    patch: {
      // Deliberately bare. Everything else that reads as this look — bars,
      // hash, a phosphor — is a separate mechanism that happens to sit well
      // with it, and bundling any of them here would stop this being the one
      // thing you can drag partway into another patch to find out what the
      // rails alone are doing to it.
      chromaGain: 9,
      matrixClip: 1,
    },
  },
  {
    name: 'soundAtTheRails',
    displayName: 'audio on video',
    group: 'Past the redline',
    blurb:
      'The audio patched straight into the video input under output stages with no headroom left, so loud passages land on the burst and the whole frame snaps between primaries on the beat. The waveform is on the deflection and the demodulator reference as well, drawing itself into the geometry and the hue one sample per scan line. Pick a sound at ♪ above the presets.',
    patch: {
      chromaGain: 6,
      matrixClip: 1,
      // Hot enough to reach the burst and the sync tips, which is the whole
      // reason this is the audio routing that pairs with the rails: it moves
      // the colour reference rather than the picture, so what the beat does is
      // re-decide which corner every hue clips to.
      audioIre: 90,
      audioHueDeg: 60,
      audioBendUs: 30,
      audioGain: 4,
      noiseIre: 2,
    },
  },
  {
    name: 'lightThatStays',
    displayName: 'inverted gamma',
    group: 'Past the redline',
    blurb:
      'A phosphor that gives almost nothing back, scattering sideways as it goes, under a gun with its gamma inverted. Everything the beam has touched is still on the glass, spreading.',
    patch: {
      phosphor: 0.999,
      phosphorBleed: 0.9,
      phosphorSkew: 5,
      // Gamma this far under 1 lifts the floor as hard as it lifts the mids,
      // and a tube whose black is white has nothing for the glow to sit on. The
      // cutoff puts the floor back: the gun stays off below the knee, so the
      // lifted part is only what the beam actually lit.
      crtGamma: 0.4,
      crtCutoff: 0.15,
      crtSat: 4.5,
      crtBloom: 3,
      crtHalation: 2.5,
      crtSpot: 6,
    },
    // A phosphor that holds this long has nothing to show on a still frame —
    // the trail IS the motion, so with a static source the whole patch reads as
    // a slightly soft picture. Lorenz rather than an LFO because a periodic
    // sweep would lay its trail back down on itself every cycle and average
    // out; the chaotic one never quite repeats, so the light accumulates
    // somewhere new each pass and the smear stays spatial.
    mod: [{ target: 'bendUs', source: 'lorenz', rateHz: 0.08, depth: 0.04 }],
  },
  {
    name: 'servicePosition',
    displayName: 'service position',
    group: 'Sync / Deflection',
    blurb:
      "The vertical scan shrunk to seventy percent, the way a set is opened up on the bench, with vertical hold loosened until the oscillator wins. The picture rolls through the raster while the vertical interval stays put on the glass: the VITS dashes, Macrovision's pulse train, the head-switch band underneath. The caption is painted on the set's own raster too, so it sits still while the picture travels behind it.",
    patch: {
      vSize: 0.7,
      vHold: 0.35,
      vFreqHz: 57,
      macrovision: 0.8,
      cc: 1,
      ccBox: 0.9,
      headSwitchShiftUs: 2.5,
      headSwitchNoise: 0.7,
      scanBeam: 0.84,
    },
  },
  {
    name: 'foldover',
    group: 'Sync / Deflection',
    blurb:
      'The vertical output stage dying. Its ramp curves, so the top of the picture is squeezed and the bottom stretched, and it saturates a little past the middle: the sweep stops, the yoke pulls the beam back up, and the rest of the frame is drawn upside down over the top half. Every line in the knee lands on one row, which glows white. Deflection-domain, so the picture folds and hue never moves.',
    patch: {
      vFold: 0.5,
      vLin: 0.25,
      hvSagUs: 2,
      scanBeam: 0.8,
      crtBloom: 0.4,
      phosphor: 0.6,
      phosphorBleed: 0.2,
    },
    // The one-shot is the set giving out on cue: a pad folds the picture to the
    // top quarter and lets it recover.
    mod: [
      { target: 'vFold', source: 'smooth', rateHz: 0.07, depth: 0.12 },
      { target: 'vFold', source: 'trig', rateHz: 1.2, depth: 0.5 },
    ],
  },
  {
    name: 'powerOff',
    displayName: 'power off',
    group: 'Sync / Deflection',
    blurb:
      'Click it and the mains drops out for a moment. The vertical stage dies first, so the picture folds into one bright line carrying the whole beam current while its afterglow fades on the glass. When the supply comes back the scan opens out again over a couple of seconds.',
    patch: {
      phosphor: 0.9,
      phosphorBleed: 0.25,
      crtBloom: 0.8,
      crtHalation: 0.6,
      scanBeam: 0.8,
    },
    mod: [
      { target: 'vSize', source: 'pull', rateHz: 1.2, depth: 0.5 },
      { target: 'hvSagUs', source: 'trig', rateHz: 1.2, depth: 0.06 },
    ],
  },
  {
    name: 'powerOn',
    displayName: 'power on',
    group: 'Sync / Deflection',
    blurb:
      'Click it and the set is switched on cold. The scan starts as one line carrying the whole beam current, the beam limiter reads the surge and throttles the gun, and over half a second the vertical stage comes up and the picture opens out of the line, the HV sagging under it as it fills.',
    patch: {
      phosphor: 0.9,
      phosphorBleed: 0.25,
      crtBloom: 0.8,
      crtHalation: 0.6,
      scanBeam: 0.8,
    },
    mod: [
      { target: 'vSize', source: 'pull', rateHz: 3.5, depth: 0.248 },
      { target: 'abl', source: 'trig', rateHz: 0.6, depth: 0.9 },
      { target: 'hvSagUs', source: 'trig', rateHz: 2.5, depth: 0.06 },
    ],
  },
  {
    name: 'knockedSet',
    displayName: 'knocked set',
    group: 'Sync / Deflection',
    blurb:
      'Someone slaps the cabinet. Click it and the yoke jolts on its mount and rings: the raster swings in size and bends sideways, each swing smaller than the last, until the set settles.',
    patch: {
      bendShape: 1,
    },
    mod: [
      { target: 'bendUs', source: 'ring', rateHz: 5, depth: 0.12 },
      { target: 'vSize', source: 'ring', rateHz: 8, depth: 0.04 },
    ],
  },
  {
    name: 'handOnTheEars',
    displayName: 'rabbit ears',
    group: 'RF / Broadcast',
    blurb:
      'Someone touches the rabbit ears. Click it and a body near the aerial detunes it and reflects the signal, so a ghost swings from a positive image to an inverted one and back while the tuning drifts, each swing smaller than the last, until the hand pulls away and the picture settles.',
    patch: {
      ghostDelayUs: 2.5,
    },
    mod: [
      { target: 'ghostGain', source: 'ring', rateHz: 3, depth: 0.09 },
      { target: 'rfMistuneMHz', source: 'ring', rateHz: 2, depth: 0.1 },
    ],
  },
  {
    name: 'lightning',
    group: 'RF / Broadcast',
    blurb:
      'A storm cell passes over the aerial. Click it and a flurry of lightning strikes crosses the carrier, each a run of whole lines of hash that lands on sync and the beam load, so the raster tears and the supply sags. The storm also weakens the signal while it lasts. The strikes thin out over a couple of seconds and the AGC pumps the picture back to level.',
    patch: {
      agc: 0.6,
      hvRing: 0.3,
    },
    mod: [
      { target: 'strikeRate', source: 'trig', rateHz: 0.9, depth: 0.5 },
      { target: 'impulseRate', source: 'trig', rateHz: 1.4, depth: 0.5 },
      { target: 'rfSnow', source: 'trig', rateHz: 1, depth: 0.3 },
      { target: 'hvSagUs', source: 'trig', rateHz: 1.5, depth: 0.06 },
    ],
  },
  {
    name: 'plugJiggle',
    displayName: 'plug jiggle',
    group: 'Bad cables',
    blurb:
      'A plug hangs on its own cable weight. Click it and the plug gets knocked: bands of lines lose contact and make it again, re-rolled every frame, until the contacts seat and the picture comes back clean.',
    patch: {
      connectorMode: 2,
      noiseIre: 1,
    },
    mod: [
      { target: 'connectorGlitch', source: 'trig', rateHz: 1.3, depth: 0.7 },
    ],
  },
  {
    name: 'channelChange',
    displayName: 'channel change',
    group: 'Sync / Deflection',
    blurb:
      'Click it and the tuner changes channel. The new carrier arrives off-tune in a burst of snow, both holds let go, so the picture rolls and tears while the oscillators hunt for the new sync, and over a second the AFC pulls the carrier in and the holds tighten until it locks clean.',
    patch: {
      vFreqHz: 58,
    },
    mod: [
      { target: 'rfSnow', source: 'trig', rateHz: 3, depth: 1 },
      { target: 'rfMistuneMHz', source: 'trig', rateHz: 2.5, depth: 0.3 },
      { target: 'vHold', source: 'pull', rateHz: 1.2, depth: 0.85 },
      { target: 'hHold', source: 'pull', rateHz: 2, depth: 0.16 },
    ],
  },
  {
    name: 'splitPhase',
    displayName: 'split phase',
    group: 'A/B mixing',
    blurb:
      'Two decks plugged into outlets on opposite legs of a split-phase service, each with its own ground loop. The two hum bars are the same bar half a cycle apart, so where one lifts the picture the other dims it. Both lift their own sync tips, so which feed wins the sync contest alternates with the hum, and the picture rolls with the bars rather than just wearing them.',
    patch: {
      aHumIre: 32,
      bHumIre: -32,
      bGain: 0.55,
      agc: 1,
      hHold: 0.5,
    },
  },
  {
    name: 'potMixer',
    displayName: 'pot mixer',
    group: 'A/B mixing',
    blurb:
      "Two unlocked sources on the ends of one dirty 1 kΩ pot, and a hand throwing it. Nothing buffers either source, so the wiper sets how much of each sync reaches the set, and the picture tears between the two as the weight swings. The receiver's AGC chases the level the pot loses through the middle of its throw, and the dirty track crackles while the wiper moves.",
    patch: {
      mixPot: 1,
      mixPotPos: 0.4,
      mixPotHand: 1,
      agc: 1,
    },
  },
  {
    name: 'partsDrawer',
    displayName: 'parts drawer',
    group: 'A/B mixing',
    blurb:
      "A mixer built from a parts drawer. A dirty pot thrown by hand crossfades two unlocked sources, a diode across the bus multiplies them, and a worn relay cuts the bottom of every frame to B. Below the cut the relay chatters between A, B and nothing for forty lines, and the stretches of B that land on lines carrying A's burst come out at the wrong hue.",
    patch: {
      mixPot: 1,
      mixPotPos: 0.45,
      mixPotHand: 1,
      bRing: 0.5,
      busCut: 0.35,
      busBounce: 1,
      agc: 1,
    },
  },
  {
    name: 'wiggledPlugs',
    displayName: 'wiggled plugs',
    group: 'A/B mixing',
    blurb:
      "Both inputs loose in their jacks. Where A's pin drops, its bands collapse to snow and the receiver locks to B's pulses for the length of the band, so the picture snaps between two geometries a band at a time. Where A's shield lifts instead, hum lands on those bands and the level walks while the picture survives. B's own plug is on the centre pin, so B stops fighting for a band and then comes back.",
    patch: {
      aConnector: 0.35,
      aConnectorMode: 2,
      bConnector: 0.3,
      bConnectorMode: 0,
      bGain: 0.6,
      bDetuneHz: 25,
      hHold: 0.6,
    },
  },
  {
    name: 'threeServos',
    displayName: 'three servos',
    group: 'Feedback loops',
    blurb:
      'A camera loop with three servos inside it: the auto-iris metering the monitor it feeds, the beam limiter pulling drive down after bright content, and an underdamped HV tank ringing the geometry on every bright edge. Each has its own natural frequency, so they beat instead of settling, and the picture pours through the ringing scan like liquid.',
    patch: {
      fbMix: 0.7,
      fbGain: 1.5,
      fbZoom: 0.975,
      fbIris: 0.9,
      fbFocus: 1.2,
      fbKnee: 0.5,
      fbBlack: 0.03,
      abl: 0.9,
      hvSagUs: 35,
      hvRing: 0.9,
      crtBloom: 0.6,
      chromaGain: 1.15,
    },
  },
  {
    name: 'cometTails',
    displayName: 'comet tails',
    group: 'Feedback loops',
    blurb:
      "A tube camera on the loop. Its target holds charge the reading beam fails to clear, so dark detail smears behind motion, and a highlight charges it past what the beam can carry in a field, so every bright point drags a trail that holds its brightness and then collapses. The red tube lags most and the trails run orange. Each lap re-photographs the last lap's trails, so they feed themselves.",
    patch: {
      fbMix: 0.5,
      fbGain: 1.35,
      fbZoom: 1.005,
      fbFocus: 0.8,
      fbLag: 0.35,
      fbComet: 0.7,
      fbKnee: 0.5,
      fbBlack: 0.05,
      crtCutoff: 0.12,
      crtGamma: 1.6,
      crtSat: 1.2,
      crtBloom: 2,
      crtHalation: 3,
    },
  },
  {
    name: 'nightTube',
    displayName: 'night tube',
    group: 'Feedback loops',
    blurb:
      'The same tube camera at night. Beam cutoff crushes everything under the highlights to black, so what the target holds is points of light, and each one drags an orange comet behind it that the loop photographs again. Point it at headlights, a candle, or a cartoon with a white skeleton in it.',
    patch: {
      fbMix: 0.5,
      fbGain: 1.3,
      fbZoom: 1.0,
      fbFocus: 0.6,
      fbLag: 0.25,
      fbComet: 0.85,
      fbKnee: 0.4,
      fbBlack: 0.06,
      crtCutoff: 0.15,
      crtGamma: 1.6,
      crtSat: 1.3,
      crtBloom: 0.9,
      crtHalation: 0.6,
      crtGlow: 0.04,
    },
  },
  {
    name: 'hairOffTheCrystal',
    displayName: 'crystal beat',
    group: 'Circuit bent',
    blurb:
      "The synth's oscillator laid over the picture and parked a few hundred hertz off 3.579545 MHz. Brightness at the subcarrier frequency is chroma to the encoder, so it hands the decoder a colour, and the small detune walks that colour round the wheel across every line. The picture comes back under a rainbow raster made of nothing but a sine wave, with the subcarrier itself showing through as dots.",
    patch: {
      synthOver: 0.6,
      synthAHz: 3580200,
      synthShape: 2,
      synthLevel: 1.6,
      chromaGain: 2,
      svideoBleed: 0.35,
    },
    // A fraction of an eight-megahertz span: a few hundred hertz of wander,
    // which is a warm crystal rather than a hand on the knob.
    mod: [
      { target: 'synthAHz', source: 'smooth', rateHz: 0.05, depth: 0.0002 },
    ],
  },
  {
    name: 'clampInThePicture',
    displayName: 'loose clamp',
    group: 'Circuit bent',
    blurb:
      "The enhancer's clamp gate dragged off the back porch and into active video. Black level is then set by whatever the picture happens to be at that instant on each line, so the level bounces line to line with the image and the frame posterizes into slabs. An undersized coupling capacitor drags a dark streak behind anything bright, and the detail stage rings on the edges that survive.",
    patch: {
      enhClampUs: 24,
      enhDroopUs: 110,
      enhPeakMHz: 1.3,
      enhPeakQ: 0.55,
      enhPeakBoost: 2.5,
      agc: 0.6,
    },
  },
  {
    name: 'colourAStepRight',
    displayName: 'chroma delay',
    group: 'Tape wear',
    blurb:
      "The deck's chroma path mistrimmed against its luma path by a microsecond and a half. Every coloured area sits that far right of the edge it belongs to, bleeding out of one side of things and falling short of the other. The burst travels the same path, so hue stays correct, which tells a Y/C delay from a timebase error. More than half the delayed burst falls outside the set's burst gate, so the set reads a weak burst and roughly doubles the saturation.",
    patch: {
      colorUnderMix: 1,
      ycDelayNs: 1400,
      chromaGain: 2,
    },
  },
  {
    name: 'aimedAtTheVcr',
    displayName: 'copy-guard stripes',
    group: 'Tape wear',
    blurb:
      'Copy protection meeting a set that trusts the vertical interval. Colorstripe rotates the burst on walking bands of lines, so those bands come back in the wrong hue, and the AGC pulses in the vertical interval make the set crush its gain. This set is also a VIR receiver, trusting line 19 to trim its own hue and saturation, and line 19 is inside the damaged interval, so the whole frame drifts after the bands.',
    patch: {
      macrovision: 0.7,
      mvStripeDeg: 150,
      vir: 1,
      virLag: 15,
      agc: 1,
      colorUnderMix: 0.6,
      chromaGain: 1.4,
    },
  },
  {
    name: 'oneHeadPacked',
    displayName: 'clogged head',
    group: 'Tape wear',
    blurb:
      'One of the two video heads clogged with oxide. The heads take turns, one sweep each, so the picture and a field of snow alternate at thirty hertz, and sync goes down with the dead sweep so the receiver tears through the snow rather than framing it.',
    patch: {
      headClog: 0.75,
      colorUnderMix: 0.8,
      chromaNoiseIre: 8,
      hHold: 0.4,
    },
  },
  {
    name: 'tapeIn',
    displayName: 'tape in',
    group: 'Tape wear',
    blurb:
      'A cassette just pushed into the deck and set to play. The deck outputs its blue background for a second and a half, then the picture comes in with the tracking servo still hunting for the track, and the counter starts from zero. The deck draws the blue and PLAY from its own sync, so the word holds steady there. Once the picture is in, the deck times the word from the sync on the tape, and it rides the wobble of the picture.',
    patch: {
      osd: 1,
      osdHoldS: 5,
      osdBlueS: 1.5,
      osdCounter: 1,
      trackHunt: 0.75,
      trackKick: 0.9,
      trackAmt: 0.1,
      lumaMHz: 2.8,
      lumaPeak: 0.9,
      noiseIre: 2,
      colorUnderMix: 1,
      underJitterDeg: 4,
      tbJitterNs: 200,
      headSwitchShiftUs: 0.8,
      headSwitchNoise: 0.4,
    },
  },
  {
    name: 'flowingGrain',
    displayName: 'flowing grain',
    group: 'Tape wear',
    blurb:
      "A deck's dropout patcher firing on anything bright. It holds the last good line and plays it over and over, a little off to one side each time, so bright areas turn into rippling coloured grain that flows around the subject.",
    patch: {
      misfireMode: 1,
      misfireLevelIre: 55,
      noiseIre: 3,
      chromaGain: 1.8,
      crtSat: 1.3,
    },
  },
  {
    name: 'tornToTheOutline',
    displayName: 'torn to the outline',
    group: 'Tape wear',
    blurb:
      "A timebase corrector that takes the edge of the subject for sync, so every scan line starts from the outline and the picture rips along it. The deck's dropout patcher fires on the highlights and fills them with old lines.",
    patch: {
      relockPull: 0.5,
      misfireMode: 1,
      misfireLevelIre: 60,
      misfireNoiseIre: 20,
      noiseIre: 4,
      chromaGain: 1.6,
      crtSat: 1.3,
    },
  },
  {
    name: 'tintInASlowHand',
    displayName: 'tint sweep',
    group: 'Decoder',
    blurb:
      'The tint knob walked slowly through its whole travel while the two demodulator axes drift off quadrature. Tint turns every hue together and the axis shears the wheel, so some colours come through and their opposites do not, and which ones changes as the two wander. Nothing in the geometry moves. Colour is the only thing on the board that is.',
    patch: {
      demodAxisDeg: 70,
      chromaGain: 2.2,
      matrixClip: 0.6,
      crtSat: 1.3,
    },
    mod: [
      { target: 'tintDeg', source: 'smooth', rateHz: 0.06, depth: 0.4 },
      { target: 'demodAxisDeg', source: 'sine', rateHz: 0.03, depth: 0.3 },
    ],
  },
  {
    name: 'overmodulatedChyron',
    displayName: 'overmodulated chyron',
    group: 'Switcher',
    blurb:
      'A lower third laid in at 120 IRE, past peak white, with the key trimmed four samples behind the fill. Background shows through one side of every stem and a hard shadow runs down the other. Type at full swing is the harshest thing a composite line carries, so the AGC pumps on it and the sound carrier leaks through as a herringbone. The words are the caption, under Captions.',
    patch: {
      cgMix: 1,
      cgFill: 120,
      cgScale: 4,
      cgX: 0.05,
      cgY: 0.36,
      cgKeyDelayNs: 280,
      cgEdgeX: 6,
      cgEdgeY: 4,
      agc: 1,
      soundIre: 14,
      noiseIre: 2,
    },
  },
  {
    name: 'bentFontRom',
    displayName: 'bent font ROM',
    group: 'Switcher',
    blurb:
      "The same words through two boxes with pins held on their font ROMs. The chyron at the switcher has an address line held high, so its whole font is substituted for a neighbour a fixed distance away in the chip. The set's caption decoder has a low address line and a data line held, so every glyph grows a seam and one column of dots is held down the page. Snow on line 21 adds the misspellings a bad wire makes, which are random where the bends are not.",
    patch: {
      cc: 1,
      ccBox: 1,
      ccRomAddr: 2,
      ccRomData: -5,
      cgMix: 0.9,
      cgY: 0.08,
      cgScale: 3,
      cgRomAddr: 9,
      noiseIre: 10,
    },
  },
  {
    name: 'scrambledCharacterRom',
    displayName: 'scrambled character ROM',
    group: 'Switcher',
    blurb:
      "Two character generators failing in different places. The chyron's cell-height strap is five rows out and a pair of its address lines are transposed, so its address walks out of the cell the raster is drawing and each scan line arrives off a different character: the lower third shears into a diagonal slice of the whole font. The set's decoder has an intact font and a bent page counter, so its caption is spelled correctly in the wrong order, with a seventh of the array decayed to lit dots on top. Both counters are also slipping, which is the one fault on these chips that moves: the chyron's font crawls up through its cells and the caption's page walks a cell sideways every ten frames, over damage that is otherwise fixed.",
    patch: {
      cc: 1,
      ccBox: 1,
      ccRomRot: 0.14,
      ccPageAddr: 2,
      cgMix: 0.9,
      cgY: 0.08,
      cgScale: 3,
      cgRomStride: 5,
      cgRomCross: 5,
      cgRomSlip: 0.35,
      ccPageSlip: 0.1,
    },
  },
  {
    name: 'thePictureInTheType',
    displayName: 'inverted chyron key',
    group: 'Switcher',
    blurb:
      "The chyron's key cut the other way. The fill wire is black everywhere the characters are not, so an inverted key lays black over the whole raster and the picture shows only through the letters, six samples to the dot.",
    patch: {
      cgMix: 1,
      cgInvert: 1,
      cgScale: 6,
      cgX: 0.02,
      cgY: 0.2,
    },
  },
  {
    name: 'scrambledIdent',
    displayName: 'scrambled ident',
    group: 'Switcher',
    blurb:
      'A station ident keyed in hot, past peak white, and sent down the scrambled channel. The type is the brightest thing on the line, so it keeps its shape while the sync it rides tears it sideways and the colour loops roll rainbow bands through the letters and everything around them. The key is trimmed three samples late, so each stem carries a hard shadow. The words are the caption.',
    patch: {
      cgMix: 1,
      cgFill: 120,
      cgScale: 5,
      cgX: 0.04,
      cgY: 0.3,
      cgKeyDelayNs: 210,
      cgEdgeX: 5,
      cgEdgeY: 3,
      scramble: 0.7,
      hDetuneHz: 4,
      agc: 0.4,
      hHold: 0.3,
      hvSagUs: 14,
      hvRing: 0.2,
      killThresh: 8,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 1.8,
      matrixClip: 1,
      scDetuneKHz: 0.06,
      burstLock: 0.3,
      noiseIre: 2,
    },
    mod: [
      { target: 'scDetuneKHz', source: 'lorenz', rateHz: 0.2, depth: 0.00005 },
    ],
  },
  {
    name: 'typeEcho',
    displayName: 'type echo',
    group: 'Switcher',
    blurb:
      'The chyron keyed in ahead of the mixer loop, with the loop keyed at 85 IRE so the type is the only thing bright enough to go round. Each pass lands two lines higher and a fraction of a microsecond later, so the words leave a smear that climbs up and to the right through a picture that stays clean. The loop delay wanders, which walks the hue of each echo.',
    patch: {
      cgMix: 1,
      cgFill: 115,
      cgScale: 5,
      cgX: 0.04,
      cgY: 0.3,
      cfbMix: 0.93,
      cfbKey: 0.9,
      cfbKeyLevel: 85,
      cfbKeySoft: 8,
      cfbDelayUs: 0.7,
      cfbLines: -2,
      cfbGenlock: 1,
      cfbGain: 1.02,
      cfbTrail: 0.5,
    },
    mod: [
      { target: 'cfbDelayUs', source: 'lorenz', rateHz: 0.08, depth: 0.01 },
    ],
  },
  {
    name: 'fontCrawl',
    displayName: 'font crawl',
    group: 'Switcher',
    blurb:
      "The chyron's font ROM with its cell strap three rows out, two address lines crossed, and both resets on its address counter slipping. Every scan line reads from a different part of the chip, and the slip moves the whole page through the font from frame to frame, so the caption becomes a crawling field of glyph fragments that keeps its line length. A little bit rot speckles it.",
    patch: {
      cgMix: 1,
      cgScale: 5,
      cgX: 0.04,
      cgY: 0.3,
      cgRomStride: 3,
      cgRomCross: 4,
      cgRomSlip: 0.6,
      cgRomLineSlip: 0.04,
      cgRomRot: 0.12,
    },
    mod: [
      { target: 'cgRomLineSlip', source: 'lorenz', rateHz: 0.1, depth: 0.3 },
    ],
  },
  {
    name: 'heldRaster',
    displayName: 'held raster',
    group: 'Switcher',
    blurb:
      "The chyron's fill patched to the mixer loop's frame store and its key inverted. The store records every frame with the chyron in it, so everywhere outside the letters keeps the frame it held when the page loaded, and the moving picture shows only through the type, six samples to the dot. A still picture looks unchanged, because the held frame and the live one are the same; it needs a clip, a camera or a generator that moves.",
    patch: {
      cgMix: 1,
      cgFillFrom: 1,
      cgInvert: 1,
      cgScale: 6,
      cgX: 0.02,
      cgY: 0.2,
    },
  },
  {
    name: 'pageShuffle',
    displayName: 'page shuffle',
    group: 'Switcher',
    blurb:
      "A line held on the chyron's page-memory counter, with that counter also slipping. The font is intact, so every character is legible, but each one is read from the wrong cell: words repeat, fragment and walk across the block. Bit rot thins the strokes and the edge generator gives every letter a shadow.",
    patch: {
      cgMix: 1,
      cgScale: 5,
      cgX: 0.04,
      cgY: 0.3,
      cgPageAddr: 3,
      cgPageSlip: 0.25,
      cgRomRot: -0.15,
      cgEdgeX: 3,
      cgEdgeY: 2,
    },
  },
  {
    name: 'wanderingInset',
    displayName: 'wandering inset',
    group: 'Switcher',
    blurb:
      'Source B squeezed into a DVE inset that nobody is steering. Its position walks at random, re-encoded genlocked to the house raster, so the box dot-crawls but never beats.',
    patch: {
      pipMix: 1,
      pipW: 0.5,
      pipH: 0.5,
      pipBorder: 0.02,
      pipSoft: 0.005,
    },
    mod: [
      { target: 'pipX', source: 'walk', rateHz: 2, depth: 0.5 },
      { target: 'pipY', source: 'walk', rateHz: 1.6, depth: 0.5 },
    ],
  },
]

// Whether a look has anything to show without a second source. The A/B group
// is the obvious case, and the inset is the other: it is a window onto B, and
// with B off it is a window onto nothing. The rollers use this to leave both
// out when slot B is empty, so a roll never lands on a look that reads as the
// picture untouched.
export const needsSourceB = (p: PresetDef): boolean =>
  p.group === 'A/B mixing' ||
  (p.patch.pipMix !== undefined && p.patch.pipMix > 0)

export function presetControls(patch: Partial<Controls>): Controls {
  return { ...DEFAULT_CONTROLS, ...patch }
}

export function controlsEqual(a: Controls, b: Controls): boolean {
  return CONTROL_KEYS.every(k => a[k] === b[k])
}

// Each authored patch resolved against the defaults, once, at module load. The
// patches are static, so the resolution is too — and everything that compares
// against a preset (`matchPreset` on every panel render, the blender on every
// pointer step of a weight drag) was rebuilding all 66 full 213-key objects to
// do it. That was half a millisecond per write, spent re-deriving a constant.
const PRESET_FULL: ReadonlyMap<PresetDef, Controls> = new Map(
  PRESETS.map(p => [p, presetControls(p.patch)]),
)

// The table by name. A preset's name is its identity everywhere it is written
// down — `?preset=`, `mix.lastPreset`, a recipe's weights, a MIDI binding — so
// every one of those has to get from a name back to the def, and each did it
// with its own `PRESETS.find`. The blender's two ran inside a loop over the
// recipe on every pointer step of a weight drag.
export const PRESET_BY_NAME: ReadonlyMap<string, PresetDef> = new Map(
  PRESETS.map(p => [p.name, p]),
)

// A preset's full control-set. Falls back to resolving on the spot for a def
// that isn't one of PRESETS' own — nothing hands one in today, and the map
// lookup should not be the reason that stops working.
function fullControls(p: PresetDef): Controls {
  return PRESET_FULL.get(p) ?? presetControls(p.patch)
}

// How much of each preset is dialed in, by preset name. Absent or 0 is off.
export type PresetWeights = ReadonlyMap<string, number>

// Which controls a preset moves off stock. Derived once per preset from the
// same PRESET_FULL the blender reads, because the roll has to know what a
// candidate would tread on before it picks it — and because `matchPreset`
// below decides a whole preset from the size of one of these.
const PRESET_KEYS: ReadonlyMap<string, ReadonlySet<ControlKey>> = new Map(
  PRESETS.map(p => {
    const full = fullControls(p)
    return [
      p.name,
      new Set(CONTROL_KEYS.filter(k => full[k] !== DEFAULT_CONTROLS[k])),
    ]
  }),
)

// The preset whose full control-set exactly matches `values`, if any.
//
// Decided from the keys the board holds off stock rather than by comparing it
// against each preset in full. The two are the same question: every key where
// the board and a preset both sit at stock agrees for free, so a preset matches
// exactly when it moves the same keys the board does and agrees on those. One
// pass over the board answers it for all of them, and each preset is then a
// size comparison and a handful of reads.
//
// It is worth the restatement because of what the old spelling cost in place.
// `PRESETS.find(p => controlsEqual(fullControls(p), values))` is 85 presets ×
// 252 keys, and a board that matches nothing — anyone who has touched a knob —
// scans all of them: 21,420 reads. Against a fresh object that is 149 us;
// against the **live** board it is 612 us, because a `Controls` that has been
// spread and then written to by the glide, the bay and every drag reads about
// three times slower than the module literal it came from, and this had 21,420
// of those to do. It runs in a render body, so a panel update wore it.
export function matchPreset(values: Controls): PresetDef | undefined {
  const off = CONTROL_KEYS.filter(k => values[k] !== DEFAULT_CONTROLS[k])
  return PRESETS.find(p => {
    const moved = PRESET_KEYS.get(p.name)
    // Size, then values, and nothing checks membership: a key in `off` whose
    // value agrees with the preset's is a key the preset moved too, so `off`
    // is already a subset and matching sizes make it the same set.
    const full = fullControls(p)
    return (
      moved !== undefined &&
      !waitsForHit(p) &&
      moved.size === off.length &&
      off.every(k => values[k] === full[k])
    )
  })
}

// Fisher-Yates. `toSorted(() => rand() - 0.5)` is the idiom this used to use and
// it is not a shuffle: a comparator that ignores its arguments biases toward the
// input order by an amount that depends on the sort implementation, and what is
// being ordered here is which preset family gets to lead the roll. Measured over
// 40000 draws on this engine, against a fair 9.1% each: Tape wear led 18.1% of
// rolls and Phosphor / CRT 5.5%, a 3.3x spread across families, purely from
// where they sit in this file. Somebody rolling and rolling and getting tape
// again was reading the sort comparator, not the presets.
//
// `rand` rather than `Math.random` inside, so a roll drawn from a recorded seed
// draws the same presets again.
function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

// A follower must move controls no other preset in the roll has moved. Sharing
// even one is what puts a roll somewhere no author stood: `blendPresets` sums
// departures, so two presets that both reach for a knob land past whichever of
// them reached furthest.
//
// This was 2 — a couple of shared controls read as two faults meeting. Measured
// over 8000 rolls, that allowance put an overshot control in **24.6%** of them,
// and 21.5 points of the 24.6 were `noiseIre` alone: two presets that each add
// snow sum their snow, and the picture washes out to speckle. Disjoint
// followers cost 0.01 presets and 0.5 controls per roll and take overshoot to
// zero, because a control moved by exactly one preset cannot exceed it.
const MAX_TREAD = 0

// Families the random rolls never draw from. Their presets stay on the chips
// for picking by hand.
export const UNROLLED_GROUPS: ReadonlySet<string> = new Set(['Phosphor / CRT'])

// The share of rolls that lead with a subtle feedback loop, the app's
// strongest results. Drawn family by family, the loops led one roll in
// thirteen.
const LOOP_LEAD_SHARE = 0.4

// A magnet warps the whole picture smoothly, which reads as a computer filter,
// so a roll never brings one. Its presets stay on the chips.
export const bringsMagnet = (p: PresetDef) =>
  (p.mod ?? []).some(slot => slot.target.startsWith('mag')) ||
  Object.keys(p.patch).some(key => key.startsWith('mag'))

const rollable = (sourceBOn: boolean, avoid: string | null) =>
  PRESETS.filter(
    p =>
      p.group !== 'Clean' &&
      !UNROLLED_GROUPS.has(p.group) &&
      p.name !== avoid &&
      !waitsForHit(p) &&
      !bringsMagnet(p) &&
      (sourceBOn || !needsSourceB(p)),
  )

// The family is drawn first and the preset out of it second, because the
// families are very different sizes and a flat draw would mostly land in the
// largest one.
function rollLead(pool: readonly PresetDef[], rand: () => number) {
  const loops = pool.filter(
    p => p.group === 'Feedback loops' && subtleLoop(fullControls(p)),
  )
  const rest = pool.filter(p => p.group !== 'Feedback loops')
  const group = shuffled([...new Set(rest.map(p => p.group))], rand)[0]
  const from =
    loops.length > 0 && rand() < LOOP_LEAD_SHARE
      ? loops
      : rest.filter(p => p.group === group)
  return from[randomIndex(from.length, rand)]!
}

// A fresh recipe: one full preset plus one or two partial ones from other
// groups, so a roll crosses families instead of deepening one. Shared by the
// "random look" button and by `?surprise` on a link, which is how the docs
// harness fills a gallery without clicking anything.
//
// Followers are chosen against what is already claimed rather than at random
// within their group, because `blendPresets` *sums* departures from stock: when
// two presets both move a control, the roll lands somewhere neither author put
// it. Over 4000 simulated rolls that was 1.6 controls fought over and 1.0
// pushed past every contributing preset, per roll — the arithmetic, not a look
// anybody designed, and the readiest explanation for a roll coming out mush.
// Picking the least-treading candidate in each group takes that to 0.4 fought
// over, and requiring the winner to tread on nothing at all (MAX_TREAD, below)
// takes the overshoot to zero.
//
// Summing stays as it is. It is what dragging two chips by hand means, and the
// roll has no business redefining that for the mixer — this fixes the roll by
// not handing the blender an argument in the first place.
export function randomPresetMix(
  sourceBOn: boolean,
  rand: () => number = Math.random,
): PresetWeights {
  const pool = rollable(sourceBOn, null)
  const first = rollLead(pool, rand)
  const groups = shuffled(
    [...new Set(pool.map(p => p.group))].filter(g => g !== first.group),
    rand,
  )
  // Two most of the time. Three whole authored looks at once — which is what a
  // 50/50 split was rolling — is a lot of picture to ask one frame to hold, and
  // the third is the one most likely to be the fault that tipped it over.
  const wanted = rand() < 0.3 ? 3 : 2
  const weights = new Map<string, number>([[first.name, 1]])
  const claimed = new Set(PRESET_KEYS.get(first.name))
  for (const g of groups) {
    if (weights.size >= wanted) break
    // 'Full board' presets are complete looks in themselves — as a lead that is
    // the point of them, on top of one it is a second whole board.
    //
    // 'Feedback loops' are held back for a different reason: a loop is a gain
    // and the limiter that bounds it, and a follower's weight scales the pair
    // together. The round-trip gain stays above unity while the knee, the iris
    // and the black clamp that were holding it come down with the weight, so
    // the loop grows every pass and the picture walls out to a flat white field
    // over the frames a feedback look needs to develop. Measured over 8000
    // rolls, 18.8% engaged a loop above unity; on 24 rolls against a clip that
    // showed up as 3 of 24 blown out, and none once loops arrive as leads only.
    // A lead comes in at weight 1 with its limiter intact, which is the look
    // somebody tuned.
    const opts = pool.filter(
      p =>
        p.group === g &&
        p.group !== 'Full board' &&
        p.group !== 'Feedback loops',
    )
    if (opts.length === 0) continue
    const best = opts
      .map(p => ({
        p,
        tread: [...(PRESET_KEYS.get(p.name) ?? [])].filter(k => claimed.has(k))
          .length,
      }))
      .toSorted((a, b) => a.tread - b.tread)[0]!
    if (best.tread > MAX_TREAD) continue
    // Lower than the 0.3-0.8 this used to roll. A follower at 0.8 is not a
    // seasoning on the lead, it is a second look at nearly full strength, and
    // two of those over a lead is where "fun but not the best settings" came
    // from. Still enough to read: these are departures from stock, so a quarter
    // of a fault is a quarter of something that was designed to be visible.
    weights.set(best.p.name, 0.25 + rand() * 0.25)
    for (const k of PRESET_KEYS.get(best.p.name) ?? []) claimed.add(k)
  }
  return weights
}

// One authored look, whole and undiluted — the roll that stacks nothing.
//
// `randomPresetMix` answers "something I have not seen", and pays for it by
// putting a look together that nobody designed. This answers the other half of
// what a random button is for: show me one of the things somebody sat down and
// tuned, and let me see it at the strength it was tuned at. It is the chip
// nobody scrolls to — seventy of them behind a fold, and a session reaches for
// the same six.
//
// `avoid` is the preset already on the board, dropped from the draw: a repeat
// reads as the button not having fired, because the chip that lights up is the
// one that was lit. Dropped before the family is picked, so a family of one
// that is the excluded preset takes itself out of the draw.
export function randomSinglePreset(
  sourceBOn: boolean,
  rand: () => number = Math.random,
  avoid: string | null = null,
): PresetWeights {
  return new Map([[rollLead(rollable(sourceBOn, avoid), rand).name, 1]])
}

// Controls holding a mode rather than a quantity: halfway between phosphor 0
// and 3 is not phosphor 1.5, it is a tube nobody asked for. The heaviest
// preset that moves one of these off its default picks the mode outright.
// Derived from which controls declare `choices`, so the blender and the panel's
// toggle groups can't drift from one hand-kept list.
// Exported for the morph, which needs the same list for the same reason and
// must not keep a second one: a mode cannot be halfway between two values
// whether you get there by mixing or by travelling.
export const ENUM_KEYS: ReadonlySet<ControlKey> = new Set<ControlKey>(
  [...SLIDER_BY_KEY.values()].filter(s => s.choices).map(s => s.key),
)

// Controls that hold rather than add. Retention is a rate, not an amount: put
// two phosphors together and the light stays as long as the slower one, it does
// not stay longer than either. Summing them says otherwise, and the value is
// geometric in what you see — 0.9 is a tenth of a second, 0.99 a second and a
// half, 0.9995 half a minute — so a lead at 0.9 with a quarter of a follower on
// top lands off the end of the dial on a smear that never clears. That was the
// roll covering its own work: over 4000 rolls, 2.9% came out past *every* preset
// that contributed and 2.9% pinned to the top of the track.
//
// So the longest hold wins and the rest abstain, as they do for a mode. A
// follower is still heard — at a quarter weight it is a quarter of a hold, which
// only wins if the lead brought none — and a tube coated for seconds of
// afterglow stays something you pick rather than something a roll stumbles into.
// Derived from the curve rather than named, because the curve is the same
// statement: this value is not linear in what it does.
const HOLD_KEYS: ReadonlySet<ControlKey> = new Set<ControlKey>(
  [...SLIDER_BY_KEY.values()]
    .filter(s => s.curve === 'persistence')
    .map(s => s.key),
)

// Snap a summed value back onto its slider's range and finest grid, so a mix
// lands on values the UI can actually show and `matchPreset` can compare
// exactly. A control with a vernier card shows the card's grid, so a preset
// can sit between the row's notches, as `torn circle`'s sub-hertz ramp does.
function quantize(key: ControlKey, v: number): number {
  const s = SLIDER_BY_KEY.get(key)
  return s === undefined ? v : snapToStep({ ...s, step: finestStep(s) }, v)
}

const finestStep = (s: SliderDef) =>
  s.vernier === undefined
    ? s.step
    : s.vernier === true
      ? s.step / CENTS_PER_STEP
      : (s.vernier.step ?? s.step)

// What a recipe says about motion: the heaviest preset that carries routings
// wins outright, its depths scaled by how much of it is in.
//
// Routings do not sum the way control departures do — they are patch cables,
// and half of one cable plus half of another is not a quieter version of both,
// it is a different bay. So this follows the ENUM_KEYS rule instead: the
// heaviest mover picks, everyone else abstains. `null` is "the recipe has no
// opinion", which the caller reads as leave the bay alone.
export function blendMod(weights: PresetWeights): ModRouting[] | null {
  const winner = [...weights]
    .filter(([, w]) => w > 0)
    .toSorted(([, a], [, b]) => b - a)
    .flatMap(([name, w]) => {
      const def = PRESET_BY_NAME.get(name)
      return def?.mod === undefined ? [] : [{ w, mod: def.mod }]
    })
    .at(0)
  return winner === undefined
    ? null
    : winner.mod.map(m => ({ ...m, depth: m.depth * winner.w }))
}

// Presets mix by summing their departures from default onto `baseline`, so
// dialing in two faults accumulates both instead of the later one winning.
// ENUM_KEYS and HOLD_KEYS are the two exceptions, each for its own reason.
// Weight 1 on a single preset over the default baseline reproduces
// `presetControls(patch)` exactly, which is what keeps `matchPreset` honest.
export function blendPresets(
  baseline: Controls,
  weights: PresetWeights,
): Controls {
  const active = [...weights]
    .filter(([, w]) => w > 0)
    .toSorted(([, a], [, b]) => b - a)
    .flatMap(([name, w]) => {
      const def = PRESET_BY_NAME.get(name)
      return def === undefined ? [] : [{ w, full: fullControls(def) }]
    })
  const out = { ...baseline }
  for (const k of CONTROL_KEYS) {
    const moved = active.filter(a => a.full[k] !== DEFAULT_CONTROLS[k])
    if (moved.length > 0) {
      // `active` is heaviest-first, so the leading mover wins the enum keys.
      // A hold key takes whichever mover reaches furthest instead, starting
      // from what the board already holds.
      const from = DEFAULT_CONTROLS[k]
      out[k] = ENUM_KEYS.has(k)
        ? moved[0]!.full[k]
        : quantize(
            k,
            HOLD_KEYS.has(k)
              ? moved
                  .map(a => from + a.w * (a.full[k] - from))
                  .reduce(
                    (acc, v) =>
                      Math.abs(v - from) > Math.abs(acc - from) ? v : acc,
                    baseline[k],
                  )
              : moved.reduce(
                  (acc, a) => acc + a.w * (a.full[k] - from),
                  baseline[k],
                ),
          )
    }
  }
  return out
}

// The board a roll means: the recipe over stock, with the view controls — and a
// strobe the board was not already running — taken back from `view` instead of
// from the recipe.
//
// One function because there are two roll paths — the button in `useMix` and
// `?surprise` on boot in `useEngine` — and they are one verb that has to reach
// one place. Each used to carry its own copy of this rule and one of them was
// missing it, which is not a thing anybody notices by reading: it shows up as
// a link occasionally opening the app on a picture the size of a stamp, weeks
// later, with nothing to connect it to.
//
// What `view` should be differs, and that is the argument rather than a second
// branch in here. The button keeps where the magnifier already is, because a
// roll has no business moving your eye mid-session; the boot path has no
// "already" to keep and passes stock.
export function rollControls(weights: PresetWeights, view: Controls): Controls {
  const out = blendPresets(DEFAULT_CONTROLS, weights)
  for (const key of VIEW_KEYS) out[key] = view[key]
  // The same rule the jitter follows, and for the reason spelled out where the
  // set is defined: a roll never *starts* a strobe. It was only half a rule —
  // random nudge would not begin one, but random look picked the strobed tube
  // as a lead or a follower on 3% of presses, one in thirty-three, and handed
  // back a full-field flash at 0.9 to 3.5 Hz over whatever else it had rolled.
  // The chip is still there to click, which is a choice somebody made.
  for (const key of ROLL_NEVER_STARTS) if (view[key] === 0) out[key] = 0
  // And the two rules about where a control lands rather than about zero: no
  // barred shape and no ringing supply the board was not already holding.
  // Through `rollLanding` so the three rolls cannot disagree — the jitter and
  // the throw read the same function.
  //
  // A roll is where these bite hardest. `bendShape` is an enum key, so a
  // follower at weight 0.25 hands its shape over whole while the amplitude
  // around it scales down, and the HV tank arrives stacked under whatever else
  // the roll drew rather than as the look somebody tuned it inside. Both chips
  // still click through at full strength, which is a choice somebody made.
  for (const key of [...ROLL_NEVER_LANDS.keys(), ...ROLL_STAYS_UNDER.keys()]) {
    out[key] = rollLanding(key, out[key], view[key])
  }
  return out
}
