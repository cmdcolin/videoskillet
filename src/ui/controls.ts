import { insetShown } from '../core/controls'
import { keyFillOf } from '../core/gpu/framestore'
import { clamp } from '../core/math'
import { heard, trips } from '../core/signal/loosetape'

import type { Controls, ControlKey } from '../core/controls'
import type { SourceBMode, SourceMode } from '../sources/modes'
import type { CurveName } from './travel'

export interface SliderDef {
  key: ControlKey
  // This control's number on the wire (ui/packed.ts). Assigned once, at birth,
  // and never changed or reused: a packed link says "control 84", so a control
  // that renumbers turns every link and every saved look carrying it into a
  // different look. A new control takes one past the highest here; a deleted
  // one leaves its number behind unspoken, which is all a hole needs to be.
  //
  // It lives on the control rather than in a list beside the table because the
  // list version was an invariant somebody had to remember — never insert,
  // never reorder — and this one cannot be got wrong by moving a slider into
  // the group it belongs in.
  id: number
  label: string
  min: number
  max: number
  step: number
  unit: string
  // Plain-language mechanism behind the control, shown by the slider's ? icon.
  // Say what breaks in the hardware, not what the picture looks like — the look
  // is emergent, and knowing the cause is what makes the knobs combine.
  help: string
  // A discrete mode rather than a quantity: one label per integer value, index
  // == value. Presence renders a toggle-button group instead of a slider and is
  // the single source of truth for which controls blend by mode (ENUM_KEYS in
  // presets), so min/max/step still bound the same integer for MIDI and mod.
  choices?: string[]
  // How the travel maps onto the value; omitted is linear. The curves live in
  // travel.ts. 'magnifier' is the view-fraction scale in lens.ts, which puts
  // the fine control where the useful magnifications are and keeps a detent at
  // 1x; 'persistence' is logarithmic in what the phosphor keeps back, because
  // trail length is geometric in it and a linear track spends its whole lower
  // half on holds too short to see.
  //
  // 'zero' and 'unity' are the general ones, and most of a control's tuning is
  // deciding whether it wants one: they expand the travel around the stock
  // setting (0, or ×1) and coarsen away from it, so a pixel near stock is worth
  // one `step` and the far end of the span is still reachable. Take one on any
  // control where the whole mechanism lives in the first percent — a detune, a
  // loop's geometry, a bend — and leave it off where the span reads evenly (a
  // gain, a hue, a key level): the curve is not a general improvement, it is
  // travel taken from one end and given to the other. `step` is the fine end's
  // resolution once curved, so it is worth lowering at the same time.
  //
  // 'shuttle' is the one that expands around a fixed point the control does not
  // rest at: a tape speed is geometric out of *pause* in both directions, and
  // play — where the row does rest — sits a fifth of the way along that.
  curve?: CurveName
  // Present on a control whose travel now runs past the range it was tuned to:
  // the old [min, max], drawn as a notch on the track at whichever end grew.
  //
  // Past a notch the mechanism is still the modelled one and still numerically
  // safe — every extended path is railed, clamped, or normalized downstream, and
  // the ones that were not (the decode tile halo on chromaCoarse, the
  // dub-generation buffers) were left where they are — but
  // the value is beyond anything the hardware would have done. That is the
  // point; it is also worth being able to see, since `min`/`max` are the span
  // mutate jitters by and mod depth is a fraction of, so a widened control makes
  // both proportionally wilder.
  redline?: readonly [number, number]
  // Offer the minor-adjustment card: a second track the row's `minor` button
  // opens under it (vernier.ts). Nothing about the row changes: the step, the
  // curve and the shared readout column are all as they were.
  //
  // `true` moves the value in hundredths of `step`, for a control whose step is
  // a floor the mechanism can see past — the loop's geometry, where a notch of
  // track near stock is one step and the offsets worth hunting are smaller.
  //
  // `{ span }` spreads that much of the control across the card at its own
  // step, for a control whose step is fine enough and whose track is not — loop
  // delay, where a pixel of track is hundreds of steps. Pick the span off the
  // mechanism: a turn or two of hue, a roll slow enough to follow. `step` walks
  // the card finer than the row, down to a hundredth of the row's step, which is
  // what the wire carries (packed.ts); changing the row's own step would
  // redecode every link that carries the control.
  vernier?: true | { span: number; step?: number }
}

// The signal-path stages, in the order the panel's spine is browsed. A group
// placed on one of these renders in that stage.
//
// The head of the chain is an input, not a process: A and B are the same kind
// of thing — a source, its deck, its cable — and naming only one of them left
// the panel filing A's feed pair on a trunk stage called 'Source' and B's on a
// branch called 'Mix'. Two identical group pairs at two unrelated addresses,
// and the one box named after an input was named after what happens to *both*.
// So the trunk's head is 'Source A', its mirror hangs below it (SOURCE_B_STAGE,
// which is not a Phase — B joins the trunk rather than dividing it), and 'Mix'
// is the stage where the two meet and nothing else.
// 'Feedback' was here, between Mix and Tape, and it was not a stage. It was
// three machines filed under one word: a camera looking at the tube, the mixer
// bus patched into itself, and a second deck threaded with a loop of tape. They
// did not even re-enter at the same place — `compose` for the camera, ahead of
// the encoder, and `fbComposite` for the mixer bus, straight after the A/B sum
// (gpu/pipeline.ts) — so the box was standing on the wire between two different
// re-entry points and claiming to be both. The two that are left are each a
// stage of their own, hung off the trunk on the loop band, and each is reached
// by pressing its own return; the tape deck went with the loop it was. See
// LOOP_STAGES.
export const PHASE_ORDER = [
  'Source A',
  'Mix',
  'Channel',
  'Receiver',
  'Screen',
] as const
export type Phase = (typeof PHASE_ORDER)[number]

// The loops, as placements. A loop is not a division of the trunk — it is
// a machine patched across it — so it is off the spine for the same reason the
// two branches are, and its groups say which loop rather than which stage.
const LOOP_PLACES = ['camera', 'mixer'] as const
export type LoopPlace = (typeof LOOP_PLACES)[number]

// Where a group lives in the panel — its single source of placement truth, so
// nothing can silently fail to render:
//   a Phase — in that stage of the browsable signal-path spine;
//   'b'     — on the map's B branch (the Source B stage), openable only when
//             source B is on;
//   'audio' — on the map's Audio branch (SOUND_STAGE);
//   'view'  — on the map's View box (VIEW_STAGE), which is not in the signal
//             path at all: it is where the picture is watched from;
//   a LoopPlace — on one of the three returns drawn over the trunk, openable
//             by pressing that return. Always openable: unlike a branch there
//             is nothing to patch into a loop, the loop *is* the patch.
//
// 'b' is the one placement that can take a control off screen entirely, so it
// is only for controls that genuinely have nothing to do without a second
// source. A control that still bites with B switched off — anything on input
// A's own feed, say — belongs on the spine, or a preset or a randomize can set
// it with no row anywhere to put it back. The Mix stage answers to the same
// rule from the other side: it is a Phase, so it is always drawn, and with
// nothing patched into B it lists only its `withoutB` groups. With none of
// those to show it opens onto nothing — see PathNode.off.
type Placement = Phase | 'b' | 'audio' | 'view' | LoopPlace

export interface Group {
  name: string
  place: Placement
  sliders: SliderDef[]
  // A group that describes a generator rather than the stage it is filed under.
  // Listed only while something is actually running that generator — see
  // `generatorsLive` below and the gate in panelChain.ts.
  generator?: GeneratorKind
  // A Mix group that acts on program A alone, so it is listed while nothing is
  // patched into B.
  withoutB?: true
}

// The two generators either slot can be showing. They are not sources in the
// picker's sense: one pair of oscillators and one noise generator on the bench,
// patched into whichever slot is calling for them.
export type GeneratorKind = 'noise' | 'synth'
export type GeneratorsLive = Record<GeneratorKind, boolean>

// The two per-source feeds, named here because the full diagram draws each as a
// box of its own and opens the panel at it. One mechanism (the feed shaders bound to
// two uniform blocks) that the panel files in two places — A's on the Source
// stage, B's on the branch — so the names have to be reachable from outside the
// group list rather than retyped at the one place that addresses them.
// Each feed is two physical things in series — the machine and the wire out of
// it — and they are two different diagnoses: "this deck is broken" reaches for
// pause, dropouts and the head-end, "this cable is broken" for the plug, the
// ground and the terminator. Splitting them is what keeps either half scannable
// now that the connector and the ground loop are per input, and it is why the
// two inputs read as a pair: the same two groups, in the same order, per
// channel — A's on the Source A stage and B's on the Source B branch, which is
// the same pair of stages drawn one above the other on the map.
export const FEED_A_GROUP = 'Feed A · deck'
export const FEED_A_CABLE_GROUP = 'Feed A · cable'
export const FEED_B_GROUP = 'Feed B · deck'
export const FEED_B_CABLE_GROUP = 'Feed B · cable'

// The video synth's group, named for the same reason the feeds are: it is one
// of the two generator groups that describe whichever slot is showing them
// rather than belonging to input A, so the test that holds A and B to the same
// three groups has to be able to say so by name instead of guessing at a prefix.
export const SYNTH_GROUP = 'Video synth (source)'

// Which generators are running, which is what decides whether their groups are
// listed at all. Either slot can be the one showing one, so both modes are read.
//
// The synth has a third way of being live and it is the one worth having this
// function for: `synthOver` patches it *over* slot A's picture rather than
// instead of it (compose.wgsl), so with a video in A and that control up the
// synth is a module in the chain while no picker anywhere says 'synth'. Gating
// on the two modes alone would take the group off screen while it was drawing
// half the picture.
const runsNoise = (m: SourceMode | SourceBMode) =>
  m === 'tv static' || m === 'vhs static'

export const generatorsLive = (
  a: SourceMode,
  b: SourceBMode,
  controls: Controls,
): GeneratorsLive => ({
  noise: runsNoise(a) || runsNoise(b),
  synth:
    a === 'synth' ||
    b === 'synth' ||
    controls.synthOver > 0 ||
    controls.synthDelayUs > 0 ||
    controls.synthVca > 0 ||
    controls.synthSyncIre > 0,
})

// Each carries its stage's name plus the physics that closes it, which is the
// one thing that tells the three apart once more than one is running.
export const CAMERA_LOOP_GROUP = 'Camera feedback (optical)'
export const MIXER_LOOP_GROUP = 'Mixer feedback (electrical)'
export const TUBE_FACE_GROUP = 'Tube face (what the camera shoots)'

// Which of the three are actually carrying signal, so a drawing can show a
// running loop rather than only the three that exist in principle. One shape
// for both drawings and for the panel, and this is what stops them disagreeing
// about the names.
export type LoopsLive = Record<LoopPlace, boolean>

// The three loops as stages of the panel — one table, because five surfaces ask
// about them and every one of them used to answer for itself: the miniature
// drew and named the runs, the full diagram drew and named them again with a
// second set of sentences, the legend under it had a third, the panel filed all
// five of their groups under one 'Feedback' header, and the test that holds a
// lit run to a dispatched pass named the three mixes a fourth time.
//
// They are two because two passes close two different paths (see
// gpu/pipeline.ts), and the paths are what the names are for — the physics that
// closes a loop is the only thing that tells one from another once more than
// one is running. The camera loop is optical: it points at the tube's face, so
// it can only do what a lens can. The mixer loop is electrical: it carries the
// subcarrier round with it, so it does things optics cannot.
interface LoopStage {
  loop: LoopPlace
  // What the panel calls the stage, what the map opens by name, and what the
  // full diagram writes on the run — which has the width for the whole of it,
  // and a legend under it explaining what the loop does.
  name: string
  // What the miniature writes on the run instead, in lowercase — which is a CSS
  // rule there (ChainMap.module.css) rather than a second spelling here.
  //
  // The full name is right on the card and wordy on a 304-unit strip, where the
  // run is one of two stacked over the chain and the band it rides has
  // already said 'loop' by being the loop band. The word that is left is the
  // machine, which is the thing being pointed at. A hover carries the whole
  // name, and so does the heading you land on.
  short: string
  // The one-liner the run's hover and the stage's heading carry.
  blurb: string
  // The whole sentence, for the full diagram's legend — the one place with room.
  what: string
  // The mix that decides whether this loop is running. The pass closing the
  // loop is gated on the same control, so a lit run and a dispatched pass mean
  // the same thing (controls.test.ts holds both to real controls).
  mix: ControlKey
}

// Both by name, for the surfaces that address one of them by identity —
// written above the table and read out of it, so a rename lands in one place.
//
// Each says 'feedback' rather than 'loop', because 'loop' is the half of the
// name the band they ride already says and 'feedback' is the thing a first
// visit is looking for. Nobody arrives wondering where the loops are; they
// arrive wanting the camera pointed at the screen.
export const CAMERA_LOOP_STAGE = 'Camera feedback'
export const MIXER_LOOP_STAGE = 'Mixer feedback'

export const LOOP_STAGES: readonly LoopStage[] = [
  {
    loop: 'camera',
    name: CAMERA_LOOP_STAGE,
    // The machine. Each of the three is named for a different piece of gear,
    // so the first word is the one that carries the difference and the rest of
    // the name is what the loop band already says.
    short: 'Camera',
    blurb:
      'optical: a camera pointed at the tube, its picture mixed into source A ahead of the encoder, plus the gun and glass it is looking at',
    what: 'an optical loop. A camera points at the tube and its picture is mixed into source A once the source is picked, ahead of the encoder. The camera return reaches the A/B mixer as part of source A, so the mixer level for A scales every lap: a dissolve toward B weakens the loop and removes it with B at full level, and wherever a wipe or key puts B, B covers the camera too. The camera itself can only do what a lens does — zoom, shift, defocus, black level — but the return re-enters ahead of the encoder, so a lap is a whole encode/decode generation and every fault between there and the glass is inside it, applied once per generation. Above unity gain the loop builds structure from its own output',
    mix: 'fbMix',
  },
  {
    loop: 'mixer',
    name: MIXER_LOOP_STAGE,
    short: 'Mixer',
    blurb:
      'electrical: the composite taken off the bus and crossfaded back against the live signal, subcarrier included',
    what: 'an electrical loop. The mixer takes the composite signal off the bus into an input and crossfades it against the live signal. The subcarrier travels round with it, so each sample of cable delay rotates fed-back hue by 90° per generation',
    mix: 'cfbMix',
  },
]

export const LOOP_STAGE_NAMES: readonly string[] = LOOP_STAGES.map(l => l.name)

export const GROUPS: Group[] = [
  {
    name: 'Signal (source A)',
    place: 'Source A',
    sliders: [
      {
        key: 'invert',
        id: 20,
        label: 'invert (polarity swap)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The video pair wired backwards, negating the whole composite waveform. Hue inverts too: the subcarrier is on the same wire.',
      },
      {
        key: 'deint',
        id: 0,
        label: 'deinterlace',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: 'Rebuilds each frame from a single field, like a bob deinterlacer: fixes comb teeth at half the vertical detail.',
      },
      {
        key: 'capLumaMHz',
        id: 1,
        label: 'capture luma band (0 off)',
        min: 0,
        max: 4.2,
        step: 0.1,
        unit: 'MHz',
        help: 'Luma bandwidth the deck passed to the capture card, so the file arrives already soft. VHS manages about 3 MHz at SP.',
      },
      {
        key: 'capChromaMHz',
        id: 2,
        label: 'capture chroma band (0 off)',
        min: 0,
        max: 1.5,
        step: 0.05,
        unit: 'MHz',
        help: "Chroma bandwidth from the same deck. Colour-under carries about 0.5 MHz against luma's 3, so colour smears sideways under sharp edges.",
      },
      {
        key: 'capNoiseIre',
        id: 4,
        label: 'capture grain',
        min: 0,
        max: 30,
        step: 0.5,
        unit: 'IRE',
        help: "The deck's luma FM noise floor, as fine grain in every frame of the file. It holds still when the deck pauses.",
      },
      {
        key: 'capChromaNoiseIre',
        id: 5,
        label: 'capture chroma noise',
        min: 0,
        max: 60,
        step: 1,
        unit: 'IRE',
        help: "Noise on the deck's colour-under carrier, which had far less headroom than luma, smeared by the narrow chroma band into blotches of wrong hue.",
      },
      {
        key: 'capYcDelayNs',
        id: 3,
        label: 'capture y/c delay',
        min: -500,
        max: 500,
        step: 10,
        unit: 'ns',
        help: "The deck's chroma arriving late (+) or early (-) against its luma, displacing colour off its edges by a few hundred nanoseconds on a home deck.",
      },
      {
        key: 'vbi',
        id: 69,
        label: 'vbi test signals',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: `Vertical blanking interval

          - **lines 17-18**: VITS multiburst and staircase.
          - **line 19**: a VIR reference.
          - **line 21**: caption data.

          Roll the picture or shrink v size to see it in the black bar.`,
      },
    ],
  },
  // The two generated no-signal sources are one generator with its statistics
  // exposed, rather than two fixed looks: what separates an untuned tuner from
  // blank tape is where the noise is detected (which decides its distribution,
  // and is the source picker's job) and the bandwidth of the path it arrived
  // through — which is this group. Only bites while a slot is showing TV or VHS
  // static, the same way deinterlace only bites on an interlaced source.
  {
    name: 'Noise source (static)',
    place: 'Source A',
    generator: 'noise',
    sliders: [
      {
        key: 'srcNoiseBwMHz',
        id: 6,
        label: 'noise bandwidth',
        min: 0.2,
        max: 7,
        step: 0.05,
        unit: 'MHz',
        help: "The bandwidth of the path the noise came through, which sets its grain. A tuner's IF stops at 4.2 MHz; a playback head's aperture is tighter.",
      },
      {
        key: 'srcNoiseLevel',
        id: 8,
        label: 'noise power',
        min: 0,
        max: 2,
        step: 0.01,
        unit: '',
        help: 'How much noise the detector receives: snow against a black floor on an untuned channel, a swing around mid grey on blank tape.',
      },
      {
        key: 'srcNoiseLine',
        id: 7,
        label: 'per-sweep level error',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'A gain error lasting one scan line: the AGC hunting, or head contact varying sweep to sweep. It multiplies, so whole lines flicker.',
      },
      {
        key: 'srcNoiseHz',
        id: 9,
        label: 'field refresh',
        min: 1,
        max: 60,
        step: 0.5,
        unit: 'Hz',
        help: 'How often the noise field changes. Below 60 the set draws each field several times and the boil goes chunky.',
      },
    ],
  },
  // The other generated source, and the only one in the app that makes a
  // picture rather than a failure to have one. Like the noise group it bites
  // only while a slot is showing it, and it describes whichever slot is —
  // the generator is one bench oscillator pair, patched wherever it is patched.
  {
    name: SYNTH_GROUP,
    place: 'Source A',
    generator: 'synth',
    sliders: [
      {
        key: 'synthAHz',
        id: 10,
        label: 'osc A',
        min: 0,
        max: 8000000,
        step: 1,
        curve: 'synth',
        unit: 'Hz',
        vernier: { span: 200, step: 0.2 },
        help: "The first oscillator's frequency, read against the raster: one cycle per frame at 60 Hz is a vertical gradient, the 15734 Hz line rate turns it sideways, and a multiple paints standing bars. At 3579545 Hz it lands on the subcarrier and the encoder returns flat colour.",
      },
      {
        key: 'synthBHz',
        id: 11,
        label: 'osc B',
        min: 0,
        max: 8000000,
        step: 1,
        curve: 'synth',
        unit: 'Hz',
        vernier: { span: 200 },
        help: 'The second oscillator, live once the combiner is off "osc A alone". It beats against the first, so a pair a few hertz apart draws a drifting moire.',
      },
      {
        key: 'synthDriftPct',
        id: 342,
        label: 'osc drift',
        min: 0,
        max: 10,
        step: 0.01,
        redline: [0, 2],
        unit: '%',
        help: "How far each oscillator's frequency wanders with temperature, as a share of its setting. The two wander independently, so leaning bars stall, lurch and reverse, and a pair set in step slides in and out of it.",
      },
      {
        key: 'synthJitterUs',
        id: 343,
        label: 'osc jitter',
        min: 0,
        max: 40,
        step: 0.01,
        redline: [0, 8],
        unit: 'µs',
        help: "Timing noise in the oscillators. It accumulates from line to line, so a bar's edge wanders down the screen and the whole pattern shimmies. It is a time error, so it scrambles fine bars long before it moves a slow ramp.",
      },
      {
        key: 'synthDirt',
        id: 353,
        label: 'circuit dirt',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How far the synth's circuits are from ideal. Ramps charge along a curve and take time to reset, square edges slew and ring, flat tops droop, and the supply's 120 Hz ripple wobbles every oscillator's frequency and level. Noise on the comparator's inputs makes its edges chatter, the shape generator's ramps bow so its shapes come out lopsided, and the wavefolder's folds round off.",
      },
      {
        key: 'synthBSrc',
        id: 344,
        label: "combiner's second input",
        min: 0,
        max: 3,
        step: 1,
        unit: '',
        choices: ['osc B', 'diamond', 'circle', 'rectangle'],
        help: 'What the combiner takes in place of oscillator B. The shapes come from a ramp generator reset by H and V drive, so they hold still on the raster: the two ramps rectified and added make a diamond, squared and added a circle, and passed through a non-additive mixer a rectangle.',
      },
      {
        key: 'synthShapeX',
        id: 345,
        label: 'shape position H',
        min: -1,
        max: 1,
        step: 0.001,
        unit: '',
        help: "Offsets the horizontal ramp, which slides the shape's centre across the picture.",
      },
      {
        key: 'synthShapeY',
        id: 346,
        label: 'shape position V',
        min: -1,
        max: 1,
        step: 0.001,
        unit: '',
        help: "Offsets the vertical ramp, which slides the shape's centre up and down the picture.",
      },
      {
        key: 'synthShapeSize',
        id: 347,
        label: 'shape gain',
        min: 0.1,
        max: 8,
        step: 0.01,
        redline: [0.1, 4],
        unit: 'x',
        help: "The ramps' gain. Higher gain reaches the rails closer to the centre, so the shape shrinks, and a comparator against it draws a smaller outline.",
      },
      {
        key: 'synthShapeFold',
        id: 351,
        label: 'shape folds',
        min: 1,
        max: 16,
        step: 0.01,
        unit: 'x',
        help: "A wavefolder after the shape generator. Each time the shape's level reaches a rail it turns back, so a circle folded four times becomes four concentric rings, and anything the synth drives sees a ripple.",
      },
      {
        key: 'synthShape',
        id: 12,
        label: 'waveform',
        min: 0,
        max: 3,
        step: 1,
        unit: '',
        choices: ['ramp', 'triangle', 'sine', 'pulse'],
        help: 'The waveform for both oscillators. Ramp is a sawtooth, triangle folds it symmetric, sine passes the encoder without ringing, pulse is a comparator output with the most bandwidth to distort.',
      },
      {
        key: 'synthMix',
        id: 13,
        label: 'combiner',
        min: 0,
        max: 3,
        step: 1,
        unit: '',
        choices: ['osc A', 'sum', 'ring mod', 'comparator'],
        help: "How the two oscillators combine: sum is a mixing amplifier driven into its rails, ring mod a balanced multiply leaving only sum and difference, comparator puts B on a slicer's reference.",
      },
      {
        key: 'synthLevel',
        id: 14,
        label: 'level',
        min: 0,
        max: 4,
        step: 0.01,
        redline: [0, 2],
        unit: 'x',
        help: 'Output contrast around mid-video, ahead of the colorizer. Past 1 the waveform runs into its rails and squares off.',
      },
      {
        key: 'synthColor',
        id: 15,
        label: 'colorizer',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'One signal drives the three guns through three phase shifts 120 degrees apart.',
      },
      {
        key: 'synthHueDeg',
        id: 16,
        label: 'colorizer phase',
        min: 0,
        max: 360,
        step: 1,
        unit: 'deg',
        help: 'Rotates all three phase shifts together, sliding the palette around the wheel while the geometry holds still.',
      },
      {
        key: 'synthColorSoftPx',
        id: 278,
        label: 'colorizer input filter',
        min: 0,
        max: 24,
        step: 0.1,
        redline: [0, 12],
        unit: 'px',
        help: "The lowpass ahead of a colorizer's slicers. A sharp input crosses threshold on every detail and posterizes into confetti; a soft one lays down slabs.",
      },
      {
        key: 'synthColorSrc',
        id: 276,
        label: 'colorizer input',
        min: 0,
        max: 1,
        step: 1,
        choices: ['oscillator', 'picture'],
        unit: '',
        help: 'What the colorizer slices: its own oscillator, or the picture. Pointed at the picture it turns brightness into hue, so colour lands in fields of equal tone.',
      },
      {
        key: 'synthColorMode',
        id: 277,
        label: 'colorizer type',
        min: 0,
        max: 1,
        step: 1,
        choices: ['phase shifts', 'comparators'],
        unit: '',
        help: 'How the box turns level into colour. Phase shifts sweeps hue continuously; comparators is the cheap way, three slicers switching each gun fully on or off into the eight corners of the colour cube.',
      },
      {
        key: 'synthOver',
        id: 17,
        label: 'over picture (A)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Lays the synth over slot A's picture instead of replacing it. Source A only.",
      },
      {
        key: 'synthFm',
        id: 18,
        label: 'luma → osc A',
        min: 0,
        max: 200000,
        step: 10,
        redline: [0, 60000],
        unit: 'Hz',
        help: "The picture's brightness into oscillator A's frequency input, so the wave runs faster through bright picture and the image draws itself as contour lines.",
      },
      {
        key: 'synthFmSrc',
        id: 275,
        label: 'that input, patched to',
        min: 0,
        max: 1,
        step: 1,
        choices: ['the deck', 'the loop'],
        unit: '',
        help: "Which picture the frequency input reads. The deck redraws the contours every frame; the loop reads the camera's return, so they trace the last generation's and go round again.",
      },
      {
        key: 'synthAudioFm',
        id: 348,
        label: 'audio → osc A',
        min: 0,
        max: 20000,
        step: 1,
        redline: [0, 3000],
        unit: 'Hz',
        help: "The sound into oscillator A's frequency input. The oscillator integrates it, so each line's pitch error adds to every line below it: a low note bends the bars into a wave that follows the waveform down the field, and a loud passage swings their lean across the screen. Past a few kilohertz the bars shred.",
      },
      {
        key: 'synthDelayUs',
        id: 349,
        label: 'synth → delay line on A',
        min: 0,
        max: 20,
        step: 0.01,
        redline: [0, 6],
        unit: 'µs',
        help: "The synth's output sweeping a delay line in input A's cable, after the combiner, so the comparator, the ring modulator and the shape generator all shape it. The picture comes out late by an amount that follows the synth's level, so it stretches and tears sideways along the oscillator's pattern, and every 0.28 µs of change slides the subcarrier a full turn against the burst, so the hue spins wherever the delay moves. The synth does not have to be on screen for this.",
      },
      {
        key: 'synthVca',
        id: 350,
        label: 'synth → level on A',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The synth's output on a VCA in input A's cable. It turns the whole signal down where the synth is high, sync pulses included, so the picture dims along the synth's pattern. Deep enough, the sync falls short of the set's slicer, the picture tears and rolls, and the set's AGC pumps the level trying to follow.",
      },
      {
        key: 'synthSyncIre',
        id: 352,
        label: 'synth → sync on A',
        min: 0,
        max: 80,
        step: 0.1,
        unit: 'IRE',
        help: "The synth's output subtracted from input A's cable, pulling the signal down past black where the synth is high. Dark picture there drops below the set's slicer and arrives as extra sync, so the false sync follows both the synth and the picture. The line oscillator's flywheel carries each pull down the raster, so the picture bends and hooks in smooth curves, and the hue follows the burst gate.",
      },
      {
        key: 'synthCvSrc',
        id: 358,
        label: 'those boxes, driven by',
        min: 0,
        max: 2,
        step: 1,
        choices: ['the synth', 'picture A', 'picture B'],
        unit: '',
        help: "What drives the delay line, the level control and the sync pull on input A's cable. A picture is read for its brightness through a slow control line, and sync and burst count as black. Picture A is input A's own: bright picture is held back further than dark while the burst stays put, so hue turns a full circle for every 0.28 µs and colour follows the contours of brightness. Picture B is the other input, a frame late, and it can stay faded down: its bright areas pull A sideways and turn A's hue.",
      },
    ],
  },
  // Input A's own deck, cable and head-end, ahead of the mixer. The same faults
  // as the program-bus Cable/Wiring and Scrambling groups further down the
  // chain, but on this one signal — so when B is patched in, the other input,
  // the sync fight and the receiver all react to the difference instead of
  // sharing the damage.
  //
  // On the Source spine rather than in the A/B section, because none of it
  // needs B: this is the cable into input A, and the pass runs whether or not
  // anything is patched into the other input. Filed under 'ab' it vanished the
  // moment source B was switched off, which left a randomize free to park the
  // house deck on pause with no row anywhere to put it back.
  {
    name: FEED_A_GROUP,
    place: 'Source A',
    sliders: [
      {
        key: 'aPause',
        id: 177,
        label: 'A pause (deck held)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The pause button on input A's deck. The drum re-reads one track so the frame holds, but the capstan servo is defeated: lines scatter sideways and a mistrack stripe of snow creeps through.",
      },
      {
        key: 'aHeadClog',
        id: 370,
        label: 'A head clog',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Oxide packed into one of A's two heads, on A's deck alone. Every other field of A's comes back as snow with no sync in it, so with B on the dirty bus the set holds A's timing on one field and B's on the next, and the picture flickers between the two geometries at 30 Hz.",
      },
      {
        key: 'aDropoutRate',
        id: 178,
        label: 'A dropouts',
        min: 0,
        max: 400,
        step: 1,
        redline: [0, 60],
        unit: '/frame',
        help: "Dropout events per frame on input A's tape alone. Shed oxide leaves the head reading nothing, with no compensator to hide the gap.",
      },
      {
        key: 'aDropoutLenUs',
        id: 179,
        label: 'A dropout len',
        min: 1,
        max: 60,
        step: 0.5,
        redline: [1, 25],
        unit: 'µs',
        help: "How long each of A's dropouts lasts, in microseconds of the 63.5 µs line.",
      },
      {
        key: 'aScramble',
        id: 169,
        label: 'A sync suppression',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Head-end scrambling on input A alone: A's sync tips are lifted toward blanking before the mix, so the receiver must choose between A's pulses and B's.",
      },
      {
        key: 'aScrambleMode',
        id: 170,
        label: 'A system',
        min: 0,
        max: 9,
        step: 1,
        unit: '',
        choices: [
          'gated',
          'alternate',
          'ssavi',
          'carrier',
          'tri-mode',
          'sine',
          'keyed ssavi',
          'line delay',
          'oak sigma',
          'videocipher',
        ],
        help: "Which scrambling system A's channel uses. Gated suppresses every line, alternate every other line, and SSAVI also inverts the active video. Carrier attenuates the RF carrier through each line's blanking, and tri-mode steps that between clear, 6 dB and 10 dB. Sine multiplies the carrier by a line-rate sine, and keyed SSAVI switches between its four modes on a random schedule. Line delay is Canal+'s Discret 11: each line's picture is delayed by 0, 902 or 1804 ns, so the set locks and the hue jumps line to line. Oak Sigma and VideoCipher II send data where the sync was.",
      },
    ],
  },
  // The wire out of A's deck and the jack at the far end of it. Everything here
  // happens after the deck, on the output raster — which is what separates it
  // from the group above, where the damage is on the tape and a held deck
  // re-reads it in place.
  {
    name: FEED_A_CABLE_GROUP,
    place: 'Source A',
    sliders: [
      {
        key: 'aConnector',
        id: 175,
        label: 'A loose connector',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How loose the plug in input A's jack is. Bands of lines lose contact, re-rolled every frame.",
      },
      {
        key: 'aConnectorMode',
        id: 176,
        label: 'A bad contact',
        min: 0,
        max: 4,
        step: 1,
        unit: '',
        choices: ['pin', 'shield', 'both', 'luma', 'chroma'],
        help: "Which of A's two contacts is intermittent. The centre pin breaks the signal path, so bad bands collapse to noise and lose A's sync; the shell breaks the ground, so hum lands on them instead. Both is a wiggled plug. The last two are an S-video plug half out of the jack: the luma pin's bad bands keep only A's colour and burst, and the chroma pin's keep only its picture and sync.",
      },
      {
        key: 'aPotOhms',
        id: 334,
        label: 'A dirty pot',
        min: 0,
        max: 3000,
        step: 1,
        unit: 'Ω',
        help: "A dirty 10 kΩ pot clipped in series with input A's cable. Against the 75 Ω source and the 75 Ω terminator it divides sync, burst and picture together, so the receiver loses colour and then lock as it turns up. Its wiper loses contact in bursts while the knob turns. The track stops at 3 kΩ because the rest of a real pot's travel is black.",
      },
      {
        key: 'aPotFiddle',
        id: 335,
        label: 'A hand on pot',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A hand working the pot's knob: quick twists either side of where it is set. The twists move the wiper, and a moving wiper is what makes a dirty track crackle. Near zero ohms a twist can bottom the pot out to full level.",
      },
      {
        key: 'aHumIre',
        id: 174,
        label: 'A ground loop',
        min: -40,
        max: 40,
        step: 0.5,
        redline: [-20, 20],
        unit: 'IRE',
        help: "A ground loop on input A's cable alone, this deck's outlet against the mixer's. It lifts A's sync tips with the picture, so the receiver's hold chases the bar.",
      },
      {
        key: 'aNoiseIre',
        id: 172,
        label: 'A noise',
        min: 0,
        max: 150,
        step: 0.1,
        redline: [0, 40],
        unit: 'IRE',
        help: "Snow on A's feed alone, from a long antenna run or a bad patch cable ahead of the mixer.",
      },
      {
        key: 'aTermination',
        id: 171,
        label: 'A termination (-1 daisy, +1 open)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Termination fault on A's cable alone: negative is double-terminated and arrives dim, positive is unterminated and runs hot and ringing.",
      },
      {
        key: 'aPolarity',
        id: 173,
        label: 'A polarity (flips sync)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A signal/ground swap on A's own connector, negating A's waveform and its sync before the mixer. B is untouched, so the receiver may latch onto B.",
      },
      {
        key: 'aChromaPin',
        id: 354,
        label: 'A S-video pin (-1 luma, +1 chroma)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A's S-video lead in the mixer's composite jack with one pin making poor contact. Above zero the luma pin is the poor one: A arrives as its colour and burst, with its luma and sync scaled down by what contact is left, and the luma's edges leak faintly into the colour. Below zero the chroma pin is the poor one: the colour and burst shrink, the set turns its colour gain up, and at -1 A is black and white. With A at -1 and B at +1 the leads are crossed: A's picture in B's colours.",
      },
      {
        key: 'aSeriesCapMHz',
        id: 356,
        label: 'A series capacitor',
        min: 0,
        max: 3,
        step: 0.01,
        unit: 'MHz',
        help: "A's S-video lead wired as the mirror image of its plug, into an S-video to composite adapter, so A's luma and sync go through the capacitor the adapter keeps for the chroma wire. The capacitor passes what changes faster than its corner: the picture arrives as its edges in relief, the sync as a spike at each end of the pulse, and the colour whole. 3 MHz is the adapter's own 470 pF, whose sync spikes are too shallow to hold the set. Lower corners are larger capacitors. Zero is a wire, and the lowest corner is 0.14 MHz.",
      },
    ],
  },
  {
    name: 'Colour burst',
    place: 'Source A',
    sliders: [
      {
        key: 'burstLoop',
        id: 428,
        label: 'burst',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Opens a camera loop on the picture. While it is open, coloured outlines of the subject leave it one after another, grow past the edges of the screen and break up into grain. Patch a kick to it and every kick throws a burst.',
      },
      {
        key: 'burstReach',
        id: 429,
        label: 'burst reach',
        min: 0,
        max: 8,
        step: 0.1,
        unit: '×',
        help: 'How much larger an outline grows before it goes. A long reach also moves faster.',
      },
      {
        key: 'burstFrames',
        id: 430,
        label: 'burst spacing',
        min: 1,
        max: 6,
        step: 1,
        unit: 'fr',
        help: 'Frames from one outline to the next. At 1 they pack into fine ridges, and higher settings throw a few wide bands.',
      },
      {
        key: 'burstHueHz',
        id: 431,
        label: 'burst colour speed',
        min: 0,
        max: 12,
        step: 0.1,
        unit: 'Hz',
        help: 'How fast the colour of a new outline goes round the wheel. At 0 every outline is the same colour.',
      },
      {
        key: 'burstLifeS',
        id: 432,
        label: 'burst life',
        min: 0.1,
        max: 1,
        step: 0.01,
        unit: 's',
        help: 'How long an outline lasts.',
      },
      {
        key: 'burstTurnDeg',
        id: 433,
        label: 'burst turn',
        min: -90,
        max: 90,
        step: 1,
        unit: '°',
        help: 'Turns the outlines as they grow.',
      },
      {
        key: 'burstKey',
        id: 434,
        label: 'burst key',
        min: -0.3,
        max: 0.3,
        step: 0.01,
        unit: '',
        help: 'The loop picks the subject out by how far it stands from the backdrop at the sides of the picture, and finds the level by itself. Turn this down to take in more of the picture, or up to take in less.',
      },
      {
        key: 'burstGrain',
        id: 435,
        label: 'burst grain',
        min: 0,
        max: 1.5,
        step: 0.01,
        unit: '',
        help: 'Noise on the edge of each outline and in its colour.',
      },
      {
        key: 'burstDetail',
        id: 436,
        label: 'burst detail',
        min: 0,
        max: 6,
        step: 0.1,
        unit: '',
        help: "How strongly the subject's own lines and folds show in its outlines.",
      },
    ],
  },
  // The loops are named for the physics that closes them, because that is the
  // only thing that tells them apart once more than one is running: light
  // around the outside of the set, the composite bus patched back into itself,
  // or a second deck threaded with a loop of tape. The optical one carries a
  // picture that has already been decoded and lit, so it can only do what a
  // lens can; the electrical one carries the subcarrier round with it, so it
  // does things optics cannot; and the mechanical one re-records what it
  // returns, so what circulates ages a generation a lap.
  {
    name: CAMERA_LOOP_GROUP,
    place: 'camera',
    sliders: [
      {
        key: 'fbMix',
        id: 114,
        label: 'mix',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How much of the camera-pointed-at-the-monitor image returns to the input. The fader and the exposure multiply, so raise both until the product passes unity. The camera joins source A, so the A/B mixer level for A multiplies the loop as well.',
      },
      {
        key: 'fbZoom',
        id: 115,
        label: 'zoom',
        min: 0.2,
        max: 4,
        step: 0.001,
        curve: 'unity',
        redline: [0.7, 1.6],
        unit: 'x',
        vernier: true,
        help: 'How much bigger or smaller the camera frames the screen each lap. Above 1 detail flows outward into tunnels, below 1 it collapses inward.',
      },
      {
        key: 'fbRotateDeg',
        id: 116,
        label: 'rotate',
        min: -180,
        max: 180,
        step: 0.01,
        curve: 'zero',
        redline: [-30, 30],
        unit: 'deg',
        vernier: true,
        help: 'Camera tilt on the loop. Each pass rotates again, so structures spiral instead of expanding straight. A hundredth of a degree is visible.',
      },
      {
        key: 'fbMirror',
        id: 460,
        label: 'line sweep',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['forward', 'reversed'],
        help: 'Which way the camera reads each line. Reversed, as a studio camera was switched to shoot into a mirror, every lap comes back the other way round from the one before it, so the picture and its reflection pile up in layers. With the camera turned as well, the layers lean across each other.',
      },
      {
        key: 'fbShiftX',
        id: 117,
        label: 'shift x',
        min: -1,
        max: 1,
        step: 0.001,
        curve: 'zero',
        redline: [-0.3, 0.3],
        unit: '',
        vernier: true,
        help: "Camera aim off-centre horizontally, which moves the loop's fixed point: the tunnel mouth or spiral core.",
      },
      {
        key: 'fbShiftY',
        id: 118,
        label: 'shift y',
        min: -1,
        max: 1,
        step: 0.001,
        curve: 'zero',
        redline: [-0.3, 0.3],
        unit: '',
        vernier: true,
        help: 'Camera aim off-centre vertically.',
      },
      {
        key: 'fbGain',
        id: 119,
        label: 'gain',
        min: 0,
        max: 3,
        step: 0.001,
        curve: 'unity',
        redline: [0.5, 1.5],
        unit: 'x',
        vernier: true,
        help: 'Camera exposure on the loop. Round-trip gain is this times the mix above, so at a mix of 0.6 patterns persist only past 1.67. A collapsing loop holds well above unity; an expanding one goes to white.',
      },
      {
        key: 'fbIris',
        id: 120,
        label: 'auto-iris hunt',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Puts the camera's exposure on an auto-iris servo metering the monitor it feeds. As the loop brightens, the iris closes a beat late, the loop darkens, and the iris reopens. Turned up, the servo never settles.",
      },
      {
        key: 'fbFocus',
        id: 121,
        label: 'defocus',
        min: 0,
        max: 12,
        step: 0.05,
        redline: [0, 3],
        unit: 'px',
        help: 'Lens blur radius on the camera. Smoothing each generation keeps the loop on large structures.',
      },
      {
        key: 'fbVign',
        id: 122,
        label: 'vignette',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Lens falloff toward the corners, so loop gain is high in the middle and feedback dies before the border.',
      },
      {
        key: 'fbBlack',
        id: 123,
        label: 'black cut',
        min: 0,
        max: 0.2,
        step: 0.005,
        unit: '',
        help: "The camera sensor's black level. Anything dimmer reads as pure black, so trails cut off.",
      },
      {
        key: 'fbKnee',
        id: 124,
        label: 'cam s-curve',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Sensor highlight compression. Bright areas roll into a shoulder instead of clipping flat.',
      },
      {
        key: 'fbLag',
        id: 307,
        label: 'tube lag',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.7],
        unit: '',
        help: 'The pickup tube reads its picture by discharging a charged target with an electron beam, and the beam lands fully on a bright element and glances off a dim one. Charge left behind is read out over the next several fields, so dark detail smears behind motion while highlights read clean. The red tube lags most, so what lingers runs orange.',
      },
      {
        key: 'fbComet',
        id: 308,
        label: 'comet tails',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.75],
        unit: '',
        help: "The reading beam carries only so much current per field. A highlight charges the target past that, so it drains over several fields, and a moving light leaves a trail that holds the cap's brightness and then collapses. Low values catch the loop's own hot spots; high values catch the picture's highlights too.",
      },
      {
        key: 'fbHalo',
        id: 378,
        label: 'orthicon halo',
        min: 0,
        max: 4,
        step: 0.01,
        redline: [0, 2.5],
        unit: '',
        help: "The camera's luma tube is an image orthicon. A highlight knocks electrons off its target, and they rain back round the highlight and cancel the charge there, so a bright spot wears a dark ring. In the loop each lap's rings draw rings of their own, and past about 1 the picture grows into zebra stripes that follow its outlines.",
      },
      {
        key: 'fbHaloPx',
        id: 379,
        label: 'halo radius',
        min: 4,
        max: 48,
        step: 0.5,
        redline: [8, 30],
        unit: 'px',
        help: 'How far from the highlight the dark ring sits. It sets the width of the stripes the loop grows.',
      },
      {
        key: 'fbPullPx',
        id: 389,
        label: 'beam pull',
        min: 0,
        max: 20,
        step: 0.1,
        redline: [0, 10],
        unit: 'px',
        help: "Light leaves positive charge on a camera tube's target, and that charge pulls the slow beam that reads it. A beam aimed just outside a bright shape lands inside it, so bright shapes swell. In the loop they swell every lap, round off and press together like cells, and red, green and blue swell apart because each has its own tube.",
      },
      {
        key: 'fbStick',
        id: 390,
        label: 'sticky picture',
        min: 0,
        max: 3,
        step: 0.01,
        redline: [0, 1.5],
        unit: '',
        help: "The target in the camera's luma tube is glass, and an old one holds on to the charge a picture leaves in it. That charge comes off the next pictures as a grey negative. It puts out whatever the loop has been growing, so stripes and trails die, move on and come up somewhere else, and the colour is left glowing on very little brightness. It darkens the loop, so raise the camera gain with it.",
      },
      {
        key: 'fbStickS',
        id: 391,
        label: 'sticking time',
        min: 0.05,
        max: 5,
        step: 0.05,
        redline: [0.1, 2],
        unit: 's',
        help: 'How long the stuck negative takes to form and to fade. Short times make the loop flicker over in patches, and long ones let it grow before the negative catches up.',
      },
      {
        key: 'fbRegShiftPx',
        id: 359,
        label: 'tube centring',
        min: -8,
        max: 8,
        step: 0.01,
        redline: [-2, 2],
        unit: 'px',
        help: 'A three-tube camera scans a red, a green and a blue pickup tube, each with its own yoke, and centring pots lay the three pictures over each other. This is how far the red tube sits to the right of green, with blue as far to the left. Each lap of the loop shoots the last one with the same error, so an echo moves one step further in red and in blue every generation and its edges spread into a spectrum. A tenth of a pixel is visible in a long loop.',
      },
      {
        key: 'fbRegSizePct',
        id: 360,
        label: 'tube size',
        min: -3,
        max: 3,
        step: 0.01,
        redline: [-1, 1],
        unit: '%',
        help: "The size pots of the same camera. The red tube's picture comes out this much larger than green's and the blue tube's as much smaller. The error is zero in the centre and grows toward the corners, so each lap of the loop pushes red outward and blue inward, and echoes gain rainbow rims that widen away from the middle.",
      },
    ],
  },
  // The gun and the glass, split out of the camera group because none of it is
  // a camera: it is the tube's own transfer curve and faceplate. It sits on the
  // camera loop rather than under Screen because it is that loop's subject —
  // the light the lens is pointed at — so it is what decides which structures
  // survive a trip around and which die, and tuning the loop means reaching for
  // these in the same breath as the lens. The mixer loop taps ahead of the tube
  // and never sees them, which is exactly why these two stages are two: filed
  // together under one 'Feedback' header, the faceplate read as something all
  // three loops went through.
  {
    name: TUBE_FACE_GROUP,
    place: 'camera',
    sliders: [
      {
        key: 'crtCutoff',
        id: 125,
        label: 'beam cutoff',
        min: 0,
        max: 0.95,
        step: 0.01,
        redline: [0, 0.6],
        unit: '',
        help: 'The gun bias point. Drive below this emits no light, which sets the floor a feedback pass has to clear.',
      },
      {
        key: 'crtGamma',
        id: 126,
        label: 'beam gamma',
        min: 0.2,
        max: 6,
        step: 0.05,
        redline: [1, 3],
        unit: '',
        help: 'The gun transfer curve, light out against drive in. High gamma deepens shadows and stretches highlights.',
      },
      {
        key: 'crtSat',
        id: 127,
        label: 'beam saturation',
        min: 0,
        max: 6,
        step: 0.01,
        redline: [0, 2],
        unit: '',
        help: 'Colour saturation of the emitted light, after the beam transfer. Feedback multiplies it every pass.',
      },
      {
        key: 'crtBloom',
        id: 130,
        label: 'screen bloom',
        min: 0,
        max: 6,
        step: 0.01,
        redline: [0, 1.5],
        unit: '',
        help: 'Light spreading out of bright phosphor cores: a tight halo that fattens highlights.',
      },
      {
        key: 'crtHalation',
        id: 131,
        label: 'halation (warm halo)',
        min: 0,
        max: 6,
        step: 0.01,
        redline: [0, 1.5],
        unit: '',
        help: 'Light scattering inside the thick glass faceplate and bouncing back: a wide, warm halo, broader and softer than bloom.',
      },
      {
        key: 'crtHaloKey',
        id: 133,
        label: 'halation ∝ beam current',
        min: 0,
        max: 4,
        step: 0.01,
        redline: [0, 1],
        unit: '',
        help: 'How much the halo widens with local beam drive. Real glass scatter grows with beam current, so peak white throws light much further than mid grey.',
      },
      {
        key: 'crtHaloGold',
        id: 465,
        label: 'gold on the peaks',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 1],
        unit: '',
        help: 'How far the halo deepens toward orange under a flash. A flash drives its scatter further into the tinted faceplate before it comes back out, and that glass takes the blue out first, so a peak gives back a deep orange halo where a mid grey gives back amber.',
      },
      {
        key: 'crtGlow',
        id: 132,
        label: 'phosphor glow',
        min: 0,
        max: 4,
        step: 0.01,
        redline: [0, 1],
        unit: '',
        help: 'Faceplate haze, the dull sheen a powered tube has even in black. It lifts the black floor.',
      },
    ],
  },
  {
    name: MIXER_LOOP_GROUP,
    place: 'mixer',
    sliders: [
      {
        key: 'cfbMix',
        id: 141,
        label: 'loop mix',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.95],
        vernier: true,
        unit: '',
        help: "The crossfader position toward the loop bus, where the mixer patches the previous frame's composite back in. The subcarrier goes round too, so the loop shifts hue as well as geometry. With the crossfader all the way over, the loop bus is the mixer's only input.",
      },
      {
        key: 'cfbGain',
        id: 142,
        label: 'loop gain',
        min: -3,
        max: 3,
        step: 0.01,
        redline: [-1.2, 1.2],
        vernier: true,
        unit: 'x',
        help: 'Proc-amp trim on the loop return. Past ±1 the round trip exceeds unity and the loop builds until it clips. Negative inverts each pass.',
      },
      {
        key: 'cfbDelayUs',
        id: 143,
        label: 'loop delay',
        min: 0,
        max: 63,
        step: 0.001,
        redline: [0, 8],
        unit: 'µs',
        vernier: { span: 0.56 },
        help: 'Delay on the loop return. The subcarrier rides the same waveform, so delay is also a hue rotation: one sample, 70 ns, is a 90° spin.',
      },
      {
        key: 'cfbServoUs',
        id: 153,
        label: 'loop timebase pull',
        min: -60,
        max: 60,
        step: 0.01,
        curve: 'zero',
        redline: [-8, 8],
        unit: 'µs',
        help: "The loop's delay trimmer replaced by a varactor hanging off the video bus, so the fed-back waveform tunes its own delay. Bright content and sync tips pull opposite ways, and every 70 ns of pull is another 90° of hue.",
      },
      {
        key: 'cfbLines',
        id: 144,
        label: 'v offset',
        min: -240,
        max: 240,
        step: 1,
        redline: [-20, 20],
        unit: 'lines',
        help: 'Vertical offset applied each trip around the loop, so trails stack into ladders.',
      },
      {
        key: 'cfbDiode',
        id: 404,
        label: 'loop diode mix',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A pair of diodes in place of the loop's crossfader, so at each instant one side has the bus. To the right the lighter side wins: bright things leave trails that keep their colour, and dark areas stay live. To the left the darker side wins, and the picture sinks to black over a few laps. Set the loop mix high.",
      },
      {
        key: 'cfbKey',
        id: 145,
        label: 'loop key',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Keys the loop return, so only part of the picture feeds back and the loop follows a subject. Positive keeps one side of the slice, negative the other. It slices level until the acceptance angle switches it to hue.',
      },
      {
        key: 'cfbKeyLevel',
        id: 146,
        label: 'key level',
        min: 0,
        max: 100,
        step: 0.5,
        unit: 'IRE',
        help: 'The brightness the loop key slices at, in IRE (0 blanking, 100 peak white).',
      },
      {
        key: 'cfbKeySoft',
        id: 147,
        label: 'key soft',
        min: 1,
        max: 30,
        step: 0.5,
        unit: 'IRE',
        help: 'How wide the key transition is, in IRE. Narrow cuts a hard edge.',
      },
      {
        key: 'cfbKeyExt',
        id: 267,
        label: 'key input',
        min: 0,
        max: 1,
        step: 1,
        choices: ['self', 'program'],
        unit: '',
        help: "Which connector the keyer's key input is on. Self is the loop return, so the trail draws its own boundary a generation late. Program is the live picture, so a moving subject carves its shape out of what the loop has accumulated.",
      },
      {
        key: 'cfbKeyHueDeg',
        id: 268,
        label: 'key hue',
        min: 0,
        max: 360,
        step: 1,
        unit: 'deg',
        help: 'Which chroma phase the keyer slices at, once the acceptance angle switches it from level to hue. 241 is a green backing.',
      },
      {
        key: 'cfbKeyAcceptDeg',
        id: 269,
        label: 'key acceptance',
        min: 0,
        max: 180,
        step: 1,
        unit: 'deg',
        help: "Swaps the loop's luma keyer for a chroma one: a wedge this wide either side of the key hue, and at zero back to slicing level. The loop delay is a hue rotation, so a region regenerates until its own return spins out of the wedge.",
      },
      {
        key: 'cfbHold',
        id: 148,
        label: 'strobe hold',
        min: 0,
        max: 60,
        step: 1,
        unit: 'frames',
        help: "Freezes the loop's frame store for this many frames before it grabs again, like a frame synchronizer stuttering.",
      },
      {
        key: 'cfbTrail',
        id: 149,
        label: 'trails',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.98],
        unit: '',
        help: "Peak-hold decay in the loop's frame store: bright areas are retained and fade instead of being replaced. A frame synchronizer's smear, ahead of the phosphor.",
      },
      {
        key: 'cfbFraming',
        id: 366,
        label: 'loop colour framing',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: "Whether the frame store keeps colour framing on its return to the loop. The subcarrier inverts every frame, so with strobe hold or trails the return alternates between in step and inverted against the live picture and cancels toward grey. On, the store reads those frames half a subcarrier cycle (140 ns) late, which inverts the carrier, so every lap comes back in step and keeps its colour. It also removes the frame's half turn from the lap, so a loop tuned with this off lands a half turn round the wheel.",
      },
      {
        key: 'cfbFilterMHz',
        id: 150,
        label: 'loop resonance freq (0 off)',
        min: 0,
        max: 5,
        step: 0.05,
        unit: 'MHz',
        help: 'A resonant filter in the loop, centred here. Around 3.58 MHz it rings on the subcarrier; lower down it turns edges into repeating bars.',
      },
      {
        key: 'cfbFilterQ',
        id: 151,
        label: 'loop resonance Q (broad→ringing)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How selective that resonance is. Narrow rings for a long time after every edge and lays a fixed-frequency pattern across the line.',
      },
      {
        key: 'cfbFilterBoost',
        id: 152,
        label: 'loop resonance boost',
        min: 0,
        max: 16,
        step: 0.05,
        redline: [0, 4],
        unit: 'x',
        help: 'In-band gain added by the resonance. Push the round trip past unity at that frequency and the loop self-oscillates.',
      },
      {
        key: 'cfbRing',
        id: 154,
        label: 'loop ring mod',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The loop bus multiplied instead of summed: a ring modulator with one input patched to the previous frame, so the spectrum folds over itself every lap.',
      },
      {
        key: 'cfbClockPct',
        id: 273,
        label: 'read clock error',
        min: -2,
        max: 2,
        step: 0.001,
        curve: 'zero',
        redline: [-0.3, 0.3],
        vernier: true,
        unit: '%',
        help: "The loop's frame store read out at a clock this far off the one it was written at. The readout re-triggers on each line's sync, so the picture stretches sideways from the line start. The subcarrier is in those samples, so hue turns further from the line start — eighty degrees by the right edge at a thousandth off.",
      },
      {
        key: 'cfbNoiseIre',
        id: 292,
        label: 'loop noise',
        min: 0,
        max: 10,
        step: 0.01,
        vernier: { span: 0.5, step: 0.0005 },
        unit: 'IRE',
        help: "The loop amplifier's own noise floor, added to the return every lap, so each generation carries every earlier one's noise scaled by the loop gain. Near unity a fraction of an IRE seeds structure.",
      },
      {
        key: 'cfbGenlock',
        id: 279,
        label: 'frame sync on the return',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Whether the return comes back through a frame synchronizer or down a bare cable. A genlocked store writes its own sync and burst on the way out, so only the picture circulates and the loop can be driven hard. On the cable the loop's sync tip goes round one delay late and lands inside a line, so the flywheel free-runs.",
      },
      {
        key: 'cfbReturn',
        id: 272,
        label: 'return (Y/C split)',
        min: 0,
        max: 2,
        step: 1,
        choices: ['composite', 'chroma', 'luma'],
        unit: '',
        help: "A Y/C separator on the loop return and a recombiner after it, so one wire comes round the loop and the other from the live picture. Composite sends the whole waveform round. Chroma sends the loop's colour over live brightness, so hue accumulates while the picture stays sharp. Luma sends brightness and the sync tip under live colour, so trails stack in grey.",
      },
      {
        key: 'cfbRingSrc',
        id: 270,
        label: 'ring carrier',
        min: 0,
        max: 1,
        step: 1,
        choices: ['program', 'oscillator'],
        unit: '',
        help: "Which connector the ring modulator's other input is on. Program is the live picture, so both sides carry the same crystal and chroma against chroma lands at DC and 7.16 MHz, outside the chroma band. Oscillator patches the box's own subcarrier generator there, making the bridge a chroma modulator: brightness translates onto 3.58 MHz and reads as colour, colour down to brightness.",
      },
      {
        key: 'cfbCarrierKHz',
        id: 271,
        label: 'ring carrier detune',
        min: -200,
        max: 200,
        step: 0.01,
        curve: 'zero',
        redline: [-40, 40],
        unit: 'kHz',
        help: 'How far that oscillator sits off the house 3.579545 MHz. At zero it agrees with the encoder, so brightness comes back as a single hue. Detuned, the phase it writes ramps through the frame, so the manufactured colour turns along every line.',
      },
    ],
  },
  {
    name: 'A/B Mixer',
    place: 'Mix',
    sliders: [
      {
        key: 'bGenlock',
        id: 200,
        label: 'genlock',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['dirty sum', 'clean dissolve'],
        help: "Whether source B is genlocked to house reference. Off, B free-runs and is summed into the composite — a wiring fault — so its detune, roll and skew produce fighting sync and chroma beats. On, B is re-encoded on A's raster and the combine is a clean switcher dissolve.",
      },
      {
        key: 'aGain',
        id: 190,
        label: 'A gain',
        min: -3,
        max: 3,
        step: 0.01,
        redline: [-1.2, 1.2],
        unit: 'x',
        // Not a trim: it is one of the two faders this stage exists to be, and
        // the disclosure it was folded into is gone with B's proc-amp trio.
        help: "A's level on the summing bus. It acts on the dirty sum only: the clean dissolve ignores it and sets A to (1 − B gain). Negative inverts A into a difference key that cancels against B.",
      },
      {
        key: 'bGain',
        id: 191,
        label: 'B gain',
        min: -3,
        max: 3,
        step: 0.01,
        redline: [-1.2, 1.2],
        unit: 'x',
        help: "How much of source B reaches the composite line. With genlock off it is the level B is summed in at, and negative inverts B's whole signal, sync tips included. With genlock on it is the crossfade fader, and it acts between 0 and 1 only.",
      },
      {
        key: 'bRing',
        id: 192,
        label: 'ring mod',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Multiplies the two composite signals instead of adding them. Two subcarriers multiplied land at their sum and difference, so colour arrives that neither source carries. It acts on the dirty sum only: the clean dissolve crossfades the two.',
      },
      {
        key: 'busClip',
        id: 274,
        label: 'bus overload',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How little headroom the summing amplifier has. At 0 the sum is pure arithmetic. Open it and the stage runs out of volts: gain falls away toward the rail, and falling gain multiplies the two signals sharing the bus, so a detuned B beats against A into the chroma band. It acts on the dirty sum only: the clean dissolve crossfades the two and never adds them.',
      },
      {
        key: 'busDiode',
        id: 362,
        label: 'diode mix',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A non-additive mix in place of the sum. The inputs drive the bus through a pair of emitter followers, so at each instant one has the bus. To the right the lighter input wins: each picture shows through the other's shadows, and each sync tip is covered by the other's picture. To the left the darker input wins: each picture's shadows cut into the other, and both sync trains reach the set at full depth. Subcarrier crossing the handover is clipped, which shifts its colour. Part way, a resistor across the pair passes some of the sum. Dirty sum only.",
      },
      {
        key: 'bLineHz',
        id: 193,
        label: 'line offset',
        min: -60,
        max: 60,
        step: 0.01,
        curve: 'zero',
        redline: [-8, 8],
        unit: 'Hz',
        help: "How far B's line rate sits from A's. The two horizontal oscillators are unlocked, so B skews a little more on each line and slides sideways. Genlock locks B's lines to A's, so this acts on the dirty sum only.",
      },
      {
        key: 'bHPosUs',
        id: 364,
        label: 'B h position',
        min: -32,
        max: 32,
        step: 0.1,
        unit: 'µs',
        help: "Where B's line starts against A's, as a delay on B's sync generator. With the line offset at 0 this is where B's picture and its blanking bar stand: at 0 the two line starts coincide and the bar stays in A's own blanking. With B sliding it moves the point the slide passes through. Genlocked, it is the genlock's H phase and steps in whole subcarrier cycles, so B and its key move together and the keyer cuts away whatever lies past B's picture.",
      },
      {
        key: 'bDetuneHz',
        id: 194,
        label: 'sc detune',
        min: -3000,
        max: 3000,
        step: 0.01,
        curve: 'zero',
        redline: [-400, 400],
        unit: 'Hz',
        help: "How far B's colour subcarrier sits from A's 3.579545 MHz. The decoder locks to A's burst, so B's hue cycles continuously: the rainbow crawl of a non-genlocked source. Genlock locks B's subcarrier to A's, so this acts on the dirty sum only.",
      },
      {
        key: 'bRollLps',
        id: 195,
        label: 'frame roll',
        min: -30,
        max: 30,
        step: 0.01,
        curve: 'zero',
        redline: [-3, 3],
        unit: 'l/f',
        help: "B's vertical drift in lines per frame, from its field rate not matching A's. Genlock locks B's fields to A's, so this acts on the dirty sum only.",
      },
      {
        key: 'bVPosLines',
        id: 365,
        label: 'B v position',
        min: -262,
        max: 262,
        step: 1,
        unit: 'lines',
        help: "Where B's frame starts against A's, in lines. With the frame roll at 0 this is where B's picture and its vertical interval stand: at 0 the two frames coincide. Genlocked, it is the genlock's V phase and steps in line pairs.",
      },
    ],
  },
  // The bus faders' passive stand-in: one pot with a source on each end, the
  // way a mixer gets built out of a parts drawer.
  {
    name: 'Pot crossfader',
    place: 'Mix',
    sliders: [
      {
        key: 'mixPot',
        id: 338,
        label: 'mixed by',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['bus', 'pot'],
        help: 'Whether the dirty sum goes through the bus faders or through one dirty 1 kΩ pot with A on one end, B on the other and the wiper out to the bus. Nothing buffers the two sources, so both syncs and both bursts reach the receiver in whatever ratio the wiper splits them. Dirty sum only.',
      },
      {
        key: 'mixPotPos',
        id: 339,
        label: 'crossfade',
        min: 0,
        max: 1,
        step: 0.001,
        unit: '',
        help: "Where the crossfader's wiper sits: 0 is all A, 1 all B. Through the middle both sources load each other and the level dips. The sync of whichever source is stronger wins the receiver.",
      },
      {
        key: 'mixPotHand',
        id: 340,
        label: 'hand on crossfader',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A hand throwing the crossfader either side of where it is set. The moving wiper crackles on the dirty track, and a finger lifting off it changes the A:B ratio partway along a line, so the line's burst and its picture come from different mixtures and its hue goes wrong.",
      },
    ],
  },
  // What B *is*, as against what the mixer does with it — the mirror of Signal
  // (source A) at the head of the trunk, and the reason the two inputs finally
  // read as one kind of thing. These three rode in the mixer group because the
  // mixer group was the only place B had, which left the panel saying that A's
  // polarity is a property of the signal and B's is a property of the mix. They
  // are the same proc-amp on the same bench.
  //
  // None of them are `fine` any more either: they were folded away to keep a
  // ten-row mixer scannable, and a three-row group has nothing to hide behind a
  // disclosure.
  {
    name: 'Signal (source B)',
    place: 'b',
    sliders: [
      {
        key: 'bHueDeg',
        id: 196,
        label: 'B hue',
        min: -180,
        max: 180,
        step: 1,
        unit: 'deg',
        help: 'Proc-amp hue trim on B before the mix: a static phase offset on its subcarrier.',
      },
      {
        key: 'bVidGain',
        id: 197,
        label: 'B video gain',
        min: 0,
        max: 6,
        step: 0.01,
        redline: [0, 2],
        unit: 'x',
        help: 'Proc-amp video gain on B: contrast of the B picture before mixing, separate from how much of B is patched in.',
      },
      {
        key: 'bInv',
        id: 198,
        label: 'B invert',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Inverts B's picture. Mixed against A it reads as a difference key: where the two agree they cancel toward grey.",
      },
      {
        key: 'deintB',
        id: 266,
        label: 'B deinterlace',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: "The bob deinterlacer from source A, on B's own picture. Combing belongs to the source, so a progressive camera in A and an interlaced dongle in B need opposite settings.",
      },
    ],
  },
  // B's own deck and cable, ahead of the mix — the mirror of the Feed A pair
  // over on the Source A stage, listing the same faults in the same order so
  // the two channels read alike and a difference between them is visible as a
  // difference. Only B's pair is contextual: A's feed is A's cable whether or
  // not anything is patched into B.
  {
    name: FEED_B_GROUP,
    place: 'b',
    sliders: [
      {
        key: 'bPause',
        id: 199,
        label: 'B pause (deck held)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The pause button on the B deck, at how badly the deck copes. The drum re-reads one track so the frame holds, but the capstan servo is defeated: B's timebase scatters line to line, a mistrack stripe of snow creeps down, and B's hue flickers at frame rate. On the clean path, which implies a time-base corrector, it just freezes the frame.",
      },
      {
        key: 'bShuttleX',
        id: 369,
        label: 'B shuttle (1 = play)',
        min: -32,
        max: 32,
        step: 0.05,
        curve: 'shuttle',
        redline: [-8, 8],
        unit: 'x',
        help: "The B deck's tape speed as a multiple of play, while A plays on. B's clip runs at this multiple of its own speed and stops on review. Off play speed B's head crosses several tracks a sweep, so noise bars sweep B's picture and each strip between them starts its lines at its own time. On the dirty sum the set locks to A on some strips and to B on others. On the clean path the time-base corrector lines the strips up and leaves only the bars. Slow motion pulses the tape on a frame at a time.",
      },
      {
        key: 'bHeadClog',
        id: 371,
        label: 'B head clog',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Oxide packed into one of B's two heads, on B's deck alone. Every other field of B's comes back as snow with no sync in it, so on the dirty bus the set holds B's timing on one field and A's on the next, and the picture flickers between the two geometries at 30 Hz.",
      },
      {
        key: 'bDropoutRate',
        id: 188,
        label: 'B dropouts',
        min: 0,
        max: 400,
        step: 1,
        redline: [0, 60],
        unit: '/frame',
        help: "Dropout events per frame on B's own tape. The streaks land on B's raster, so they slip and roll with B's picture.",
      },
      {
        key: 'bDropoutLenUs',
        id: 189,
        label: 'B dropout len',
        min: 1,
        max: 60,
        step: 0.5,
        redline: [1, 25],
        unit: 'µs',
        help: "How long each of B's dropouts lasts, in microseconds of the 63.5 µs line.",
      },
      {
        key: 'bScramble',
        id: 180,
        label: 'B sync suppression',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Head-end scrambling on input B alone: B's sync tips are lifted toward blanking before it is summed in, so B's pulses weaken in the summed sync the receiver locks to.",
      },
      {
        key: 'bScrambleMode',
        id: 181,
        label: 'B system',
        min: 0,
        max: 9,
        step: 1,
        unit: '',
        choices: [
          'gated',
          'alternate',
          'ssavi',
          'carrier',
          'tri-mode',
          'sine',
          'keyed ssavi',
          'line delay',
          'oak sigma',
          'videocipher',
        ],
        help: "Which scrambling system B's channel uses. Gated suppresses every line, alternate every other line, and SSAVI also inverts B's active video. Carrier attenuates the RF carrier through each line's blanking, and tri-mode steps that between clear, 6 dB and 10 dB. Sine multiplies the carrier by a line-rate sine, and keyed SSAVI switches between its four modes on a random schedule. Line delay is Canal+'s Discret 11: each line's picture is delayed by 0, 902 or 1804 ns, so the set locks and the hue jumps line to line. Oak Sigma and VideoCipher II send data where the sync was.",
      },
    ],
  },
  {
    name: FEED_B_CABLE_GROUP,
    place: 'b',
    sliders: [
      {
        key: 'bConnector',
        id: 186,
        label: 'B loose connector',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How loose the plug in input B's jack is. Bands of lines lose contact, re-rolled every frame. B is the input the receiver is not locked to, so a break decides whether B's bands lose picture or sync.",
      },
      {
        key: 'bConnectorMode',
        id: 187,
        label: 'B bad contact',
        min: 0,
        max: 4,
        step: 1,
        unit: '',
        choices: ['pin', 'shield', 'both', 'luma', 'chroma'],
        help: "Which of B's two contacts is intermittent. The centre pin breaks the signal path, so bad bands of B collapse to noise and stop pushing sync. The shell breaks the ground, so hum lands on those bands instead. Both is a wiggled plug. The last two are an S-video plug half out of the jack: the luma pin's bad bands keep only B's colour and burst, and the chroma pin's keep only its picture and sync.",
      },
      {
        key: 'bPotOhms',
        id: 336,
        label: 'B dirty pot',
        min: 0,
        max: 3000,
        step: 1,
        unit: 'Ω',
        help: "A dirty 10 kΩ pot clipped in series with input B's cable. Against the 75 Ω source and the 75 Ω terminator it divides sync, burst and picture together, so the receiver loses colour and then lock as it turns up. Its wiper loses contact in bursts while the knob turns. The track stops at 3 kΩ because the rest of a real pot's travel is black.",
      },
      {
        key: 'bPotFiddle',
        id: 337,
        label: 'B hand on pot',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A hand working the pot's knob: quick twists either side of where it is set. The twists move the wiper, and a moving wiper is what makes a dirty track crackle. Near zero ohms a twist can bottom the pot out to full level.",
      },
      {
        key: 'bHumIre',
        id: 185,
        label: 'B ground loop',
        min: -40,
        max: 40,
        step: 0.5,
        redline: [-20, 20],
        unit: 'IRE',
        help: "A ground loop on input B's cable alone. The bar rides B's own raster, so it slips and rolls with B's picture, and it lifts B's sync tips, so the weight of B's pulses in the summed sync varies at 60 Hz.",
      },
      {
        key: 'bNoiseIre',
        id: 183,
        label: 'B noise',
        min: 0,
        max: 150,
        step: 0.1,
        redline: [0, 40],
        unit: 'IRE',
        help: "Snow on B's feed only. It rides B's own raster, so it tears and rolls with B's picture.",
      },
      {
        key: 'bTermination',
        id: 182,
        label: 'B termination (-1 daisy, +1 open)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Termination fault on B's cable alone: negative halves B into a dim ghost under A, positive runs B hot and ringing, so its sync weighs more in the sum.",
      },
      {
        key: 'bPolarity',
        id: 184,
        label: 'B polarity (flips sync)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A signal/ground swap on B's own connector, negating B's waveform and sync before the summing bus.",
      },
      {
        key: 'bChromaPin',
        id: 355,
        label: 'B S-video pin (-1 luma, +1 chroma)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "B's S-video lead in the mixer's composite jack with one pin making poor contact. Above zero the luma pin is the poor one: B arrives as its colour and burst, with its luma and sync scaled down by what contact is left, and the luma's edges leak faintly into the colour. Below zero the chroma pin is the poor one: the colour and burst shrink, the set turns its colour gain up, and at -1 B is black and white. With A at -1 and B at +1 the leads are crossed: A's picture in B's colours.",
      },
      {
        key: 'bSeriesCapMHz',
        id: 357,
        label: 'B series capacitor',
        min: 0,
        max: 3,
        step: 0.01,
        unit: 'MHz',
        help: "B's S-video lead wired as the mirror image of its plug, into an S-video to composite adapter, so B's luma and sync go through the capacitor the adapter keeps for the chroma wire. The capacitor passes what changes faster than its corner: the picture arrives as its edges in relief, the sync as a spike at each end of the pulse, and the colour whole. 3 MHz is the adapter's own 470 pF, whose sync spikes are too shallow to hold the set. Lower corners are larger capacitors. Zero is a wire, and the lowest corner is 0.14 MHz.",
      },
    ],
  },
  {
    // The other end of the caption's own words, and the reason it takes no text
    // of its own: an open caption and a closed one were the same sentence down
    // two paths. This box keys it into the picture at the plant, so it is
    // torn, smeared and rainbowed by everything downstream and never
    // misspelled; line 21 carries it as data, so it is spelled wrong and never
    // moves. Running both is what makes the difference legible.
    //
    // It stands in the Mix stage because that is where the box stood — after the
    // switcher, ahead of the loop and the tape, so what it keys in ages with the
    // picture instead of being laid over a finished frame.
    name: 'Character generator (chyron)',
    place: 'Mix',
    withoutB: true,
    sliders: [
      {
        key: 'cgMix',
        id: 251,
        label: 'cg over program',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: `A character generator at the switcher, keying caption text into the
          picture: the box every lower third and station ident came out of.

          A CG puts out **two wires**: a fill, which is video, and a key, which
          is a matte cut at the characters' own edges. Everything below changes
          the relationship between them.`,
      },
      {
        key: 'cgKeyDelayNs',
        id: 255,
        label: 'key timing',
        min: -600,
        max: 600,
        step: 10,
        unit: 'ns',
        help: 'The trim every keyer has, because the key path and the video path are different lengths of circuit. Mis-set on a glyph it puts background through one side of every stem and a shadow down the other. One sample is 70 ns.',
      },
      {
        key: 'cgClip',
        id: 256,
        label: 'key clip',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Where the slicer cuts the processed key. On type it is stroke weight: down, thin strokes fuse; up, stems drop out of words.',
      },
      {
        key: 'cgKeyMHz',
        id: 257,
        label: 'key bandwidth',
        min: 0.3,
        max: 8,
        step: 0.1,
        unit: 'MHz',
        help: 'The key-processing amplifier ahead of the slicer, narrower than the video path, which is the only reason a key has a soft edge. The softening is horizontal only, because the signal on a wire has no vertical neighbour.',
      },
      {
        key: 'cgInvert',
        id: 261,
        label: 'key invert',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['normal', 'inverted'],
        help: 'Which side of the key is cut. Inverted, the box fills the raster and the letters are holes in it.',
      },
      {
        key: 'cgFillFrom',
        id: 320,
        label: 'fill',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['characters', 'loop bus'],
        help: `What the key lets through. **Characters** is the box's own fill
          wire: the type as video, black around it.

          **Loop bus** patches the mixer loop's frame store into the fill input.
          The store records the picture at the end of every frame, this box's
          output included, so the letters hold whatever was inside them the
          frame before: a still that changes only where the mixer loop changes
          it. With the key inverted the whole raster is the held frame, and the
          live picture shows through the letters. The edge generator still
          fills the drop shadow with black.`,
      },
      {
        key: 'cgHueDeg',
        id: 321,
        label: 'character hue',
        min: 0,
        max: 360,
        step: 1,
        unit: 'deg',
        help: 'The colour the box lays its characters in, as a phase on the subcarrier. The type is encoded colour, so a decoder that has lost its lock or a tape that smears chroma treats it like any other colour in the picture.',
      },
      {
        key: 'cgSat',
        id: 322,
        label: 'character saturation',
        min: 0,
        max: 0.6,
        step: 0.01,
        unit: '',
        help: 'How strongly coloured the characters are. At 0 they are white. The colour rides on the fill level, so near 100 IRE its peaks run past peak white, clip, and the type reads almost white. Bring the fill level down to 50 or 60 for a strong colour.',
      },
      {
        key: 'cgEdgeX',
        id: 258,
        label: 'edge offset x',
        min: -24,
        max: 24,
        step: 1,
        unit: 'smp',
        help: 'A CG drew its border and drop shadow by delaying the key a sample and a line and OR-ing it under the fill. This is that delay; far out, the shadow detaches from the type.',
      },
      {
        key: 'cgEdgeY',
        id: 259,
        label: 'edge offset y',
        min: -24,
        max: 24,
        step: 1,
        unit: 'ln',
        help: 'The other half of the drop shadow, in lines.',
      },
      {
        key: 'cgFill',
        id: 260,
        label: 'fill level',
        min: 0,
        max: 120,
        step: 1,
        unit: 'IRE',
        help: 'How bright the characters are laid in, in IRE on the composite. 100 is peak white; past that the box overmodulates and everything downstream reacts.',
      },
      {
        key: 'cgX',
        id: 252,
        label: 'cg x',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The block's left edge across the picture.",
      },
      {
        key: 'cgY',
        id: 253,
        label: 'cg y',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The block's top edge down the picture. The stock value is a lower third, clear of the caption decoder's block.",
      },
      {
        key: 'cgScale',
        id: 254,
        label: 'cg size',
        min: 1,
        max: 12,
        step: 0.25,
        unit: '',
        help: 'Picture samples per font dot. The glyphs are dots on a grid, so the type stays as blocky as the ROM made it.',
      },
      {
        key: 'cgRomAddr',
        id: 262,
        label: 'cg rom address line',
        min: 0,
        max: 11,
        step: 1,
        unit: '',
        help: "A pin held high on this box's font ROM. Low lines carry the row inside the cell, so every glyph grows a seam; high lines carry the character code, so the whole font is substituted.",
      },
      {
        key: 'cgRomData',
        id: 263,
        label: 'cg rom data line',
        min: -8,
        max: 8,
        step: 1,
        unit: '',
        help: 'The data bus of the same chip: eight dots across one row, so holding one stripes a column down every character.',
      },
      {
        key: 'cgRomCross',
        id: 284,
        label: 'cg rom crossed lines',
        min: 0,
        max: 10,
        step: 1,
        unit: '',
        help: "Two adjacent address lines of this box's font ROM transposed. Low in the bus it shuffles the scan lines inside every cell; high in the bus it permutes the font in blocks.",
      },
      {
        key: 'cgRomSlip',
        id: 290,
        label: 'cg rom counter slip',
        min: -4,
        max: 4,
        step: 0.05,
        unit: '/frame',
        help: "The vertical reset failing on this box's character-address counter, so the whole page is out by the same count and further out every frame. Twelve counts is one whole character.",
      },
      {
        key: 'cgRomLineSlip',
        id: 294,
        label: 'cg rom slip per line',
        min: -0.25,
        max: 0.25,
        step: 0.001,
        unit: '/line',
        help: 'The horizontal reset failing on the same counter. The count grows on every scan line and the vertical still clears it, so each row comes off a different part of the font.',
      },
      {
        key: 'cgRomStride',
        id: 285,
        label: 'cg rom cell strap',
        min: -11,
        max: 12,
        step: 1,
        unit: 'rows',
        help: "The cell-height jumper in the wrong hole. A glyph's first row is at its code times the cell height and the raster keeps stepping 12 rows whatever the strap says, so the text shears into a diagonal slice of the font.",
      },
      {
        key: 'cgRomRot',
        id: 286,
        label: 'cg rom bit rot',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Charge leaked off this box's array. Decayed cells read back as the erased state: positive erases to a lit dot and the letters thicken, negative to a dark one and they crumble. The pattern is in the die.",
      },
      {
        key: 'cgPageAddr',
        id: 287,
        label: 'cg page address line',
        min: 0,
        max: 7,
        step: 1,
        unit: '',
        help: "A line held on the counter that walks this box's page memory instead of its font. Low lines are the column, high lines the row, so characters keep their shapes and lose their places.",
      },
      {
        key: 'cgPageSlip',
        id: 291,
        label: 'cg page counter slip',
        min: -4,
        max: 4,
        step: 0.05,
        unit: '/frame',
        help: 'The same slip on the page-memory counter, so the block walks diagonally through itself a cell at a time.',
      },
      {
        key: 'cgTrailS',
        id: 461,
        label: 'cg key memory',
        min: 0,
        max: 6,
        step: 0.05,
        unit: 's',
        help: 'An effects box after the generator that keeps the shape of the key and lets it run down, so a letter that moves leaves itself behind for this long. With the key inverted, the holes stay open behind the letters.',
      },
      {
        key: 'cgTrailGrain',
        id: 462,
        label: 'cg memory break-up',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How an old key goes. At 0 it fades evenly, and turned up it breaks into short dashes that let go one at a time.',
      },
    ],
  },
  {
    name: 'Crosspoint',
    place: 'Mix',
    sliders: [
      {
        key: 'busSound',
        id: 441,
        label: 'sound on the A/B switch',
        min: 0,
        max: 2,
        step: 0.01,
        unit: '',
        help: 'Patches the sound to the switch that picks between input A and input B. The switch throws at the rate of the sound, so slabs of B roll down through A on the bass and split into single lines on the hats.',
      },
      {
        key: 'busKey',
        id: 442,
        label: 'picture A on the A/B switch',
        min: 0,
        max: 2,
        step: 0.01,
        unit: '',
        help: "Patches input A's own brightness to the same switch. The cut between the two pictures then follows A's outlines, and the sound moves it.",
      },
      {
        key: 'busSteps',
        id: 443,
        label: 'A/B switch steps',
        min: 1,
        max: 10,
        step: 0.1,
        unit: '',
        help: 'At 1 the switch goes to B once, when the level on it is high enough. Above 1 it flips between A and B on every step the level climbs, so each contour of the picture swaps the two.',
      },
      {
        key: 'busCut',
        id: 300,
        label: 'bus cut',
        min: 0,
        max: 1,
        step: 0.001,
        vernier: true,
        unit: '',
        help: 'A relay that switches the whole bus to B for this fraction of each frame, counted back from the bottom. Sync and burst switch with the picture, so the receiver meets two signals in one frame and has to find lock across the seam. The seam sits at a point in raster time and can land half way along a line.',
      },
      {
        key: 'busBounce',
        id: 341,
        label: 'cut bounce',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How worn the cut relay's contacts are. A worn contact bounces as it makes, so for up to forty lines after the seam the bus chatters between A, B and nothing at all before it settles on B. A stretch of B that lands on a line whose burst came from A decodes against A's burst, so its colours come out at the wrong hue.",
      },
      {
        key: 'bLeak',
        id: 301,
        label: 'crosspoint leak',
        min: 0,
        max: 0.3,
        step: 0.001,
        unit: '',
        help: "B's high frequencies leaking past a closed fader through stray capacitance. Flat areas of B never get through, only its subcarrier and edges, so a faint rainbow moves on the bus with no picture behind it, and B's detune beats against the burst.",
      },
      {
        key: 'bWanderUs',
        id: 302,
        label: 'B clock wander',
        min: 0,
        max: 20,
        step: 0.01,
        unit: 'µs',
        help: "How far source B's own clock strays from the house, as an aperiodic wander that tilts down the frame. With genlock on, the lock absorbs it while it stays inside the capture range and loses B for the lines where it does not.",
      },
      {
        key: 'bCaptureUs',
        id: 303,
        label: 'capture range',
        min: 0.1,
        max: 10,
        step: 0.01,
        unit: 'µs',
        help: "How far off the genlock can still pull B back onto the house raster. Smaller windows lose lock sooner. Lines past it show B torn sideways with its colour rotating against the burst, in a band that moves with B's wander.",
      },
    ],
  },
  {
    name: 'Wipe (A/B)',
    place: 'Mix',
    sliders: [
      {
        key: 'wipeMode',
        id: 201,
        label: 'pattern',
        min: 0,
        max: 4,
        step: 1,
        unit: '',
        choices: ['off', 'h', 'v', 'box', 'diamond'],
        help: "Which switcher wipe pattern decides where B shows. It shapes the picture only — on the dirty path B's sync and burst keep summing across the whole raster.",
      },
      {
        key: 'wipePos',
        id: 202,
        label: 'position',
        min: 0,
        max: 1,
        step: 0.001,
        unit: '',
        help: 'The wipe lever: where the A/B boundary sits, 0 full A to 1 full B.',
      },
      {
        key: 'wipeSoft',
        id: 203,
        label: 'softness',
        min: 0,
        max: 0.5,
        step: 0.005,
        unit: '',
        help: 'Width of the blended border along the wipe edge. 0 is a hard switcher cut.',
      },
      {
        key: 'wipeRate',
        id: 204,
        label: 'sweep',
        min: 0,
        max: 2,
        step: 0.01,
        unit: 'Hz',
        help: 'Drives the wipe lever back and forth at this rate. Locks to MIDI clock with the ♩ icon.',
      },
    ],
  },
  {
    name: 'PiP inset (source B)',
    place: 'Mix',
    sliders: [
      {
        key: 'pipMix',
        id: 205,
        label: 'inset key',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Squeezes source B into a positionable window over the program, like a switcher DVE. The inset is re-encoded genlocked to the house raster, so it dot-crawls and holds still.',
      },
      {
        key: 'pipX',
        id: 206,
        label: 'center x',
        min: 0,
        max: 1,
        step: 0.005,
        unit: '',
        help: 'Horizontal centre of the inset window across the active picture.',
      },
      {
        key: 'pipY',
        id: 207,
        label: 'center y',
        min: 0,
        max: 1,
        step: 0.005,
        unit: '',
        help: 'Vertical centre of the inset window down the active picture.',
      },
      {
        key: 'pipW',
        id: 208,
        label: 'width',
        min: 0.1,
        max: 1,
        step: 0.005,
        unit: '',
        help: 'Width of the inset window, as a fraction of the active picture.',
      },
      {
        key: 'pipH',
        id: 209,
        label: 'height',
        min: 0.1,
        max: 1,
        step: 0.005,
        unit: '',
        help: 'Height of the inset window, as a fraction of the active picture.',
      },
      {
        key: 'pipBorder',
        id: 210,
        label: 'border',
        min: 0,
        max: 0.03,
        step: 0.001,
        unit: '',
        help: 'Thickness of the matte border a switcher draws around a squeezed source.',
      },
      {
        key: 'pipSoft',
        id: 211,
        label: 'edge soft',
        min: 0,
        max: 0.05,
        step: 0.001,
        unit: '',
        help: 'Softness of the inset window edge.',
      },
      {
        key: 'pipKey',
        id: 212,
        label: 'luma key (- inverts)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Keys the inset against its own brightness, so a subject drops in without its rectangle. Positive keeps the bright parts of B, negative the dark.',
      },
      {
        key: 'pipKeyLevel',
        id: 213,
        label: 'key level',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The brightness the inset key slices at, 0 black to 1 white.',
      },
      {
        key: 'pipKeySoft',
        id: 214,
        label: 'key soft',
        min: 0.01,
        max: 0.4,
        step: 0.01,
        unit: '',
        help: 'Width of the inset key transition. Narrow cuts a hard matte.',
      },
    ],
  },
  // The keyer is a box across the mixer, so it goes on the Mix stage beside the
  // wipe and the fader rather than on B's branch: it is a thing the mixer does
  // with two signals, not a property of one of them. It also composes with both
  // — a wipe shapes where the key is allowed to act, and the fader still sets
  // how much of what survives the key reaches the bus.
  {
    name: 'Chroma key (A through B)',
    place: 'Mix',
    sliders: [
      {
        key: 'bKey',
        id: 215,
        label: 'key (- inverts)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: "A chroma keyer across the mixer with B as the foreground: B's backing colour is cut away so A shows through. It slices the chroma the encoder made, so the matte comes out soft across and sharp down, the lopsided edge every composite key had. With key source on B alpha it cuts by B's transparency instead.",
      },
      {
        key: 'bKeyHueDeg',
        id: 216,
        label: 'backing hue',
        min: 0,
        max: 360,
        step: 1,
        unit: 'deg',
        help: "Which chroma phase counts as the backing. 241 is a pure green screen, 347 a blue one. These are angles on the wheel the subcarrier carries, so anything sharing a hue with the backing goes too. The keyer reads B off the bus, so B's hue trim turns the backing round the wheel and the key hue has to follow it.",
      },
      {
        key: 'bKeyAcceptDeg',
        id: 217,
        label: 'acceptance',
        min: 0,
        max: 180,
        step: 1,
        unit: 'deg',
        help: 'How wide a wedge of hue either side of the backing counts as backing. Narrow leaves shadows and folds opaque; wide starts eating skin on a warm-lit subject.',
      },
      {
        key: 'bKeyClip',
        id: 218,
        label: 'clip',
        min: 0,
        max: 0.3,
        step: 0.005,
        unit: '',
        help: 'The saturation a sample must reach before the keyer acts on its hue. A demodulator given an unsaturated sample reports an arbitrary phase, so without this greys key out at random. With key source on B alpha it is the alpha below which the key cuts, so a faint fringe or shadow drops out.',
      },
      {
        key: 'bKeySoft',
        id: 219,
        label: 'gain (edge)',
        min: 0,
        max: 0.4,
        step: 0.005,
        unit: '',
        help: 'How fast the keyer swings between keep and cut, in hue and saturation at once: the gain knob on the front of the box. At 0 the comparator snaps and the composite edge shows as steps. With key source on B alpha the key follows the alpha at 0.05. Lower hardens the edge toward a cut at the clip, and higher thins the partly transparent edge while the solid subject stays solid.',
      },
      {
        key: 'bKeySpill',
        id: 220,
        label: 'spill kill',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Cancels the backing colour reflecting off the subject. Luma and chroma are the same wire, so the box reinjects the backing's own subcarrier in antiphase. It nulls fully on the genlocked path. On the dirty path B's carrier drifts against the house reference, so part of the backing turns off the phase the canceller nulls and survives as a residue that moves with the drift.",
      },
      {
        key: 'bKeyDelayUs',
        id: 221,
        label: 'key delay',
        min: -1.5,
        max: 1.5,
        step: 0.01,
        unit: 'µs',
        help: 'The registration trim, because the key path and the video path are different lengths of circuit. Off zero the matte lies beside the subject: one edge keeps a rim of backing colour, the other removes a rim of subject.',
      },
      {
        key: 'bKeySource',
        id: 361,
        label: 'key source',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['chroma', 'B alpha'],
        help: "What the keyer cuts by. Chroma slices B's backing colour off the bus. B alpha patches a transparent source's alpha into the key input, the way a character generator sends a key beside its picture, so a cutout PNG, WebP or WebM keys with nothing to calibrate and keeps any green it holds. Clip and gain shape the alpha key too. Hue, acceptance, spill kill and the additive keyer only act on chroma. The picture-in-picture inset keeps B's transparency whichever source the keyer uses.",
      },
      {
        key: 'bKeyAdditive',
        id: 323,
        label: 'keyer',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['comparator', 'additive'],
        help: 'How the box makes its matte. The comparator cuts or keeps each sample by hue and saturation. The additive keyer works like an Ultimatte: it measures how much backing a sample holds, subtracts that much backing from B and adds that much fill underneath. A shadow on the backing becomes a shadow on the fill, fine hair keys part way, and spill goes with the backing. Set the backing level and luma to the lit backing; clip, gain and spill kill do nothing here. On the dirty path it only takes the backing down to black.',
      },
      {
        key: 'bKeyLevel',
        id: 324,
        label: 'backing level',
        min: 0.05,
        max: 0.6,
        step: 0.005,
        unit: '',
        help: "The backing's saturation where it is fully lit, in chroma units, for the additive keyer. A sample holding this much backing passes the fill at full strength and less light lets less through. Set too high, the whole fill comes up dimmed. Set too low, shadows fill in and the brightest backing stays lifted.",
      },
      {
        key: 'bKeyBackY',
        id: 325,
        label: 'backing luma',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The backing's brightness at that level, for the additive keyer, which subtracts it along with the colour. Too low leaves a grey veil over the fill. Too high crushes the backing to black and eats into dark edges of the subject.",
      },
      {
        key: 'bKeyEdge',
        id: 326,
        label: 'key edge',
        min: 0,
        max: 3,
        step: 1,
        unit: '',
        choices: ['off', 'border', 'drop shadow', 'extrude'],
        help: "The switcher's edge generator. It delays the key by a few samples and lines, combines the copies, and fills wherever they reach past the subject with a matte of its own. Border grows a rim all round, drop shadow lays one copy down and to the right, and extrude stacks a run of copies along that diagonal into a slab, each copy's matte dimmer the further it is delayed. The edge is the key moved, so it has the key's softness and its steps. Genlocked path only.",
      },
      {
        key: 'bKeyEdgeUs',
        id: 327,
        label: 'edge size',
        min: 0.05,
        max: 4,
        step: 0.01,
        unit: 'µs',
        help: 'How far the edge generator delays the key, across the picture in microseconds and down it in the lines that match on a 4:3 screen. One microsecond is about a fiftieth of the picture width.',
      },
      {
        key: 'bKeyEdgeY',
        id: 328,
        label: 'edge level',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How bright the edge generator's matte sits. 0 with no saturation is a black edge, the usual drop shadow.",
      },
      {
        key: 'bKeyEdgeHueDeg',
        id: 329,
        label: 'edge hue',
        min: 0,
        max: 360,
        step: 1,
        unit: 'deg',
        help: "The edge matte's colour, as a phase on the subcarrier, off the same wheel as the backing hue.",
      },
      {
        key: 'bKeyEdgeSat',
        id: 330,
        label: 'edge saturation',
        min: 0,
        max: 0.6,
        step: 0.01,
        unit: '',
        help: 'How much chroma the edge matte puts on the carrier. At 0 the edge is grey, from black to white with the level.',
      },
      {
        key: 'bKeyFill',
        id: 222,
        label: 'fill',
        min: 0,
        max: 3,
        step: 1,
        unit: '',
        choices: ['program A', 'matte', 'loop bus', 'freeze'],
        help: "What shows through the hole the key cut. Program A is the other input. Matte is the box's own generator, a flat colour encoded on the house carrier, so it dot-crawls like any other colour. Loop bus patches in the mixer's frame store, which records every frame, so a moving subject leaves trails. Freeze holds the frame on screen when it is selected, and keeps holding it when a source changes, so a frozen picture can sit behind a new subject. A link opened with freeze or the loop bus starts holding once its sources have loaded. Genlocked path only.",
      },
      {
        key: 'bKeyMatteY',
        id: 223,
        label: 'matte level',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How bright the matte generator sits. This is the luma of a real encoded line, so peak white with saturation up puts the sum past 100 IRE.',
      },
      {
        key: 'bKeyMatteHueDeg',
        id: 224,
        label: 'matte hue',
        min: 0,
        max: 360,
        step: 1,
        unit: 'deg',
        help: 'The matte colour, as a phase on the subcarrier, off the same wheel as the backing hue. Set near the backing hue it lands inside the acceptance wedge, so a loop keys its own fill away.',
      },
      {
        key: 'bKeyMatteSat',
        id: 225,
        label: 'matte saturation',
        min: 0,
        max: 0.6,
        step: 0.01,
        unit: '',
        help: 'How much chroma the matte generator puts on the carrier. At 0 there is no subcarrier at all, which is how to get a black or white fill.',
      },
      {
        key: 'bKeyFillHueDeg',
        id: 317,
        label: 'store hue',
        min: -180,
        max: 180,
        step: 1,
        unit: 'deg',
        help: "The hue trim on the frame store's output, which feeds the keyer on loop bus and freeze. The store records the keyer's output, so on the loop bus each generation of copies passes through the trim again and turns this far round the wheel past the one before it. The frozen background turns too, and the picture holds still.",
      },
      {
        key: 'bKeyFillMixA',
        id: 318,
        label: 'program A in fill',
        min: 0,
        max: 0.5,
        step: 0.01,
        unit: '',
        help: "A crossfader ahead of the keyer's fill that mixes program A in with the frame store. On the loop bus every recording keeps the rest of the copies it held, so each copy fades into program A over the generations that follow: at 0.1 a copy is half gone after about seven recordings. With a still in A, the copies fade back to that still. Strobe hold at an odd count keeps the colour; at an even one, alternate recordings land on opposite subcarrier phases from A's, and the mix cancels toward grey, unless colour framing is on.",
      },
      {
        key: 'bKeyFillFraming',
        id: 319,
        label: 'colour framing',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: 'Whether the frame store keeps colour framing on its output to the keyer. The subcarrier inverts on every frame, so a stored frame read out on the other phase decodes in complementary colours. On, the store inverts its chroma on those frames: copies and a frozen background keep their own colours, and the fade into program A keeps its colour at any strobe hold.',
      },
    ],
  },
  {
    // The Tape stage used to be one 22-control group called 'Tape / Channel'
    // plus a spray of two- and four-row ones, which is the worst of both: the
    // big group opened onto thirteen visible rows covering the recording, the
    // noise floor, mains interference, ghosting, hum, the sound carrier and
    // dropouts, while five of its neighbours cost a header each to reveal less
    // than a header's worth. Split here into four groups whose names say what is
    // in them, and merged below into two where the neighbours were too small to
    // be worth finding. Same nine headers on the stage, but nothing over nine
    // rows and nothing under four.
    //
    // This first one is what the recording itself did to the signal: the
    // bandwidth it passed, the sharpener that faked it back, the amplifier's two
    // brightness-dependent errors, and the FM fold.
    name: 'Recording (luma & FM)',
    place: 'Channel',
    sliders: [
      {
        key: 'lumaMHz',
        id: 59,
        label: 'luma bandwidth',
        min: 0.3,
        max: 6,
        step: 0.05,
        redline: [1.2, 6],
        unit: 'MHz',
        help: 'How much brightness detail the recording or channel passes. Broadcast is about 4.2 MHz, VHS roughly 3, EP less.',
      },
      {
        key: 'lumaPeak',
        id: 77,
        label: 'peaking',
        min: 0,
        max: 12,
        step: 0.05,
        redline: [0, 3],
        unit: '',
        help: 'The sharpness boost VCRs and TVs apply to fake back the detail the bandwidth limit removed. It overshoots every edge into a ringing outline.',
      },
      {
        key: 'diffGain',
        id: 106,
        label: 'differential gain',
        min: -0.5,
        max: 1,
        step: 0.01,
        unit: '',
        // Both differential errors are trims on the amplifier the three rows
        // above set up, and neither is a look on its own — no preset in the
        // table reaches for either.
        help: "The video amplifier's gain is not flat against the brightness it is amplifying, so a subcarrier riding bright picture comes through smaller and saturation drains out of the highlights. Spec sheets list it as DG%.",
      },
      {
        key: 'diffPhaseDeg',
        id: 107,
        label: 'differential phase',
        min: -60,
        max: 60,
        step: 0.5,
        unit: 'deg',
        help: "The same amplifier's delay moves with brightness, and a delay at 3.58 MHz is a phase shift, so hue swings with the luma underneath it. The burst sits at blanking level where the shift is zero, so the decoder's reference never moves.",
      },
      {
        key: 'fmOverdev',
        id: 108,
        label: 'FM over-deviation',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'A VHS deck records brightness as pre-emphasized FM, and a white-clip circuit is supposed to stop bright edges overshooting the deviation the tape can carry. Set too hot, the overshoot runs past the response cliff and the discriminator folds back: more frequency out as less video. Colour-under passes through untouched, carrying saturated colour over black.',
      },
      {
        key: 'fmStreakUs',
        id: 109,
        label: 'inversion streak',
        min: 0.1,
        max: 0.7,
        step: 0.01,
        unit: 'µs',
        help: 'How long the demodulator takes to recover from a fold: the deemphasis time constant, which smears the inversion rightward.',
      },
    ],
  },
  {
    // Everything arriving on top of the picture rather than through it: the
    // broadband noise floor, and the impulsive interference that comes in bursts
    // — arcing contacts, ignition, lightning, a dimmer chopping the mains.
    name: 'Noise & interference',
    place: 'Channel',
    sliders: [
      {
        key: 'noiseIre',
        id: 78,
        label: 'noise',
        min: 0,
        max: 150,
        step: 0.1,
        redline: [0, 40],
        unit: 'IRE',
        help: 'Additive noise on the waveform, in IRE: tape grain and RF snow. It lands on the whole signal, so enough of it disturbs sync and the burst.',
      },
      {
        key: 'noiseTilt',
        id: 79,
        label: 'noise spectrum (RF ↔ FM)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Where the noise floor comes from, which decides its colour. At 0 it is the RF path, flat across the video band through the tuner's IF. At 1 it is the deck's FM demodulator, where recovering frequency from phase differentiates the noise, so the floor rises into the chroma bandpass near 3.58 MHz and decodes as crawling coloured speckle.",
      },
      {
        key: 'impulseRate',
        id: 80,
        label: 'impulse noise (arcs)',
        min: 0,
        max: 24,
        step: 0.1,
        redline: [0, 8],
        unit: '/frame',
        help: 'Impulse interference: ignition, an arcing thermostat, a dying flyback next door. Each event is a run of signal time at carrier-scale amplitude, and its duration sets its shape: tens of microseconds is a ringing streak, hundreds a stepped diagonal, milliseconds a torn slab of hash. The long ones land on sync tips and the beam-load measurement.',
      },
      {
        key: 'impulseHz',
        id: 82,
        label: 'ignition train',
        min: 0,
        max: 2000,
        step: 5,
        unit: 'Hz',
        help: 'A periodic impulse source, such as spark plugs or a commutator motor, firing at this rate. Periodic hits against the 15.734 kHz line rate land a fixed step sideways from the last, so the dashes line up in drifting diagonal lattices.',
      },
      {
        key: 'strikeRate',
        id: 84,
        label: 'big strikes',
        min: 0,
        max: 20,
        step: 0.05,
        redline: [0, 3],
        unit: '/s',
        help: 'Millisecond-scale events: lightning, an arcing breaker, a compressor starting. Each event is dozens of full lines of dense hash with a DC lift. A strike spans whole lines, so it lands on sync tips and the beam-load measurement and the whole rig reacts.',
      },
      {
        key: 'impulseIre',
        id: 81,
        label: 'impulse strength',
        min: 20,
        max: 400,
        step: 1,
        redline: [20, 140],
        unit: 'IRE',
        help: 'Peak amplitude of each impulse. Real impulses saturate the front end, so the range is large; past 100 IRE every hit drags the AGC.',
      },
      {
        key: 'impulseMains',
        id: 83,
        label: 'dimmer lock',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'A triac dimmer fires twice per mains cycle at its set angle, so the random hits concentrate into two bands of hash that roll with the hum bar.',
      },
    ],
  },
  {
    // Coherent things leaking onto the signal, as against the noise above: a
    // reflection of the picture itself, the mains, and the sound carrier beating
    // against the vision one. All three put structure on the picture that came
    // from somewhere else in the same building.
    name: 'Ghosting & leakage',
    place: 'Channel',
    sliders: [
      {
        key: 'ghostDelayUs',
        id: 92,
        label: 'ghost delay',
        min: 0,
        max: 50,
        step: 0.05,
        redline: [0, 12],
        unit: 'µs',
        vernier: { span: 0.56, step: 0.001 },
        help: "Multipath: a reflected copy of the broadcast arriving this many microseconds late, as an echo to the right. The reflection carries its own subcarrier, so every 70 ns of delay turns the ghost's hue 90°.",
      },
      {
        key: 'ghostGain',
        id: 93,
        label: 'ghost gain',
        min: -2,
        max: 2,
        step: 0.01,
        redline: [-0.6, 0.6],
        unit: '',
        help: 'Strength of that reflection. Negative means it arrives phase-inverted, so the echo is a dark outline instead of a bright one.',
      },
      {
        key: 'humAmp',
        id: 94,
        label: 'hum',
        min: 0,
        max: 120,
        step: 0.1,
        redline: [0, 30],
        unit: 'IRE',
        help: 'Mains hum riding on the video from a ground loop: 60 Hz on the signal, in IRE. It is not quite locked to the field rate, so the bar drifts up the picture.',
      },
      {
        key: 'humMod',
        id: 95,
        label: 'hum modulation',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The same mains ripple in the supply of an amplifier the signal passes through, so it moves that stage's gain instead of adding to its output. Sync is scaled too, so its depth varies and the receiver's AGC and hold chase the hum. The ripple is mostly at 120 Hz, from the rectified supply.",
      },
      {
        key: 'soundIre',
        id: 85,
        label: 'sound carrier',
        min: 0,
        max: 40,
        step: 0.1,
        redline: [0, 10],
        unit: 'IRE',
        help: 'The 4.5 MHz intercarrier sound leaking past the trap that should remove it, as a fine herringbone over the picture.',
      },
      {
        key: 'buzzLevel',
        id: 86,
        label: 'sound buzz',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The same leak, as audio out of your speakers. The sound detector recovers the 4.5 MHz beat between the picture and sound carriers, and a limiter that cannot keep the picture off it passes video through as audio: the vertical interval buzzes at 60 Hz, line structure whines, snow hisses. The buzz stays silent until the Audio stage is switched to buzz out loud.',
      },
    ],
  },
  {
    // Where the head reads nothing, the circuit that tries to cover for it, and
    // the generation count that stacks the whole stage on itself. Four rows, none
    // folded: the compensator's two modes are the interesting part of a dropout
    // and the length is what decides whether you see a speck or a streak.
    name: 'Dropouts & dubs',
    place: 'Channel',
    sliders: [
      {
        key: 'dropoutRate',
        id: 99,
        label: 'dropouts',
        min: 0,
        max: 400,
        step: 1,
        redline: [0, 60],
        unit: '/frame',
        help: 'How many dropout events happen per frame. Shed oxide or a clogged head leaves the head reading nothing for a moment: white streaks, and on a bad one a line the decoder cannot reconstruct.',
      },
      {
        key: 'dropoutComp',
        id: 101,
        label: 'dropout compensator',
        min: 0,
        max: 2,
        step: 1,
        unit: '',
        choices: ['none', '1-line', '2-line'],
        help: 'The circuit that patches a dropout from a delay line holding what played a line or two ago. A line of NTSC is 227.5 subcarrier cycles, so one line back arrives exactly out of phase: invisible in brightness and in the complementary hue. Two lines back is a whole number of cycles, so the hue is right and the patch is two lines stale.',
      },
      {
        key: 'dropoutLenUs',
        id: 100,
        label: 'dropout len',
        min: 1,
        max: 60,
        step: 0.5,
        redline: [1, 25],
        unit: 'µs',
        help: 'How long each dropout lasts. A line is 63.5 µs, so 25 µs is a streak across a third of the picture.',
      },
      {
        key: 'dubGens',
        id: 113,
        label: 'dub generations',
        min: 1,
        max: 4,
        step: 1,
        unit: 'x',
        help: 'Runs the tape/channel stage this many times over: a copy of a copy. Each generation adds its own noise, dropouts and timebase wander on top of the last. The scrambler and the faults on the cable into the set act once, on the copy the set plays back.',
      },
    ],
  },
  {
    name: 'Loose tape',
    place: 'Channel',
    sliders: [
      {
        key: 'looseOn',
        id: 444,
        label: 'loose tape',
        min: 0,
        max: 1,
        step: 1,
        choices: ['out', 'in'],
        unit: '',
        help: 'Takes the tape off its guides so that it can be pulled, and switches the erase head off. The deck keeps the last two seconds it played. The controls below then pull the tape and bring up what was on it before.',
      },
      {
        key: 'loosePull',
        id: 445,
        label: 'tape pull',
        min: 0,
        max: 62,
        step: 1,
        unit: 'tracks',
        help: 'How far the tape is pulled while the heads cross it. A track holds one moment, a thirtieth of a second older than the next, so the top and bottom of the picture come from different moments and the subject is torn through time.',
      },
      {
        key: 'looseAt',
        id: 446,
        label: 'pull centre',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Where down the picture the present plays. The picture gets older with the distance from there, so at 0 the bottom is the oldest and at 1 the top is.',
      },
      {
        key: 'looseSkewUs',
        id: 447,
        label: 'pull slant',
        min: 0,
        max: 3,
        step: 0.28,
        unit: 'µs',
        help: 'How much later each track starts than the last. It leans the older parts of the picture over to one side, and the gap between two lines comes in behind them as a dark band. It moves by whole cycles of the colour signal, so the hues hold.',
      },
      {
        key: 'looseUnevenUs',
        id: 459,
        label: 'uneven strips',
        min: 0,
        max: 39.2,
        step: 0.28,
        unit: 'µs',
        help: 'How far apart the tracks can start. Each one holds a place of its own for a second or so and then slips to another, so the picture comes apart into strips that sit to the left and right of one another. The deck takes a few lines to swing from one track to the next, which curls the top of each strip. The strip at the pull centre stays put, and the hues hold as they do under pull slant.',
      },
      {
        key: 'looseSlip',
        id: 463,
        label: 'strips slip',
        min: 0,
        max: 1,
        step: 1,
        choices: ['by themselves', 'on the kick'],
        unit: '',
        help: 'When a strip under uneven strips goes to another place. By themselves, each one slips on its own time, about once a second and a half. On the kick, they stay still until a kick in the sound, and then more than half of them jump at once.',
      },
      {
        key: 'looseTint',
        id: 464,
        label: 'tinted strips',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How many of the strips come back in a wrong colour. A track that starts part of a colour cycle early or late has its hues turned by a quarter, a half or three quarters, and it keeps that tint for as long as it plays. At 1 every strip but the one at the pull centre is tinted.',
      },
      {
        key: 'looseOld',
        id: 448,
        label: 'old recording',
        min: 0,
        max: 1.2,
        step: 0.01,
        unit: 'x',
        help: 'How strongly the old recording plays under the new one. The brighter of the two wins at each point, and what comes out is recorded again, so moving light leaves copies of itself behind. Above 1 the copies pile up.',
      },
      {
        key: 'looseLap',
        id: 449,
        label: 'copy spacing',
        min: 1,
        max: 7,
        step: 1,
        unit: 'frames',
        help: 'How many frames apart the copies are.',
      },
      {
        key: 'looseSlipNs',
        id: 450,
        label: 'copy hue',
        min: 0,
        max: 1050,
        step: 70,
        unit: 'ns',
        help: 'How far each copy lands from the last. Every 70 ns turns its hue by a quarter of the colour wheel.',
      },
      {
        key: 'looseRoll',
        id: 451,
        label: 'old recording on',
        min: 0,
        max: 1,
        step: 1,
        choices: ['picture', 'picture and sync'],
        unit: '',
        help: 'What the old recording covers. Over the sync pulses as well, the set loses its hold and the picture rolls.',
      },
    ],
  },
  {
    name: 'Misfiring deck',
    place: 'Channel',
    sliders: [
      {
        key: 'misfireMode',
        id: 415,
        label: 'patch fires on',
        min: 0,
        max: 2,
        step: 1,
        choices: ['dropouts only', 'bright picture', 'dark picture'],
        unit: '',
        help: 'A deck patches a dropout by playing the line above from a delay line. This sets its detector wrong, so it fires on ordinary picture: on anything bright, or on anything dark. The last good line is held for as long as it stays tripped, so those areas fill with rippling old lines and the rest stays as it was.',
      },
      {
        key: 'misfireLevelIre',
        id: 416,
        label: 'patch level',
        min: 0,
        max: 110,
        step: 1,
        unit: 'IRE',
        help: 'The brightness the detector trips at. Set it just below the brightness of the background and the subject stays whole.',
      },
      {
        key: 'misfireNoiseIre',
        id: 417,
        label: 'patch noise',
        min: 0,
        max: 60,
        step: 1,
        unit: 'IRE',
        help: 'Noise on the detector. More of it lets new picture in more often, so the held lines break into shorter pieces and the edge of the area turns ragged.',
      },
      {
        key: 'misfireDashUs',
        id: 418,
        label: 'patch length',
        min: 0.1,
        max: 12,
        step: 0.1,
        unit: 'µs',
        help: 'How long the detector stays tripped once it fires. Short makes flecks, long makes streaks.',
      },
      {
        key: 'misfireWanderUs',
        id: 419,
        label: 'patch wander',
        min: 0,
        max: 12,
        step: 0.1,
        unit: 'µs',
        help: 'How far the tape and the delay line disagree about where a line starts. It bends the held lines into ripples and turns their colours. At 0 they hang straight down.',
      },
      {
        key: 'deckAfterMixer',
        id: 427,
        label: 'misfiring deck',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['before the mixer', 'after the mixer'],
        help: 'Where the deck that misfires sits. After the audio mixer, a surge of light from the mixer pushes the picture through the level that sets the deck off.',
      },
      {
        key: 'relockPull',
        id: 420,
        label: 'edge lock',
        min: 0,
        max: 1,
        step: 0.01,
        unit: 'x',
        help: 'A timebase corrector restarts each line at its sync pulse to steady the picture. This one takes the first edge in the picture for sync, so the lines tear along the outline of the subject. At 1 the outline is pulled into a straight line. The part of a line pushed off one side comes back on the other in the opposite colours.',
      },
      {
        key: 'relockLevelIre',
        id: 421,
        label: 'edge level',
        min: 0,
        max: 110,
        step: 1,
        unit: 'IRE',
        help: 'The brightness that counts as an edge.',
      },
      {
        key: 'relockNoiseIre',
        id: 422,
        label: 'edge noise',
        min: 0,
        max: 40,
        step: 0.5,
        unit: 'IRE',
        help: 'Noise on the corrector, which makes it pick a different edge from line to line.',
      },
    ],
  },
  {
    name: 'RF / Tuner',
    place: 'Channel',
    sliders: [
      {
        key: 'rfAdjacent',
        id: 87,
        label: 'adjacent channel',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How much of the next channel up the cable gets through the IF trap. The detector turns the neighbour's carriers into beats: their sound carrier lays a 1.5 MHz weave over everything, and their vision carrier's beat is modulated by their raster, so their blanking crosses as slanted dark bars and their vertical interval as the broad sweeping windshield-wiper band.",
      },
      {
        key: 'rfMistuneMHz',
        id: 88,
        label: 'fine tuning',
        min: -1,
        max: 4,
        step: 0.01,
        redline: [-1, 1],
        unit: 'MHz',
        help: "The fine-tuning knob pulled off channel. Positive moves the 4.5 MHz sound carrier out of its trap, so the detector multiplies it against the video: chroma comes back at 920 kHz as a coarse beat, and 920 kHz detail comes back at 3.58 MHz as rainbow crawl. Negative lifts the picture carrier off the IF's Nyquist slope while the upper sideband slides past the top edge of the passband, so detail softens until the colour killer cuts colour.",
      },
      {
        key: 'rfSnow',
        id: 89,
        label: 'weak signal (snow)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'IF noise into the envelope detector, the source of weak-signal snow. The picture rides a negative-modulation carrier, with sync at peak power and white at 12.5%, so the noise lands unevenly: whites boil first, blacks stay quiet longest, and sync goes last.',
      },
      {
        key: 'ingress',
        id: 90,
        label: 'CB ingress',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'A two-way radio getting into the cable through a cracked shield or corroded fitting. The carrier is unrelated to any NTSC frequency, so its beat draws a herringbone at no fixed angle. It arrives in transmissions, and the program audio stands in for the speech.',
      },
      {
        key: 'rfCochannel',
        id: 372,
        label: 'co-channel',
        min: 0,
        max: 10,
        step: 0.01,
        unit: 'x',
        help: "A second transmitter on the same channel, carrying input B's picture, at this strength against ours. The detector beats the two carriers into bars that drift through the picture, with the other picture showing through them. Past 1 its carrier is the stronger, and well past it the set locks to its sync and our station becomes the bars.",
      },
      {
        key: 'rfCochannelKHz',
        id: 373,
        label: 'co-channel offset',
        min: 0.05,
        max: 20,
        step: 0.01,
        unit: 'kHz',
        help: "How far the second transmitter's carrier sits off ours. The beat puts this many cycles per second into the picture, so 0.6 kHz is about 20 bars, and an offset near a multiple of the line rate, 15.7 kHz, tilts the bars into slants.",
      },
      {
        key: 'rfCochannelDriftKHz',
        id: 376,
        label: 'co-channel drift',
        min: 0,
        max: 8,
        step: 0.1,
        unit: 'kHz',
        help: "How far the second transmitter's carrier wanders off its offset. A cheap transmitter runs on a free-running oscillator that drifts as it warms, so the beat speeds up, stops, and runs the other way, and the bars race, stall and reverse.",
      },
    ],
  },
  // The program bus: the wire the mixed signal travels down, and what the
  // head-end and the copy-protection stamper did to it on the way. Filed with
  // the tape and the tuner because that is literally where they run — cable,
  // scrambling and macrovision are all the `channel` pass, downstream of mixB,
  // so drawn at the head of the chain they claimed to damage input A alone when
  // they damage the mix. The per-input versions of the same faults are the two
  // Feed groups, which really are ahead of the mixer.
  {
    name: 'Cable / Wiring',
    place: 'Channel',
    sliders: [
      {
        key: 'polarityFlip',
        id: 60,
        label: 'hard polarity (flips sync)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'A signal/ground swap at the connector: the whole composite waveform is negated, sync pulses included. The receiver has to find sync in what used to be peak white.',
      },
      {
        key: 'termination',
        id: 61,
        label: 'termination (-1 daisy, +1 open)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Composite video expects a single 75 Ω load. Negative is double-terminated, a monitor daisy-chained with its loop-through on, which halves the signal. Positive is unterminated, so the line reflects and the signal runs hot and rings.',
      },
      {
        key: 'chromaPinOnly',
        id: 62,
        label: 'S-video pin (-1 luma, +1 chroma)',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        // The positive half is a party trick, since it takes sync and luma
        // away entirely. The negative half is the fault people meet.
        help: "The deck's S-video lead in a composite input with one pin making poor contact. Above zero the luma pin is the poor one, and at +1 the receiver free-runs on a bare subcarrier with no luma and no sync. Below zero the chroma pin is the poor one, and at -1 the picture is black and white. The deck separates its chroma with a bandpass, or with colour-under up plays it back off the tape. Each source's own pin, in its feed's cable group, works the same way at the mixer's jack.",
      },
      {
        key: 'connectorGlitch',
        id: 63,
        label: 'loose connector',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How loose the plug is. Bands of lines lose contact, re-rolled every frame, the way a plug hanging on its own cable weight makes and breaks.',
      },
      {
        key: 'connectorMode',
        id: 64,
        label: 'bad contact',
        min: 0,
        max: 2,
        step: 1,
        unit: '',
        choices: ['pin', 'shield', 'both'],
        help: `Which contact of the plug is intermittent.

          - **pin**: the centre breaks the signal path, so those bands collapse to
          the input stage's noise floor, sync included, which is why they tear.
          - **shield**: the shell breaks the ground reference, so hum lands on the
          bad bands while the picture and its sync survive.
          - **both**: a wiggled plug, with the two faults on independent bands.`,
      },
      // Scrambling and macrovision were two more groups of two, sitting directly
      // below this one and running on the same pass over the same wire. Three
      // headers to reveal nine rows, none of which could be found without
      // opening all three — and 'Cable Scrambling' and 'Copy Protection' are the
      // same fact from the head-end's side and the stamper's.
      {
        key: 'scramble',
        id: 65,
        label: 'sync suppression',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How hard the head-end suppresses sync on a premium channel. The scrambler lowers the carrier during each sync pulse, which lifts the detected tip toward blanking, so a set without a decoder box finds a shallow tip or none. Under about half depth the AGC washes the picture out bright; past that the line oscillator free-runs. The gated systems spare the broad field pulses, so the frame shears instead of tumbling. On the carrier systems full depth is 10 dB. Full sine depth is 6.5 dB.',
      },
      {
        key: 'scrambleMode',
        id: 66,
        label: 'system',
        min: 0,
        max: 8,
        step: 1,
        unit: '',
        choices: [
          'gated',
          'alternate',
          'ssavi',
          'carrier',
          'tri-mode',
          'sine',
          'keyed ssavi',
          'oak sigma',
          'videocipher',
        ],
        help: "Which scrambling system. Gated lifts every sync tip, so the line oscillator free-runs, and alternate lifts every other. SSAVI is Zenith's: suppression plus an inverted picture, and keyed SSAVI switches its four modes on a random schedule. Carrier is Jerrold's RF gate: the carrier drops up to 10 dB through each line's blanking, so a grey bar wanders down the picture and the weak burst floods the colour. Tri-mode steps that gate between clear, 6 dB and 10 dB. Sine multiplies the carrier by a line-rate sine. Oak Sigma and VideoCipher II send data where the sync was.",
      },
      {
        key: 'decoderDb',
        id: 331,
        label: 'decoder box',
        min: 0,
        max: 12,
        step: 0.5,
        unit: 'dB',
        help: "A descrambler box between the cable and the set, for the carrier and tri-mode systems. It reads the head-end's key off the sound carrier and raises the carrier inside the gate by as many dB as each field was cut, up to this rating. A 6 dB box on a tri-mode channel restores the clear and 6 dB fields and leaves 4 dB on the 10 dB fields, so the picture holds and then tears on those steps. Under snow the box misses some lines' pulses, and their blanking comes through scrambled as light grey streaks.",
      },
      {
        key: 'decoderSkewUs',
        id: 363,
        label: 'box timing',
        min: -6,
        max: 6,
        step: 0.1,
        unit: 'µs',
        help: "How late the decoder box opens its gate against the head-end's. A box out of alignment restores the carrier over the wrong 13 µs: part of the sync tip stays suppressed, and the strip of picture the gate overruns is raised by the same dB, which drives it far below black. The set takes that strip for sync, so the line start follows the picture's content at the edge, and the AGC turns the gain down to the strip's depth. Negative opens the gate early, over the right edge of the line before.",
      },
      {
        key: 'decoderInvert',
        id: 374,
        label: 'box inverter',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: "The decoder box's video inverter, for the SSAVI systems. Switched on, it turns the picture back over on the fields the head-end sent as a negative: every field on SSAVI, and on keyed SSAVI the fields the key marks. It acts only while the box hears the key. On a system that sends the picture upright it turns every field into a negative.",
      },
      {
        key: 'decoderKeyKHz',
        id: 375,
        label: 'key receiver tuning',
        min: -400,
        max: 400,
        step: 5,
        unit: 'kHz',
        help: "How far the decoder box's key receiver is tuned off the sound carrier, which carries the key. Within 40 kHz the box hears every pulse. Further off it misses a growing share of the pulses that open its gate, and those lines come through scrambled, and it misses the packets that name each field's mode. Past 200 kHz it hears nothing.",
      },
      {
        key: 'macrovision',
        id: 67,
        label: 'agc pulses (macrovision)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "Macrovision's AGC poisoning, stamped on vertical-interval lines 12-19, exactly the window this receiver averages its sync depth over. A pulse parked on the back porch makes the measured depth balloon, so with agc up the set crushes gain on a signal that was never hot.",
      },
      {
        key: 'mvStripeDeg',
        id: 68,
        label: 'colorstripe',
        min: 0,
        max: 180,
        step: 1,
        unit: 'deg',
        // A trim on the row above: colourstripe is the second half of macrovision
        // and does nothing without it.
        help: "The colorstripe half: bursts on moving bands of lines are rotated off the house phase by this much. The decoder corrects each line's hue by the burst it just gated, so the poisoned bands come out rotated the other way and hue banding crawls down the frame.",
      },
    ],
  },
  {
    // Both halves of what makes a VHS look like VHS rather than like a weak
    // broadcast: the colour-under conversion, and the head failing to follow the
    // track it recorded. They were two four-row groups in a row, and 'VHS Chroma'
    // / 'VHS Tracking' are the same deck.
    name: 'VHS colour & tracking',
    place: 'Channel',
    sliders: [
      {
        key: 'colorUnderMix',
        id: 96,
        label: 'color-under',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "VHS cannot record 3.58 MHz colour, so it heterodynes chroma down to 629 kHz, records it under the luma and converts it back on playback. That path collapses colour bandwidth to a fraction of luma's.",
      },
      {
        key: 'chromaNoiseIre',
        id: 97,
        label: 'chroma noise',
        min: 0,
        max: 120,
        step: 0.1,
        redline: [0, 30],
        unit: 'IRE',
        help: "Noise on the colour-under carrier, before it is converted back up. The 629 kHz carrier gets a fraction of the luma FM's headroom, which is why VHS colour is blotchy while its luma is merely grainy. Needs colour-under raised.",
      },
      {
        key: 'underJitterDeg',
        id: 98,
        label: 'phase jitter',
        min: 0,
        max: 180,
        step: 0.1,
        redline: [0, 25],
        unit: 'deg/line',
        // Both of this group's gated controls fold: each shapes the character of
        // an effect the row above it turns on (phase jitter rides colour-under,
        // band position rides tracking error), which is exactly what the tier is
        // for. Takes the merged group from eight rows on show to six.
        help: 'Per-line phase error in that down/up conversion, so hue wanders line to line and the picture picks up a coloured venetian-blind texture. Needs colour-under raised.',
      },
      {
        key: 'ycDelayNs',
        id: 105,
        label: 'Y/C delay',
        min: -3360,
        max: 3360,
        step: 70,
        redline: [-840, 840],
        unit: 'ns',
        help: "The chroma path through a deck or proc amp runs its own filters and delay lines, and mistrimmed against the luma path the colour arrives late or early, bleeding off its edges. The burst travels the same path, so hue holds. Past a few hundred nanoseconds the burst also slides out of the set's burst gate, so the colour amplifier turns saturation up, and near 2 µs the colour killer cuts the colour. Steps are whole samples, about 70 ns.",
      },
      {
        key: 'trackAmt',
        id: 226,
        label: 'tracking error',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The head is not following the recorded track. It reads partly off-track, so a band of noise appears where the signal is weakest.',
      },
      {
        key: 'trackPos',
        id: 227,
        label: 'band position',
        min: 0,
        max: 1,
        step: 0.005,
        unit: '',
        help: "Where that mistracked band sits vertically, 0 top to 1 bottom. With the servo hunting, it is where the servo is trying to sit. This is the deck's tracking control, so with the on-screen display up, turning it puts up TRACKING and a bar with a marker at the setting. A modulation routing moves the band as the tape stretching would, and the display ignores it. In pause and slow motion the same control is the deck's slow tracking, and turning it slides the noise bar up and down the picture.",
      },
      {
        key: 'trackHunt',
        id: 228,
        label: 'servo hunt',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The deck's auto-tracking servo searching for the track instead of holding it. It reads the RF envelope and steps until the envelope peaks, with less damping the higher this goes, so every correction overshoots and rings. A scene change, exiting shuttle or a thump through the cabinet knocks it off the peak.",
      },
      {
        key: 'trackKick',
        id: 229,
        label: 'servo kick',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How hard each of those events unseats the servo. Needs servo hunt above 0.',
      },
      {
        key: 'headClog',
        id: 104,
        label: 'head clog',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Oxide packed into the gap of one of the two spinning heads, so that head reads weak or nothing. The heads take turns, one sweep each, so picture and snow alternate at field rate: a hard 30 Hz flicker.',
      },
      {
        key: 'shuttleX',
        id: 230,
        label: 'shuttle (1 = play)',
        min: -32,
        max: 32,
        step: 0.05,
        // Bipolar, so pause is mid-track and review and cue are the two
        // directions out of it. Linear, this row put play at 51.5% of the
        // travel and the whole watchable range — 0 to 2 — inside 3% of it.
        curve: 'shuttle',
        redline: [-8, 8],
        unit: 'x',
        help: `Tape speed as a multiple of play: cue past 1, pause at 0, review
          negative. Source A's clip follows, up to 16x, and stops on review.

          Off play speed each head sweep crosses several tracks and the RF
          nulls at each crossing: one tall noise bar at a pause, many thin ones
          in search. Each strip between bars has its own timing and hue.

          In slow motion the capstan pulses the tape on a frame at a time, and
          the bar jumps at every step. With B summed dirty, all of it acts on A
          alone, ahead of the mixer.`,
      },
    ],
  },
  {
    name: 'One-line colour loop',
    place: 'Channel',
    sliders: [
      {
        key: 'lineLoopGain',
        id: 400,
        label: 'line loop gain',
        min: 0,
        max: 1.2,
        step: 0.005,
        redline: [0, 1.05],
        unit: 'x',
        help: "A deck smooths its colour by adding each line to the one before it, which it keeps in a glass delay line. This patches the adder's output back into the glass, so colour runs down the picture from wherever it starts. At 0 the loop is out. Near 1 it reaches the bottom of the picture, and past 1 the loop fills up with colour by itself.",
      },
      {
        key: 'lineLoopFeed',
        id: 401,
        label: 'line loop feed',
        min: 0,
        max: 1,
        step: 0.01,
        unit: 'x',
        help: "How much of the picture's own colour goes into the loop on each line. Low, the colour takes many lines to change, so it runs a long way before the next object takes over. High, objects keep more of their own colour.",
      },
      {
        key: 'lineLoopDelayNs',
        id: 402,
        label: 'line loop delay',
        min: -600,
        max: 600,
        step: 0.1,
        curve: 'zero',
        redline: [-20, 20],
        unit: 'ns',
        help: 'How far the delay is from exactly one line. Colour hue is timing, so 1 ns turns the hue 1.3° on every line, and a few ns bands the picture in different hues. Large settings also step the colour sideways: at 279 ns the hue holds still and the colour runs down at a slant.',
      },
      {
        key: 'lineLoopDriftNs',
        id: 403,
        label: 'line loop drift',
        min: 0,
        max: 20,
        step: 0.1,
        redline: [0, 6],
        unit: 'ns',
        help: 'How far the delay wanders by itself, down the picture and over time. A nanosecond or two is enough to keep the hues moving.',
      },
    ],
  },
  {
    name: 'Timebase',
    place: 'Channel',
    sliders: [
      {
        key: 'tbJitterNs',
        id: 110,
        label: 'flutter',
        min: 0,
        max: 4000,
        step: 5,
        redline: [0, 800],
        unit: 'ns',
        help: 'Fast timebase error from capstan flutter: each line starts a slightly different moment late, so edges shimmer. This is a signal-domain fault, so the burst moves with it and hue wobbles too.',
      },
      {
        key: 'tbWowNs',
        id: 111,
        label: 'wow',
        min: 0,
        max: 10000,
        step: 10,
        redline: [0, 2000],
        unit: 'ns',
        help: 'Slow timebase error from tape or capstan wow. Flutter shakes line to line; wow drifts over many lines, so whole regions lean and breathe sideways together.',
      },
      {
        key: 'tbStickNs',
        id: 112,
        label: 'sticky shed',
        min: 0,
        max: 15000,
        step: 10,
        redline: [0, 3000],
        unit: 'ns',
        help: 'Binder hydrolysis making the tape grab the head drum. Tension builds until the patch breaks free, snaps forward and re-sticks: a relaxation oscillator, chaotic rather than periodic, and the mechanism behind squealing tapes.',
      },
      {
        key: 'headSwitchShiftUs',
        id: 103,
        label: 'head switch',
        min: -30,
        max: 30,
        step: 0.05,
        redline: [-3, 3],
        unit: 'µs',
        help: 'A helical-scan VCR swaps between two heads a few lines before the bottom of the picture, and the two do not agree on timing: the torn hook at the bottom of every VHS frame.',
      },
      {
        key: 'headSwitchNoise',
        id: 102,
        label: 'switch noise',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How much noise hash fills the few lines during the head switch, before the servo settles on the new head. Usually hidden under the overscan.',
      },
    ],
  },
  {
    // A deck draws its own on-screen display into its output, so the word is
    // filed with the tape and not with the set.
    name: 'Deck display (OSD)',
    place: 'Channel',
    sliders: [
      {
        key: 'osd',
        id: 295,
        label: 'on-screen display',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: `The word a deck keys over its picture when the transport moves:
          PLAY, PAUSE, SLOW, and CUE or REV in picture search. The value is the
          letters' brightness, and 0 turns the display off.

          The deck times each line of letters from the sync on the tape, so the
          letters wobble with the picture and go ragged where that sync is
          noisy. The tracking bars stay out of them.

          Switching it on is the PLAY button going down, so it also unseats the
          tracking servo. Servo hunt above 0 lets the band sweep and settle.`,
      },
      {
        key: 'osdHoldS',
        id: 296,
        label: 'display hold',
        min: 0.5,
        max: 30,
        step: 0.5,
        unit: 's',
        help: 'How long PLAY stays up after the transport last moved, and how long TRACKING and its bar stay up after the band position last moved. PAUSE, SLOW, CUE and REV stay up for as long as the deck is in them.',
      },
      {
        key: 'osdEdge',
        id: 306,
        label: 'outline',
        min: 0,
        max: 2,
        step: 1,
        unit: '',
        choices: ['none', 'border', 'shadow'],
        help: 'A black edge the character chip draws to keep the letters legible over a bright picture: a border one dot wide all round, or a shadow one dot below and to the right.',
      },
      {
        key: 'osdCounter',
        id: 368,
        label: 'tape counter',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: 'The tape counter under the word, in hours, minutes and seconds from the start of the take. The deck counts the pulses on the tape, so the counter runs fast in search, backwards in review, and stops in pause.',
      },
      {
        key: 'osdBlueS',
        id: 304,
        label: 'blue background',
        min: 0,
        max: 10,
        step: 0.5,
        unit: 's',
        help: "How long the deck outputs a flat blue field before the picture comes in, counted from when the word appears. A deck with no lock on its tape mutes to blue from its own sync generator, so the blue holds steady and the set has to lock again when the tape's picture comes in. 0 leaves the picture up throughout.",
      },
      {
        key: 'osdX',
        id: 297,
        label: 'display x',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The word's left edge across the picture, counted from the line's sync.",
      },
      {
        key: 'osdY',
        id: 298,
        label: 'display y',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The word's top edge down the picture. Decks put it at the top or the bottom.",
      },
      {
        key: 'osdSize',
        id: 367,
        label: 'display size',
        min: 1,
        max: 3,
        step: 1,
        unit: 'x',
        help: 'How much the character chip enlarges each dot. At 1 x a dot is one line of each field tall and one tick of its 5.5 MHz dot clock wide. The chip enlarges only by whole numbers.',
      },
    ],
  },
  {
    name: 'Audio mixer',
    place: 'Channel',
    sliders: [
      {
        key: 'deskOn',
        id: 392,
        label: 'audio mixer',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['out', 'in'],
        help: 'Patches the picture through a small audio mixer on its way to the set. The mixer is built for 20 kHz and video needs 4 MHz, so detail blurs to the right and the sync pulses arrive late and rounded. It also blocks DC, so an ordinary set shows it dark. Set the sync slicer to `AC`, turn the color killer to 0 and turn chroma gain up to see the colour it lets through.',
      },
      {
        key: 'deskQuality',
        id: 393,
        label: 'mixer quality',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How good the mixer's amplifiers are: how high they reach, how fast they can move and how far they swing. A small Behringer is about 0.4. Lower down, sync arrives so late that the set takes its colour reference from the left edge of the picture, and the hues change with whatever is there.",
      },
      {
        key: 'deskGain',
        id: 394,
        label: 'mixer gain',
        min: 1,
        max: 50,
        step: 0.1,
        unit: 'x',
        help: 'The gain knob on the channel, with the output fader turned down to match. An op-amp has a fixed product of gain and bandwidth, so turning this up blurs the picture further, and past the supply rails it clips.',
      },
      {
        key: 'deskBassDb',
        id: 423,
        label: 'mixer bass',
        min: -15,
        max: 24,
        step: 0.5,
        redline: [-15, 15],
        unit: 'dB',
        help: 'The bass knob, a shelf at 80 Hz. A field of video takes a sixtieth of a second, so bass is the brightness of whole areas of the screen: turned up, bright areas flood the lines below them and kicks on the next channel land as bands of light. Use the `fixed` or `peak` sync slicer, because the `AC` one takes the light back out line by line.',
      },
      {
        key: 'deskBoom',
        id: 424,
        label: 'bass feedback',
        min: 0,
        max: 3,
        step: 0.01,
        redline: [0, 1.6],
        unit: '',
        help: "The mixer's output patched back into its input the right way up. With the bass up, light builds on itself until the mixer runs out of supply, then drains away. Just under 1 a kick or a bright shape sets off a surge that dies down. From 1 up it surges on its own.",
      },
      {
        key: 'deskBoomHz',
        id: 425,
        label: 'surge rate',
        min: 0.1,
        max: 3,
        step: 0.05,
        unit: 'Hz',
        help: 'How often the bass feedback surges, set by the coupling capacitor in the patch. A surge that hits the supply rails takes longer.',
      },
      {
        key: 'deskDry',
        id: 426,
        label: 'picture past the mixer',
        min: 0,
        max: 1,
        step: 0.01,
        unit: 'x',
        help: 'A Y lead ahead of the mixer. The picture goes straight to the set and what comes out of the mixer is added to it, so the detail and the sync stay sharp under the light. Turn the mixer output down to match.',
      },
      {
        key: 'deskHowl',
        id: 395,
        label: 'mixer feedback',
        min: 0,
        max: 1.2,
        step: 0.01,
        redline: [0, 0.6],
        unit: '',
        help: "The mixer's output patched back into its input upside down. Every edge rings, so ripples run off the shapes in the picture and follow their outlines. Past about 0.6 the ringing reaches the sync pulses and the set loses its lock. At 1 the mixer howls on its own.",
      },
      {
        key: 'deskAudioV',
        id: 396,
        label: 'sound on next channel',
        min: 0,
        max: 5,
        step: 0.01,
        redline: [0, 1],
        unit: 'V',
        help: 'The sound you picked at ♪, mixed in on the channel beside the picture. It moves the whole signal up and down, so the set loses the sync pulses on every kick: the picture shears, changes hue and pulls itself back.',
      },
      {
        key: 'deskLeakPct',
        id: 397,
        label: 'mixer colour leak',
        min: 0,
        max: 20,
        step: 0.1,
        unit: '%',
        help: 'How much of the top of the signal gets from the input wiring to the output without going through the amplifiers. The colour subcarrier only crosses the mixer this way, burst included. At 0 the picture is black and white.',
      },
      {
        key: 'deskSend',
        id: 398,
        label: 'pedal send',
        min: 0,
        max: 1.2,
        step: 0.01,
        redline: [0, 0.85],
        unit: 'x',
        help: 'A guitar delay pedal on the auxiliary send, with its output returned to the mixer. Each repeat is a blurred copy of the picture and goes round again at this strength. The pedal carries no colour.',
      },
      {
        key: 'deskEchoLines',
        id: 399,
        label: 'pedal delay',
        min: -120,
        max: 120,
        step: 0.01,
        unit: 'lines',
        help: "How far down the next frame each repeat lands. At 0 the pedal's delay is exactly one frame and the repeats pile up in place. A whole number of lines keeps their sync pulses on top of the picture's. A fraction puts them beside it, and the set pulls sideways.",
      },
      {
        key: 'deskPedalFlip',
        id: 414,
        label: 'pedal phase',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['normal', 'upside down'],
        help: 'The phase switch on the pedal. Upside down, the first repeat comes back as a negative, the next as a positive, and so on. The repeats eat into the sync pulses, so a strong send makes the picture buckle.',
      },
      {
        key: 'deskPedalSpeed',
        id: 410,
        label: 'pedal speed',
        min: -2,
        max: 2,
        step: 0.001,
        unit: 'x',
        help: 'How fast the pedal plays back what it holds, the way a pitch shifter or a reverse delay does. At 1 it plays as recorded. At 2 it is an octave up, so two copies of the picture sit side by side with the black of their blanking between them. At -1 it plays backwards, and with a chunk of 2 lines each repeat is a mirror image.',
      },
      {
        key: 'deskPedalChunk',
        id: 411,
        label: 'pedal chunk',
        min: 2,
        max: 525,
        step: 1,
        unit: 'lines',
        help: 'How much the pedal plays at its own speed before it jumps back into step. Played backwards, 2 lines mirrors the picture left to right, and longer chunks also turn it upside down in bands a quarter of this height.',
      },
      {
        key: 'deskPedalKHz',
        id: 412,
        label: 'pedal bandwidth',
        min: 20,
        max: 2000,
        step: 10,
        unit: 'kHz',
        help: 'How much detail the pedal carries. A guitar pedal opened up as far as it goes is about 90, which leaves soft blobs. Near 1000 the repeats are recognisable pictures.',
      },
      {
        key: 'deskFader',
        id: 413,
        label: 'mixer output',
        min: 0,
        max: 3,
        step: 0.01,
        redline: [0.3, 2],
        unit: 'x',
        help: 'The output fader. Turn it down when the repeats pile up to white. The colour leak goes round the fader, so turning down also makes the colours stronger against the picture.',
      },
    ],
  },
  {
    name: 'Tripped switch',
    place: 'Channel',
    sliders: [
      {
        key: 'tripOn',
        id: 452,
        label: 'tripped switch',
        min: 0,
        max: 1,
        step: 1,
        choices: ['out', 'in'],
        unit: '',
        help: 'Patches in a switch that is meant to count sync pulses. Its other input is its own output from a moment ago.',
      },
      {
        key: 'tripReachIre',
        id: 453,
        label: 'trip reach',
        min: 0,
        max: 130,
        step: 1,
        unit: 'IRE',
        help: 'How far down into the picture the detector reaches. At 30 only white throws the switch, and at 85 anything lighter than a dark grey does. Each edge it finds throws the switch over or back, so the outlines of the subject nest inside each other like wires. At 0 the switch rests.',
      },
      {
        key: 'tripNoiseIre',
        id: 454,
        label: 'trip noise',
        min: 0,
        max: 30,
        step: 0.5,
        unit: 'IRE',
        help: 'Noise on the detector. A little frays the outlines, and a lot breaks flat areas into dashes.',
      },
      {
        key: 'tripLap',
        id: 455,
        label: 'wire delay',
        min: 1,
        max: 7,
        step: 1,
        unit: 'frames',
        help: 'How old the output on the other input is. At 1 the wires fill in at once, and a longer delay leaves a wire for each place a moving subject has been. Each step swaps the wires between the picture’s own colours and the opposite ones.',
      },
      {
        key: 'tripLines',
        id: 456,
        label: 'wire drop',
        min: -6,
        max: 6,
        step: 1,
        unit: 'lines',
        help: 'How far down each wire lands from the last. Each line swaps the wires between the picture’s own colours and the opposite ones.',
      },
      {
        key: 'tripSlipNs',
        id: 457,
        label: 'wire spacing',
        min: -2240,
        max: 2240,
        step: 280,
        unit: 'ns',
        help: 'How far along each wire lands from the last. It moves by whole cycles of the colour signal, so the spacing leaves the hues alone.',
      },
      {
        key: 'tripSelf',
        id: 458,
        label: 'hears itself',
        min: 0,
        max: 1,
        step: 0.01,
        unit: 'x',
        help: 'How much of its own output the detector hears. Near 1 the edges it makes throw it again, and over about a second the wires fill in like marbled paper.',
      },
    ],
  },
  {
    name: 'Satellite dish',
    place: 'Channel',
    sliders: [
      {
        key: 'dishOn',
        id: 405,
        label: 'satellite dish',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['out', 'in'],
        help: 'Sends the whole signal over a satellite link on its way to the set. The link is FM, so each level in the picture is a frequency, and the receiver starts out tuned a little to one side.',
      },
      {
        key: 'dishOffMHz',
        id: 406,
        label: 'dish tuning',
        min: -6,
        max: 6,
        step: 0.01,
        unit: 'MHz',
        help: 'How far the receiver is tuned off the satellite. Above 0 it loses the frequencies that carry the brightest parts of the picture, and they tear out into black holes and streaks. Below 0 it loses the darkest parts and then the sync pulses, and the picture rolls.',
      },
      {
        key: 'dishDevMHz',
        id: 407,
        label: 'dish deviation',
        min: 2,
        max: 12,
        step: 0.1,
        unit: 'MHz',
        help: "How far the picture swings the satellite's frequency. A wide swing runs past the edges of the receiver's filter, so more of the picture breaks up.",
      },
      {
        key: 'dishWidthMHz',
        id: 408,
        label: 'receiver width',
        min: 3,
        max: 18,
        step: 0.1,
        unit: 'MHz',
        help: 'The band of frequencies the receiver lets through. Narrow it and saturated colour and sharp edges break up along with the brightest and darkest parts.',
      },
      {
        key: 'dishSnow',
        id: 409,
        label: 'dish noise',
        min: 0,
        max: 2,
        step: 0.01,
        redline: [0, 1],
        unit: '',
        help: 'Noise against the strength of the satellite. A little of it only shows where the tuning has already lost the picture. Near 1 it breaks through everywhere as coloured dashes, and at 2 only a shadow of the picture is left.',
      },
    ],
  },
  {
    name: 'Enhancer (bent)',
    place: 'Channel',
    sliders: [
      {
        key: 'enhClampUs',
        id: 70,
        label: 'clamp gate',
        min: -60,
        max: 600,
        step: 0.1,
        redline: [-8, 50],
        unit: 'µs',
        help: "How far the box's DC-restoration gate has slid off the back porch. A clamp pins one sample per line to blanking and the rest of the line rides on that, so dragged into active video the black level bounces line to line with the picture. Negative puts the gate on the sync tip, lifting the whole line.",
      },
      {
        key: 'enhDroopUs',
        id: 71,
        label: 'clamp droop',
        min: 0,
        max: 2000,
        step: 1,
        redline: [0, 400],
        unit: 'µs',
        help: 'Time constant of the coupling capacitor between the gates. Short enough and the level sags back toward blanking within the line, so bright content drags a dark streak to the right edge. Vertical edges are untouched.',
      },
      {
        key: 'enhPeakMHz',
        id: 72,
        label: 'detail freq (0 off)',
        min: 0,
        max: 5,
        step: 0.05,
        unit: 'MHz',
        help: 'Centre of the peaking stage the detail knob drives. A composite box has no Y/C split, so one knob does two jobs: down around 1-2 MHz it rings on picture detail and lays bars behind every edge, up at 3.58 it boosts the subcarrier.',
      },
      {
        key: 'enhPeakQ',
        id: 73,
        label: 'detail regen (0.75+ howls)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How much of the peaking stage's output the bend feeds back into it. Low is ordinary edge overshoot; approaching 0.75 the ring lasts most of a line. Past it the stage is regenerative: the sync pulse at the head of every line excites it until it hits the rails.",
      },
      {
        key: 'enhPeakBoost',
        id: 74,
        label: 'detail boost',
        min: 0,
        max: 16,
        step: 0.02,
        redline: [0, 4],
        unit: 'x',
        help: 'How much of the peaking stage is mixed back into the video. With the regen low it is a sharpness control; past unity it is how loud the howl is.',
      },
      {
        key: 'enhScrapeMHz',
        id: 377,
        label: 'detail coil scrape',
        min: 0,
        max: 1,
        step: 0.01,
        unit: 'MHz',
        help: "A screwdriver scraping across the detail coil's turns. It shorts more turns and then fewer, so the resonator's tuning wanders this far either side of the detail frequency, and a howl near the subcarrier sweeps its colours through the hues.",
      },
      {
        key: 'enhLoopGain',
        id: 332,
        label: 'loop feedback',
        min: 0,
        max: 1.5,
        step: 0.01,
        unit: 'x',
        help: "A jumper from the box's output back to its first stage, around both amplifiers. Two inverting stages make it positive feedback. Low, every edge drags a tail of its own polarity to the right. Near 1 the pair latches: the picture snaps to black or white wherever it crosses the threshold and holds there until the coupling capacitor lets go. Past 1 it oscillates on its own, and the picture sets where the bars fall.",
      },
      {
        key: 'enhLoopUs',
        id: 333,
        label: 'loop coupling',
        min: 0.2,
        max: 30,
        step: 0.1,
        unit: 'µs',
        help: 'Time constant of the capacitor in the feedback path. It sets how long a latched level holds before the loop lets go: short gives fine, busy slabs and long gives broad ones that run most of the way across the picture.',
      },
      {
        key: 'enhSync',
        id: 75,
        label: 'sync regen',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The stabilizer half of the box: a sync separator slices the signal and stamps a clean 4.7 µs pulse at every crossing it finds. This is how much of that pulse train reaches the output.',
      },
      {
        key: 'enhSliceIre',
        id: 76,
        label: 'sync slice',
        min: -40,
        max: 60,
        step: 0.5,
        unit: 'IRE',
        help: 'The level the separator calls sync, in IRE. Blanking is 0 and the real tip is -40, so anything under about -10 only finds real pulses. Raise it into picture territory and dark content produces pulses of its own, so the picture content supplies a line rate to the set. It slices a lowpassed copy, so only sustained dark areas trip it.',
      },
    ],
  },
  {
    name: 'Sync',
    place: 'Receiver',
    sliders: [
      {
        key: 'hHold',
        id: 34,
        label: 'horizontal hold',
        min: 0.02,
        max: 2,
        step: 0.01,
        redline: [0.02, 0.8],
        unit: '',
        help: "How hard the receiver's horizontal PLL pulls toward each sync pulse it finds. Low is a loose flywheel that ignores noise but drifts and skews; high snaps to every edge including the false ones. The PLL works in the sync domain, so the burst gate moves with it.",
      },
      {
        key: 'syncSlicer',
        id: 316,
        label: 'sync slicer',
        min: 0,
        max: 2,
        step: 1,
        unit: '',
        choices: ['fixed', 'peak', 'AC'],
        help: "How the separator decides where sync is. Fixed slices at -20 IRE, so a pulse a scrambler has lifted above that level is never found. Peak slices halfway to the deepest level on each line: it finds a lifted pulse and locks, and the AGC turns the gain up to chase it. AC passes whatever is deepest on the line to a phase comparator, so on a scrambled channel the picture's shadows pull the line oscillator and the picture tears along them. Its AGC and black clamp are keyed off the flyback, so on an unlocked line they read picture.",
      },
      {
        key: 'vHold',
        id: 35,
        label: 'vertical hold',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "How much authority the incoming vertical sync has over the receiver's own field oscillator. At 1 the picture locks solid; as it falls the set's own oscillator takes over and the frame rolls.",
      },
      {
        key: 'vFreqHz',
        id: 36,
        label: 'vertical osc (60 = locked)',
        min: 10,
        max: 180,
        step: 0.05,
        redline: [50, 70],
        unit: 'Hz',
        vernier: { span: 4 },
        help: "The free-running frequency of the receiver's vertical oscillator. At 60 Hz it agrees with the signal; detuned, the frame rolls at the difference. It has an effect only once vertical hold is loose. With no field sync to trigger it at all, the oscillator also runs about 1.4 Hz slow, the margin a set builds in so a trigger can always fire it early, and this detune adds to that.",
      },
      {
        key: 'syncBendUs',
        id: 37,
        label: 'retrace flag',
        min: 0,
        max: 60,
        step: 0.05,
        redline: [0, 12],
        unit: 'µs',
        help: 'A kick to the horizontal PLL at the vertical seam, where the equalizing pulses upset it. The first few lines start late and settle back over the next dozen: the flagging top edge.',
      },
      {
        key: 'hDetuneHz',
        id: 45,
        label: 'horizontal osc detune',
        min: -3000,
        max: 3000,
        step: 1,
        curve: 'zero',
        redline: [-500, 500],
        unit: 'Hz',
        help: "Free-run drift of the receiver's horizontal oscillator away from 15.734 kHz. The PLL keeps pulling it back, so the picture leans into a skew; past the pull-in range it shears into bars.",
      },
    ],
  },
  {
    // The one group here that is not a setting on the rig: it is a hand on it.
    // Every other control says what the set is like; these five say what
    // somebody is repeatedly doing to it, which is why the rate is the first
    // row and 0 means the hand is off the board.
    name: 'Short circuit',
    place: 'Receiver',
    sliders: [
      {
        key: 'clipHz',
        id: 46,
        label: 'contacts',
        min: 0,
        max: 12,
        step: 0.1,
        redline: [0, 6],
        unit: '/s',
        help: 'How often the metal touches the board, per second. The gaps are drawn at random rather than counted off a clock, so two land together and then nothing happens for a second.',
      },
      {
        key: 'clipPoint',
        id: 47,
        label: 'contact point',
        min: 0,
        max: 4,
        step: 1,
        unit: '',
        choices: [
          'sync separator',
          'vertical oscillator',
          'EHT / beam supply',
          'chroma demodulator',
          'video output stage',
        ],
        help: 'Which point inside the set is shorted to ground, and which domain it damages. **sync separator** removes where the line starts, so the picture tears and takes hue with it. **vertical oscillator** collapses the scan toward a band and lets it spring back, decoded correctly throughout. **EHT / beam supply** droops the high-tension rail, so the raster swells and the limiter pulls the drive down late. **chroma demodulator** shorts the reference network, so hue shears without the picture moving. **video output stage** runs the guns out of headroom.',
      },
      {
        key: 'clipBite',
        id: 48,
        label: 'bite',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How far the short goes while the metal is down: a fingertip on a pin, or a wire from ground pressed onto it. The controls the point names travel this far from wherever they rest.',
      },
      {
        key: 'clipDwellMs',
        id: 49,
        label: 'dwell',
        min: 8,
        max: 800,
        step: 4,
        redline: [8, 250],
        unit: 'ms',
        help: 'How long one contact lasts. The receiver sets how fast the damage appears and clears: a bite takes two or three frames to show and five or six to clear, because the flywheel has to find sync again. Under about 40 ms the contact is gone before the picture has reacted.',
      },
      {
        key: 'clipChatter',
        id: 50,
        label: 'chatter',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How much the contact breaks up while it is down. Bare metal on a pin bounces and scrapes, and each break takes the contact off entirely. The set takes five or six frames to let go of a short, so a single bounce dips the damage rather than cancelling it.',
      },
    ],
  },
  {
    // Not 'Audio': the stage this hangs off is the sound arriving, and a group
    // of the same name inside it stacked two headers saying one word. These are
    // the routings — where that sound is patched into the receiver.
    name: 'Audio routings',
    place: 'audio',
    sliders: [
      {
        key: 'audioRoll',
        id: 57,
        label: 'bass → vertical hold',
        min: 0,
        max: 32,
        step: 0.05,
        redline: [0, 8],
        unit: 'Hz',
        help: 'Bass energy detunes the vertical oscillator, which moves the field rate, so kick drums push the frame vertically and it settles back.',
      },
      {
        key: 'audioTear',
        id: 58,
        label: 'level → horizontal hold',
        min: -3000,
        max: 3000,
        step: 1,
        curve: 'zero',
        redline: [-400, 400],
        unit: 'Hz',
        help: 'Overall audio level pulls the horizontal oscillator off frequency, so loud passages skew and tear the picture sideways. Negative leans the tear the other way.',
      },
      {
        key: 'audioSagUs',
        id: 56,
        label: 'bass → HV sag',
        min: 0,
        max: 160,
        step: 0.5,
        redline: [0, 40],
        unit: 'µs',
        help: 'Bass loads the high-voltage supply as if the beam were drawing current, so the scan collapses on each hit and springs back. Needs supply ring (in Deflection) above zero.',
      },
      {
        key: 'audioBendUs',
        id: 52,
        label: 'waveform into deflection',
        min: -80,
        max: 80,
        step: 0.1,
        curve: 'zero',
        redline: [-20, 20],
        unit: 'µs',
        help: 'The audio waveform patched into the horizontal deflection, one sample per scan line. This patch works in the deflection domain, so hue stays put while the geometry bends.',
      },
      {
        key: 'audioLoad',
        id: 53,
        label: 'audio into HV tank',
        min: 0,
        max: 12,
        step: 0.01,
        redline: [0, 3],
        unit: '',
        help: 'Drives the audio into the high-voltage tank alongside the beam current, so the supply rings with the music instead of just sagging. Needs bass → HV sag above zero.',
      },
      {
        key: 'audioIre',
        id: 54,
        label: 'audio into video in',
        min: 0,
        max: 150,
        step: 0.5,
        redline: [0, 60],
        unit: 'IRE',
        help: 'The audio patched straight into the video input, in IRE. Loud passages land on the sync tips and the burst as well as the picture: the result of plugging audio into a video input.',
      },
      {
        key: 'audioHueDeg',
        id: 55,
        label: 'waveform into hue',
        min: -180,
        max: 180,
        step: 1,
        unit: 'deg',
        help: "The audio waveform driven into the colour demodulator's reference oscillator, one sample per scan line — the same wire the tint control sits on. The reference is in the receiver, so the hue bands stay on the glass while a rolling picture slides through them.",
      },
      {
        key: 'audioGain',
        id: 51,
        label: 'input trim',
        min: 0,
        max: 16,
        step: 0.01,
        redline: [0, 4],
        unit: '',
        help: 'Input trim on the waveform routings, into deflection and into video in. The envelope routings (the two hold oscillators and HV sag) normalize against a decaying peak, so this trim does not move them.',
      },
    ],
  },
  {
    name: 'Deflection',
    place: 'Receiver',
    sliders: [
      {
        key: 'bendUs',
        id: 38,
        label: 'bend amount',
        min: -120,
        max: 120,
        step: 0.1,
        curve: 'zero',
        redline: [-30, 30],
        unit: 'µs',
        help: "How far the tube's own scan is displaced sideways, in microseconds of line time. This is a deflection-domain fault: the beam bends after decoding, so geometry warps while hue stays put.",
      },
      {
        key: 'bendShape',
        id: 39,
        label: 'shape',
        min: 0,
        max: 3,
        step: 1,
        unit: '',
        choices: ['flag', 'skew', 'bow', 'ripple'],
        help: 'How that displacement is distributed down the frame: 0 flag (a hook at the top that decays away), 1 skew (a straight lean), 2 bow (a barrel curve), 3 ripple (a wave down the screen).',
      },
      {
        key: 'bendPeriod',
        id: 40,
        label: 'decay / ripple period',
        min: 1,
        max: 480,
        step: 1,
        redline: [4, 480],
        unit: 'lines',
        help: 'How many scan lines the shape takes: the decay length for the flag hook, or the wavelength for the ripple.',
      },
      {
        key: 'vSize',
        id: 41,
        label: 'v size (underscan)',
        min: 0.01,
        max: 4,
        step: 0.01,
        redline: [0.5, 1.2],
        unit: 'x',
        help: 'Vertical deflection amplitude, the service knob on the yoke. Below 1 the scan shrinks and the raster comes into view past the picture: the vertical interval, the head-switch band, and beam-off black beyond the retrace. The same beam current lands on less glass, so it brightens as it shrinks, and at the bottom of the dial the whole frame is one blazing line. Above 1 is overscan, which is how consumer sets shipped.',
      },
      {
        key: 'vLin',
        id: 309,
        label: 'v linearity',
        min: -1,
        max: 1,
        step: 0.01,
        redline: [-0.6, 0.6],
        unit: '',
        help: "Curvature of the yoke's sawtooth, from a vertical output stage whose ramp charges like a capacitor. Positive compresses the top of the picture and stretches the bottom; negative the reverse. Lines pile up where the sweep slows, so the compressed end brightens.",
      },
      {
        key: 'vFold',
        id: 310,
        label: 'v foldover',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.6],
        unit: '',
        help: "The vertical output stage saturates before the sweep reaches the bottom of the screen: the ramp rounds over, stops, and the yoke's inductance pulls the beam back up, so the rest of the frame is drawn upward over the picture already there. The knee is where every line in the bend lands at once, and it glows white.",
      },
      {
        key: 'retraceLines',
        id: 313,
        label: 'retrace lines',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.6],
        unit: '',
        help: "The blanking pulse that holds the beam off through the vertical flyback is lost, and with it the clamp that held the video at black for the trip, so the beam draws the flyback at the coupling's resting grey: a few line times of slanted lines rising to the right, with the vertical interval's sync notches and test-signal dashes on them. The flyback is the yoke ringing against its retrace capacitor, so supply ring lets it overshoot the top and swing back down across the first lines, and the deflection bends move the retrace with the picture.",
      },
      {
        key: 'flybackLines',
        id: 314,
        label: 'flyback time',
        min: 4,
        max: 30,
        step: 1,
        unit: 'lines',
        help: "How many line times the vertical flyback takes. The lines fan out from the bottom, where the yoke's current collapses fastest, and bunch toward the top. Sixteen reaches the test signals and the caption line, so their dashes ride the last few lines; fewer is a steeper fan with nothing on it.",
      },
      {
        key: 'hvSagUs',
        id: 42,
        label: 'HV sag',
        min: -100,
        max: 100,
        step: 0.1,
        curve: 'zero',
        redline: [-25, 25],
        unit: 'µs',
        help: 'A bright picture draws beam current, which loads the high-voltage supply. The softer beam deflects further and lands with less energy, so the lines around bright content widen, dim and pull sideways.',
      },
      {
        key: 'hvRing',
        id: 43,
        label: 'supply ring (0 droop, 1 chaos)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How well damped that supply is. At 0 it droops smoothly and recovers; toward 1 the tank rings, so a bright edge sets off a decaying wobble down the lines below it.',
      },
      {
        key: 'abl',
        id: 44,
        label: 'beam limiter',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The automatic beam limiter. The flyback can only source so much average beam current, so past a threshold the set pulls video drive down, and the sense loop's time constant lands the dimming after the bright content that caused it. The knob undersizes the flyback and strips the damping, so the correction overshoots and the picture pumps.",
      },
    ],
  },
  {
    name: 'Decoder',
    place: 'Receiver',
    sliders: [
      {
        key: 'combMode',
        id: 33,
        label: 'Y/C comb',
        min: 0,
        max: 2,
        step: 1,
        unit: '',
        choices: ['trap', '2-line', '3-line'],
        help: `How the TV separates brightness from colour, which share one wire.

          - **trap**: a notch filter. Cheap, and it mistakes fine detail for
          colour (rainbow fringing on stripes) and colour for detail (dot crawl
          on edges).
          - **2-line** and **3-line**: combs, which use the line-to-line
          subcarrier alternation and largely remove both artifacts.`,
      },
      {
        key: 'svideoBleed',
        id: 32,
        label: 'takeoff fault',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: "The luma path's takeoff subtracts the separated chroma from the composite, and this fault takes away its gain. At 0.5 it subtracts nothing, so the subcarrier stays in the picture as a dense moving dot pattern over anything coloured. Past 0.5 its polarity is reversed and it adds the chroma a second time, so the subcarrier crawls through brightness as a herringbone.",
      },
      {
        key: 'demodMHz',
        id: 21,
        label: 'chroma bandwidth',
        min: 0.05,
        max: 6,
        step: 0.01,
        redline: [0.15, 3],
        unit: 'MHz',
        help: "The colour demodulator's low-pass, which decides how fast colour may change across a line. Real sets are around 0.5 MHz, which is why colour bleeds past its edges while brightness stays crisp. Past about 1.5 it admits luma detail as cross-colour.",
      },
      {
        key: 'chromaTail',
        id: 22,
        label: 'chroma trail',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Asymmetric colour smear, trailing to the right only. A lagging chroma path drags colour behind the edge, which is the direction real sets and tapes smear.',
      },
      {
        key: 'chromaCoarse',
        id: 23,
        label: 'chroma upsample error',
        min: 1,
        max: 8,
        step: 1,
        unit: 'px',
        help: 'How coarsely the demodulated colour is sampled before being stretched back up. Coarse sampling lands on the subcarrier lattice at intervals, so moving detail rainbows in blocks.',
      },
      {
        key: 'chromaGain',
        id: 24,
        label: 'chroma gain',
        min: 0,
        max: 16,
        step: 0.01,
        redline: [0, 3],
        unit: 'x',
        help: 'The colour control on the set: how much the demodulated chroma is amplified. Past 1 saturation blooms and clips against the edge of the gamut.',
      },
      {
        key: 'tintDeg',
        id: 26,
        label: 'tint',
        min: -180,
        max: 180,
        step: 1,
        unit: 'deg',
        help: "The tint knob, which rotates the demodulator's reference against the incoming colour. Every hue turns together, so flesh goes green one way and magenta the other. At ±180 the reference is backwards and the picture comes out in complementary colour. It sits after burst lock's correction.",
      },
      {
        key: 'burstLock',
        id: 25,
        label: 'burst lock',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How closely the decoder follows the colour burst it measured. At 1 it follows the burst, so phase errors in the signal are corrected out. At 0 it runs on its own crystal, so any subcarrier error shows as drifting hue.',
      },
      {
        key: 'demodAxisDeg',
        id: 27,
        label: 'demod axis',
        min: 0,
        max: 180,
        step: 0.5,
        unit: 'deg',
        help: "The angle between the set's two synchronous colour demodulators, 90° apart only because the reference network sets them that way. Cheap sets used non-quadrature X/Z axes deliberately. It shears the colour wheel: hues that were opposite stop being opposite, so the picture keeps some of its colours and loses others.",
      },
      {
        key: 'scDetuneKHz',
        id: 29,
        label: 'subcarrier detune',
        min: -200,
        max: 200,
        step: 0.001,
        curve: 'zero',
        redline: [-20, 20],
        unit: 'kHz',
        help: "The decoder's reference crystal pulled off 3.579545 MHz, a common circuit-bend. The demodulation axis rotates continuously against the incoming colour, so hue sweeps the whole wheel. Turn burst lock down to let it run.",
      },
      {
        key: 'killThresh',
        id: 30,
        label: 'color killer',
        min: 0,
        max: 100,
        step: 0.1,
        redline: [0, 15],
        unit: 'IRE',
        help: 'The burst amplitude below which the set decides the broadcast is monochrome and shuts colour off, in IRE. Raise it and anything that weakens the burst makes colour cut in and out in patches.',
      },
      {
        key: 'accLagLines',
        id: 31,
        label: 'chroma AGC lag',
        min: 0,
        max: 240,
        step: 1,
        redline: [0, 32],
        unit: 'lines',
        help: "The time constant of the chroma AGC's control voltage, in scan lines of burst memory. At 0 the set corrects colour gain instantly per line, which no real ACC can. Raised, gain and the colour killer respond to burst damage tens of lines late, so colour blooms back after a dropout band and the killer chatters down the frame.",
      },
      {
        key: 'afpcLagLines',
        id: 315,
        label: 'burst lock lag',
        min: 0,
        max: 120,
        step: 1,
        redline: [0, 24],
        unit: 'lines',
        help: 'The time constant of the burst phase lock, in scan lines. The reference oscillator is a crystal pulled by an integrated error, so it takes this many lines to follow a step in burst phase: hue skews back into place below the head switch, and line-to-line time-base error faster than the loop reaches the picture as hue striping. At 0 the set corrects every line on its own burst, which no crystal can.',
      },
      {
        key: 'vir',
        id: 264,
        label: 'VIR correction',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How closely the set follows the reference stamped on line 19. A VIR receiver decoded that line, compared it against what it knew was sent, and trimmed its own hue and saturation until the two agreed — a closed loop only as accurate as the reference arriving. A weak reference makes the set turn colour up. Needs the VBI test signals on.',
      },
      {
        key: 'virLag',
        id: 265,
        label: 'VIR lag',
        min: 1,
        max: 240,
        step: 1,
        redline: [8, 120],
        unit: 'frames',
        help: "The corrector's time constant, in frames. Short and it chases the reference line by line, so damage that comes and goes makes the picture flicker. A real corrector was slow, responding over a second or more, so a bent reference drags the frame somewhere wrong and leaves it.",
      },
      {
        key: 'matrixClip',
        id: 28,
        label: 'output stage clip',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How the RGB output amplifiers run out of headroom. At 0 the matrix is fitted back into gamut without moving the hue. At 1 the three guns hit their rails one at a time, and the first to clip drags the hue toward the two still in range.',
      },
      {
        key: 'agc',
        id: 91,
        label: 'agc',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How aggressively the receiver normalizes signal level off the sync tip. At 0 the gain is fixed, so anything that changes signal amplitude changes picture brightness directly.',
      },
      {
        key: 'encChromaMHz',
        id: 19,
        label: 'encoder chroma bw',
        min: 0.1,
        max: 4,
        step: 0.01,
        redline: [0.3, 2],
        unit: 'MHz',
        help: "Colour bandwidth at the encode end, the camera's own limit. Wide enough and the chroma sidebands spill into the luma band as cross-colour.",
      },
    ],
  },
  {
    // The caption decoder is a box inside the set, which is why it sits here and
    // not beside `vbi` in the source stage. That control puts characters on line
    // 21; this one is the thing at the far end trying to read them back, and
    // everything the chain does in between happens to the words.
    //
    // The text itself is not a control — it is words, not a quantity, so a
    // preset or a random nudge has no business rewriting it. The box that types
    // it is rendered over these rows (CaptionContext, ControlGroup's FRAMES).
    name: 'Captions',
    place: 'Receiver',
    sliders: [
      {
        key: 'cc',
        id: 247,
        label: 'caption decoder',
        min: 0,
        max: 1,
        step: 1,
        unit: '',
        choices: ['off', 'on'],
        help: `The set's own caption decoder, slicing line 21 off the signal it
          received.

          The caption is *data*, and it has been through everything the picture
          has: snow, a narrow channel and generation loss arrive as dropped
          characters, wrong ones, and a solid block wherever parity caught an
          error. The set paints the page on its own timing, so the picture can
          roll and tear underneath a caption that sits still.

          Needs vbi test signals on.`,
      },
      {
        key: 'ccBox',
        id: 248,
        label: 'caption box',
        min: 0,
        max: 1,
        step: 0.05,
        unit: '',
        help: 'How black the box behind the characters is. Broadcast captions sat in a solid one because type keyed over picture is unreadable once the picture is bright.',
      },
      {
        key: 'ccRomAddr',
        id: 249,
        label: 'rom address line',
        min: 0,
        max: 11,
        step: 1,
        unit: '',
        help: "A pin held high on the character generator's font ROM, a literal circuit bend. Low lines carry the row inside the cell, so holding one makes every glyph repeat a scan line. High lines carry the character code, so holding one substitutes the whole font for its neighbour in the ROM. The font fills the low 1152 bytes of a 2 KiB part, so a line held high enough reads cells nobody programmed: all ones, a solid block.",
      },
      {
        key: 'ccRomData',
        id: 250,
        label: 'rom data line',
        min: -8,
        max: 8,
        step: 1,
        unit: '',
        help: "The other bus. A font ROM's data lines are the eight dots across one row, so holding one lights or kills the same column of every character on the page.",
      },
      {
        key: 'ccRomCross',
        id: 280,
        label: 'rom crossed lines',
        min: 0,
        max: 10,
        step: 1,
        unit: '',
        help: 'Two adjacent address lines transposed — a chip seated a pin over, or two traces swapped. Low in the bus they carry the row inside the cell, so every glyph gets its scan lines shuffled. High in the bus they carry the character code, so the font is permuted in blocks.',
      },
      {
        key: 'ccRomSlip',
        id: 288,
        label: 'rom counter slip',
        min: -4,
        max: 4,
        step: 0.05,
        unit: '/frame',
        help: 'The vertical blanking reset arriving late on the character-address counter, so the whole page is out by the same count and further out every frame. Twelve counts is one whole character: a slow rate crawls the font upward, a fast one churns the page through the alphabet.',
      },
      {
        key: 'ccRomLineSlip',
        id: 293,
        label: 'rom slip per line',
        min: -0.25,
        max: 0.25,
        step: 0.001,
        unit: '/line',
        help: `The horizontal reset failing instead, so the count grows on every scan
          line and the vertical still clears it: the damage runs down the block,
          and the shear grows inside a character as well as between rows.

          Twelve counts is one whole character and the block is ninety-six scan
          lines tall, so an eighth of a count a line walks the font one character
          from the top row to the bottom. The count restarts at the top of every
          field, so the pattern holds still.`,
      },
      {
        key: 'ccRomStride',
        id: 281,
        label: 'rom cell strap',
        min: -11,
        max: 12,
        step: 1,
        unit: 'rows',
        help: "The cell-height strap on the row counter, in the wrong hole: one chip served 7-, 9- and 12-line cells and the board picked by a jumper. A glyph's first row is at its code times the cell height, and the raster keeps stepping 12 rows whatever the strap says, so the text shears into a diagonal slice of the font.",
      },
      {
        key: 'ccRomRot',
        id: 282,
        label: 'rom bit rot',
        min: -1,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Charge that has leaked off the array over thirty years. A cell that has lost it reads back as the erased state, and which state depends on how the font was masked into the part: positive erases to a lit dot and the letters thicken, negative to a dark one and they crumble. The pattern is in the die.',
      },
      {
        key: 'ccPageAddr',
        id: 283,
        label: 'page address line',
        min: 0,
        max: 7,
        step: 1,
        unit: '',
        help: 'A line held high on the counter that walks the page memory as the raster crosses the block. Low lines are the column, so holding one repeats columns in blocks of two, four, eight; high lines are the row. Every character is spelled correctly, from an undamaged font, and in the wrong place.',
      },
      {
        key: 'ccPageSlip',
        id: 289,
        label: 'page counter slip',
        min: -4,
        max: 4,
        step: 0.05,
        unit: '/frame',
        help: 'The same slip on the counter walking page memory. Every character keeps its shape and the whole page walks diagonally through itself, a cell at a time.',
      },
    ],
  },
  {
    // The tube split into the three things you look *at* — how the beam is
    // written, what the coating does with it, and what the glass in front of it
    // is made of — plus where your eye is, which is not the tube at all. It was
    // one group called 'Display' holding all twenty-four: the stage's only
    // group, so the map's stage → group step bought nothing, and it opened onto
    // sixteen visible rows spanning beam, phosphor, mask, convergence, purity,
    // SVM and the magnifier. No name in the panel predicted where anything was.
    name: 'Beam',
    place: 'Screen',
    sliders: [
      {
        key: 'strobeHz',
        id: 231,
        label: 'blanking strobe',
        min: 0,
        max: 20,
        step: 0.1,
        unit: 'Hz',
        help: 'Holds the beam-blanking gate on, so the guns are cut for most of each cycle and let through in flashes. The gate sits one line above the phosphor, so light already on the glass keeps decaying through the dark. Every downstream stage with memory receives the dark frames too, so a feedback loop pumps at the strobe rate. Lock it to the beat with ♩.',
      },
      {
        key: 'strobeMs',
        id: 232,
        label: 'flash length',
        min: 1,
        max: 200,
        step: 1,
        unit: 'ms',
        help: 'How long the beam is let through each cycle. The length is absolute, so speeding the strobe up does not shorten the flash. Under one frame it is one frame.',
      },
      {
        key: 'scanBeam',
        id: 233,
        label: 'beam profile',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The electron beam is a spot of finite height, so it does not quite fill the gap between scan lines. Raise it for a tighter spot and visible dark gaps.',
      },
      {
        key: 'scanBloom',
        id: 234,
        label: 'beam bloom',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The spot grows with beam current, so bright lines are fatter than dark ones and scanlines show in the shadows but close up in the highlights.',
      },
      {
        key: 'crtSpot',
        id: 128,
        label: 'beam spot',
        min: 0,
        max: 12,
        step: 0.05,
        redline: [0, 3],
        unit: 'px',
        help: 'How wide a spot the gun writes on the phosphor. The beam is a smooth blob, so light from one sample lands partly on its neighbours and every edge arrives as a ramp.',
      },
      {
        key: 'crtGrain',
        id: 129,
        label: 'phosphor grain',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The coating is a granular deposit of crystallites, so its emission is mottled. The mottling is fixed on the glass and strongest in the mid tones.',
      },
      {
        key: 'crtSharp',
        id: 239,
        label: 'reconstruction (bilinear→cubic)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'How the sampled line is reconstructed into continuous light. Toward 0 is linear interpolation, which loses high frequencies; toward 1 is a cubic that stays flat past the subcarrier.',
      },
      // Scan velocity modulation is a deflection trick played on the beam, so it
      // files with the beam rather than with the glass — it used to sit between
      // the purity patch and the magnifier, which is to say between two things
      // it has nothing to do with.
      {
        key: 'crtSvm',
        id: 134,
        label: 'scan velocity mod',
        min: -4,
        max: 4,
        step: 0.01,
        redline: [-1, 1],
        unit: '',
        help: 'Consumer sets faked sharpness by patching differentiated luma into an extra deflection coil, slowing the beam through a dark-to-bright transition and speeding it through a bright-to-dark one. Emission follows dwell time, so light is moved across the edge rather than added. Negative wires the coil backwards.',
      },
      {
        key: 'crtSvmWidth',
        id: 135,
        label: 'svm aperture',
        min: 0.25,
        max: 24,
        step: 0.05,
        redline: [0.5, 6],
        unit: 'px',
        help: 'How wide a span the differentiator looks across. Narrow gives a tight edge-liner; wide reaches past the detail and shades whole objects.',
      },
    ],
  },
  {
    name: 'Phosphor',
    place: 'Screen',
    sliders: [
      {
        key: 'phosphorMode',
        id: 236,
        label: 'phosphors',
        min: 0,
        max: 3,
        step: 1,
        unit: '',
        choices: ['sRGB', 'P22', '1953', 'green'],
        help: `Which phosphors the tube is coated with, which sets its
          primaries.

          - **sRGB**: no conversion.
          - **P22**: SMPTE-C, a normal colour TV.
          - **1953**: the wide NTSC primaries nobody ever built.
          - **green**: a long-persistence monochrome monitor.`,
      },
      {
        key: 'phosphor',
        id: 235,
        label: 'phosphor persistence',
        min: 0,
        max: 0.9995,
        // Finer than the eye needs across most of the track, but the last
        // decade of trail length lives inside the last thousandth of the
        // value: 0.999 is a tail of seconds and 0.9995 twice that.
        step: 0.0001,
        curve: 'persistence',
        redline: [0, 0.995],
        unit: '',
        help: 'How long the layer keeps glowing after the beam has passed: afterglow in the glass. The decay is second-order, so the bright core of a trail loses almost all of itself at once and only the dim remainder lingers. A real picture-tube phosphor is gone well inside one field.',
      },
      {
        key: 'phosphorSkew',
        id: 237,
        label: 'trail tint',
        min: 0,
        max: 6,
        step: 0.05,
        redline: [0, 2],
        unit: '',
        help: 'The three phosphors do not decay at the same rate: red and blue die faster than green, so trails tint green as they fade.',
      },
      {
        key: 'phosphorBleed',
        id: 238,
        label: 'trail scatter',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.5],
        unit: '',
        help: 'Held light does not leave through the grain that emitted it. It scatters sideways through the layer and the glass into phosphor that is still glowing, so the spread compounds along a trail.',
      },
      {
        key: 'burnRate',
        id: 311,
        label: 'burn-in rate',
        min: 0,
        max: 1,
        step: 0.01,
        redline: [0, 0.5],
        unit: '',
        help: 'Beam current wears the phosphor, and the blue phosphor wears fastest, so whatever sits still on the glass etches itself in as a dark yellow-brown ghost that stays when the picture moves on. Each second of running adds years of wear. At 0 the wear stays where it is, through every preset and every source, because a tube has no way to undo it.',
      },
      {
        key: 'burnDepth',
        id: 312,
        label: 'burn-in depth',
        min: 0,
        max: 2,
        step: 0.01,
        redline: [0.5, 1.5],
        unit: '',
        help: "How much a worn patch dims per unit of wear: the coating's susceptibility. At 0 with the rate also at 0 the glass is wiped, a fresh tube.",
      },
    ],
  },
  {
    // Where the three beams land on the triads: the grille they land through,
    // the registration error that grows toward the corners, and a magnetised
    // patch that bends all three at once. The patch is drawn on a miniature
    // (FRAMES in ControlGroup), which is why its three placement controls carry
    // no `fine` — they sit behind the miniature's own ▸ sliders instead. Before
    // that they were the reverse of usable: the *strength* was on show while
    // where-and-how-big were folded away, so the visible row moved a stain you
    // could neither see nor place.
    name: 'Mask & convergence',
    place: 'Screen',
    sliders: [
      {
        key: 'maskAmt',
        id: 240,
        label: 'aperture grille',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Strength of the shadow mask or aperture grille, the vertical stripes of R, G and B phosphor the beam lands on.',
      },
      {
        key: 'maskPitch',
        id: 241,
        label: 'grille pitch',
        min: 1,
        max: 48,
        step: 0.5,
        redline: [1.5, 12],
        unit: 'px',
        help: 'Spacing of those phosphor triads in screen pixels. Pitches near a small whole number of pixels alias into moiré.',
      },
      {
        key: 'crtConverge',
        id: 136,
        label: 'convergence error',
        min: -12,
        max: 12,
        step: 0.05,
        redline: [-3, 3],
        unit: 'px',
        help: 'Three guns fire through one mask from three different positions, so they can only be registered over part of the screen. The error is nulled in the middle and worsens toward the corners, which is why an old tube fringes red and blue at the edges.',
      },
      {
        key: 'crtPurity',
        id: 137,
        label: 'purity (magnetised patch)',
        min: -3,
        max: 3,
        step: 0.01,
        redline: [-1, 1],
        unit: '',
        help: 'A patch of the shadow mask left magnetised by a speaker set too close. The field bends all three beams together, but a triad is three dots 120° apart, so the same nudge over-excites the dot it moves toward and starves the one opposite. The patch is fixed on the glass, so a rolling picture travels through it.',
      },
      {
        key: 'crtPurityX',
        id: 138,
        label: 'patch x',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Where the magnetised patch sits across the glass.',
      },
      {
        key: 'crtPurityY',
        id: 139,
        label: 'patch y',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Where the magnetised patch sits down the glass.',
      },
      {
        key: 'crtPuritySize',
        id: 140,
        label: 'patch size',
        min: 0.02,
        max: 2,
        step: 0.01,
        redline: [0.05, 0.8],
        unit: 'h',
        help: 'Radius of the magnetised patch as a fraction of picture height. Small is a screwdriver left on the cabinet; large is a year next to a loudspeaker.',
      },
      {
        key: 'magField',
        id: 380,
        label: 'magnet',
        min: -2,
        max: 2,
        step: 0.01,
        redline: [-1.2, 1.2],
        unit: '',
        help: 'A magnet held against the glass, and its strength. Each beam crosses the field on its way to the mask and is pushed at right angles to it, so the picture twists round the magnet and the beams land on the wrong phosphors, in rings of colour. Negative turns the other pole to the glass.',
      },
      {
        key: 'magPull',
        id: 381,
        label: 'magnet pull',
        min: 0,
        max: 0.5,
        step: 0.001,
        redline: [0, 0.3],
        unit: 'h',
        help: 'How far the magnet drags the picture, in picture heights at the strongest part of its field. With the camera loop up, a hundredth is enough: each lap drags the last one the same step further and the trails swirl.',
      },
      {
        key: 'magStain',
        id: 382,
        label: 'magnet stain',
        min: 0,
        max: 6,
        step: 0.01,
        redline: [0, 3],
        unit: 'triads',
        help: 'How many phosphor triads the magnet carries the beams across. Each whole triad brings every beam back to its own colour, so this is the number of rainbow rings round the magnet.',
      },
      {
        key: 'magX',
        id: 383,
        label: 'magnet x',
        min: 0,
        max: 1,
        step: 0.001,
        unit: '',
        help: 'Where the magnet is held across the glass.',
      },
      {
        key: 'magY',
        id: 384,
        label: 'magnet y',
        min: 0,
        max: 1,
        step: 0.001,
        unit: '',
        help: 'Where the magnet is held down the glass.',
      },
      {
        key: 'magReach',
        id: 385,
        label: 'magnet reach',
        min: 0.05,
        max: 1,
        step: 0.01,
        redline: [0.1, 0.6],
        unit: 'h',
        help: 'How far the field spreads over the glass, in picture heights. A small magnet on the glass is tight and a large one held back from it is wide.',
      },
      {
        key: 'magSide',
        id: 386,
        label: 'magnet laid flat',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: '0 holds a pole against the glass, which twists the picture round it. 1 lays the magnet flat, which drags the picture one way.',
      },
      {
        key: 'magHold',
        id: 387,
        label: 'mask keeps',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'The share of the field the steel shadow mask keeps once the magnet has moved on. The colours stay where the magnet has been until the degaussing coil fires, or until this and the magnet are both at 0.',
      },
      {
        key: 'degauss',
        id: 388,
        label: 'degauss coil',
        min: 0,
        max: 1,
        step: 0.01,
        unit: '',
        help: 'Mains current in the coil that runs round the tube. It shakes the picture from the edges in and wipes the magnetised mask, so let it fall back to 0 to see the picture settle clean.',
      },
    ],
  },
  {
    // Not the tube: where your eye is and how fast the clock runs. These are the
    // VIEW_KEYS, the controls a mutate is forbidden to touch. Splitting them out
    // of the phosphor group was half the fix — they were still placed on Screen,
    // which is a stage of the signal path, so the panel went on counting them as
    // signal: magnify the picture and the Screen box lit amber with `• 1` and
    // "This look" grew a row, for a change the tube never saw. `atRest` has no
    // idea a control is a view control (src/controls.ts), and it should not have
    // to — the placement is where that belongs.
    name: 'View',
    place: 'view',
    sliders: [
      {
        key: 'crtZoom',
        id: 242,
        label: 'magnifier',
        min: 0.25,
        max: 12,
        step: 0.01,
        // Creeping in slightly is the common move; going all the way to the
        // grille is the rare one, so it gets the last sliver of travel.
        curve: 'magnifier',
        unit: '×',
        help: 'Where your eye is, up against the glass. Everything on the screen surface rather than in the image is magnified with it: scanline structure, the beam spot, phosphor grain, the grille triads.',
      },
      {
        key: 'crtZoomX',
        id: 243,
        label: 'magnifier x',
        min: 0,
        max: 1,
        step: 0.005,
        unit: '',
        help: 'Which part of the glass is under the magnifier, across. Ignored at 1×.',
      },
      {
        key: 'crtZoomY',
        id: 244,
        label: 'magnifier y',
        min: 0,
        max: 1,
        step: 0.005,
        unit: '',
        help: 'Which part of the glass is under the magnifier, down. Ignored at 1× and below.',
      },
      {
        key: 'timeScale',
        id: 245,
        label: 'slow motion (1 = realtime)',
        min: 0,
        max: 1,
        step: 0.01,
        unit: 'x',
        help: 'Steps the whole simulation at a fraction of display rate. Noise, rolls, sweeps, feedback loops and phosphor all slow together, and 0 freezes the frame. Modulation stays live, so an LFO on this control varies the simulation speed.',
      },
      {
        key: 'frameLock',
        id: 246,
        label: 'frame rate lock',
        min: 0,
        max: 4,
        step: 1,
        unit: '',
        choices: ['off', '1/2 rate', '1/3 rate', '1/4 rate', 'auto'],
        help: `Renders every second, third or fourth display refresh. A path that costs
          slightly more than a refresh interval otherwise wavers between full rate
          and half, which reads as stutter.

          - **off**: render every refresh.
          - **1/2 rate**, **1/3 rate**, **1/4 rate**: a fixed rate. The simulation
          steps once per rendered frame, so rolls and noise move proportionally
          slower.
          - **auto**: sustained missed refreshes engage the half-rate lock, and it
          retries full rate with a lengthening pause.`,
      },
    ],
  },
]

// A control that is physically inert until another control opens its path —
// e.g. phase jitter rides the color-under conversion, so with color-under at 0
// there is nothing for it to jitter. Encoding the gate as data (it used to live
// only in the help prose) lets the panel flag the dead knob and offer the
// prerequisite in one click, instead of letting exploration die on a slider
// that does nothing.
export interface SliderNeed {
  key: ControlKey
  ok: (v: number) => boolean
  fix: number
  hint: string
  // A second path that opens the control without `key`, for a control that
  // more than one circuit reads.
  also?: (c: Controls) => boolean
}

export const needMet = (need: SliderNeed, c: Controls): boolean =>
  need.ok(c[need.key]) || need.also?.(c) === true

const above0 = (v: number) => v > 0
const below1 = (v: number) => v < 1
const nonzero = (v: number) => v !== 0

const fb: SliderNeed = {
  key: 'fbMix',
  ok: above0,
  fix: 0.5,
  hint: 'mix above 0',
}
const cfb: SliderNeed = {
  key: 'cfbMix',
  ok: above0,
  fix: 0.5,
  hint: 'loop mix above 0',
}
// The frame store records for the loop fader and for the keyer filling from the
// loop bus, so its strobe and trails act with the fader down. The board cannot
// say whether B has a source, so the keyer's half assumes it has.
const storeRecords: SliderNeed = {
  ...cfb,
  hint: 'loop mix above 0, or the keyer filling from the loop bus',
  also: c => keyFillOf(c, true) === 'loop',
}
const cfbKeyed: SliderNeed = {
  key: 'cfbKey',
  ok: nonzero,
  fix: 0.6,
  hint: 'luma key nonzero',
}
// B's clock wander and the capture range only act on a genlocked B: the lock is
// what has a window, and the dirty sum has no lock to lose.
const genlocked: SliderNeed = {
  key: 'bGenlock',
  ok: (v: number) => v > 0.5,
  fix: 1,
  hint: 'genlock on "clean dissolve"',
}
const dirtyPath: SliderNeed = {
  key: 'bGenlock',
  ok: below1,
  fix: 0,
  hint: 'genlock on "dirty sum"',
}
// Line 21 is only on the wire while the broadcast furniture is, so the decoder
// with `vbi` off is a box wired to nothing.
const chyroning: SliderNeed = {
  key: 'cgMix',
  ok: above0,
  fix: 0.9,
  hint: 'the cg faded up',
}
const ownFill: SliderNeed = {
  key: 'cgFillFrom',
  ok: (v: number) => v < 0.5,
  fix: 0,
  hint: 'the fill set to "characters"',
}
const displaying: SliderNeed = {
  key: 'osd',
  ok: above0,
  fix: 1,
  hint: 'the on-screen display switched on',
}
const carrying: SliderNeed = {
  key: 'vbi',
  ok: above0,
  fix: 1,
  hint: 'vbi test signals on, which is what puts line 21 on the wire',
}
const potMixing: SliderNeed = {
  key: 'mixPot',
  ok: above0,
  fix: 1,
  hint: 'the dirty sum mixed by the pot',
}
const captioned: SliderNeed = {
  key: 'cc',
  ok: above0,
  fix: 1,
  hint: 'the caption decoder on',
}
const wiping: SliderNeed = {
  key: 'wipeMode',
  ok: above0,
  fix: 1,
  hint: 'a wipe pattern selected',
}
const pip: SliderNeed = {
  key: 'pipMix',
  ok: insetShown,
  fix: 0.7,
  hint: 'inset key above 0',
}
const enhPeaking: SliderNeed = {
  key: 'enhPeakMHz',
  ok: above0,
  fix: 1.5,
  hint: 'detail freq above 0',
}
const misfiring: SliderNeed = {
  key: 'misfireMode',
  ok: above0,
  fix: 1,
  hint: 'the patch firing on bright or dark picture',
}
const relocked: SliderNeed = {
  key: 'relockPull',
  ok: above0,
  fix: 0.5,
  hint: 'edge lock above 0',
}
const lineLoopIn: SliderNeed = {
  key: 'lineLoopGain',
  ok: above0,
  fix: 1,
  hint: 'line loop gain above 0',
}
const pedalIn: SliderNeed = {
  key: 'deskSend',
  ok: above0,
  fix: 0.6,
  hint: 'pedal send above 0',
}
const switchPatched: SliderNeed = {
  key: 'busSound',
  ok: above0,
  fix: 0.8,
  hint: 'the sound on the A/B switch',
}
const burstOpen: SliderNeed = {
  key: 'burstLoop',
  ok: above0,
  fix: 0.6,
  hint: 'burst above 0',
}
const deskIn: SliderNeed = {
  key: 'deskOn',
  ok: above0,
  fix: 1,
  hint: 'the audio mixer patched in',
}
const tapeLoose: SliderNeed = {
  key: 'looseOn',
  ok: above0,
  fix: 1,
  hint: 'the loose tape in',
}
const tapeOld: SliderNeed = {
  key: 'looseOld',
  ok: heard,
  fix: 0.8,
  hint: 'old recording at 0.1 or more',
}
const tapePulled: SliderNeed = {
  key: 'loosePull',
  ok: above0,
  fix: 30,
  hint: 'tape pull above 0',
}
const stripsUneven: SliderNeed = {
  key: 'looseUnevenUs',
  ok: above0,
  fix: 28,
  hint: 'uneven strips above 0',
}
const tripIn: SliderNeed = {
  key: 'tripOn',
  ok: above0,
  fix: 1,
  hint: 'the tripped switch patched in',
}
const tripReached: SliderNeed = {
  key: 'tripReachIre',
  ok: trips,
  fix: 85,
  hint: 'trip reach above 5',
}
const dishIn: SliderNeed = {
  key: 'dishOn',
  ok: above0,
  fix: 1,
  hint: 'the satellite dish patched in',
}
const pipKeyed: SliderNeed = {
  key: 'pipKey',
  ok: nonzero,
  fix: 0.6,
  hint: 'luma key nonzero',
}
const keyed: SliderNeed = {
  key: 'bKey',
  ok: nonzero,
  fix: 1,
  hint: 'the chroma key nonzero',
}
const chromaKeyed: SliderNeed = {
  key: 'bKeySource',
  ok: (v: number) => v < 0.5,
  fix: 0,
  hint: 'key source on "chroma"',
}
const additive: SliderNeed = {
  key: 'bKeyAdditive',
  ok: above0,
  fix: 1,
  hint: 'the keyer on "additive"',
}
const edged: SliderNeed = {
  key: 'bKeyEdge',
  ok: above0,
  fix: 1,
  hint: 'the key edge on',
}
// The matte generator's three trims only address anything while the fill
// selector is actually pointed at it.
const storeFill: SliderNeed = {
  key: 'bKeyFill',
  ok: (v: number) => v > 1.5,
  fix: 2,
  hint: 'the fill set to "loop bus" or "freeze"',
}
const matteFill: SliderNeed = {
  key: 'bKeyFill',
  ok: (v: number) => v > 0.5 && v < 1.5,
  fix: 1,
  hint: 'the fill set to "matte"',
}
// The combiner has to be off "osc A alone" before the second oscillator is in
// circuit at all — patched to nothing, its frequency is a knob wired nowhere.
const combined: SliderNeed = {
  key: 'synthMix',
  ok: above0,
  fix: 2,
  hint: 'a combiner other than "osc A"',
}
const shaped: SliderNeed = {
  key: 'synthBSrc',
  ok: above0,
  fix: 2,
  hint: "a shape on the combiner's second input",
}
// present.wgsl discards the lens centre outright below 1× (`select(vec2f(0.5),
// …, zoom > 1.0)`) — pulled back the whole picture is in view, so there is
// nothing to aim. Enough magnification to see the structure, not so much that
// the fix lands you in the grille.
const bent: SliderNeed = {
  key: 'bendUs',
  ok: nonzero,
  fix: 24,
  hint: 'bend amount off 0',
}
const plugLoose: SliderNeed = {
  key: 'connectorGlitch',
  ok: above0,
  fix: 0.45,
  hint: 'loose connector above 0',
}
const magnified: SliderNeed = {
  key: 'crtZoom',
  ok: (v: number) => v > 1,
  fix: 3,
  hint: 'the magnifier past 1×',
}

export const NEEDS: Partial<Record<ControlKey, SliderNeed>> = {
  mixPotPos: potMixing,
  mixPotHand: potMixing,
  cc: carrying,
  vir: {
    key: 'vbi',
    ok: above0,
    fix: 1,
    hint: 'vbi test signals on, which is what stamps the reference on line 19',
  },
  virLag: {
    key: 'vir',
    ok: above0,
    fix: 1,
    hint: 'the corrector trusting the reference',
  },
  ccBox: captioned,
  ccRomAddr: captioned,
  ccRomData: captioned,
  ccRomCross: captioned,
  ccRomSlip: captioned,
  ccRomLineSlip: captioned,
  ccRomStride: captioned,
  ccRomRot: captioned,
  ccPageAddr: captioned,
  ccPageSlip: captioned,
  osdHoldS: displaying,
  osdEdge: displaying,
  osdCounter: displaying,
  osdBlueS: displaying,
  osdX: displaying,
  osdY: displaying,
  osdSize: displaying,
  cgX: chyroning,
  cgY: chyroning,
  cgScale: chyroning,
  cgKeyDelayNs: chyroning,
  cgClip: chyroning,
  cgKeyMHz: chyroning,
  cgEdgeX: chyroning,
  cgEdgeY: chyroning,
  cgFill: chyroning,
  cgInvert: chyroning,
  cgFillFrom: chyroning,
  cgHueDeg: ownFill,
  cgSat: ownFill,
  cgRomAddr: chyroning,
  cgRomData: chyroning,
  cgRomCross: chyroning,
  cgRomSlip: chyroning,
  cgRomLineSlip: chyroning,
  cgRomStride: chyroning,
  cgRomRot: chyroning,
  cgPageAddr: chyroning,
  cgPageSlip: chyroning,
  cgTrailS: chyroning,
  cgTrailGrain: {
    key: 'cgTrailS',
    ok: above0,
    fix: 1.5,
    hint: 'key memory above 0',
  },
  fbZoom: fb,
  fbRotateDeg: fb,
  fbShiftX: fb,
  fbShiftY: fb,
  fbGain: fb,
  fbFocus: fb,
  fbVign: fb,
  fbBlack: fb,
  fbKnee: fb,
  cfbGain: cfb,
  cfbDelayUs: cfb,
  cfbLines: cfb,
  cfbDiode: cfb,
  cfbKey: cfb,
  cfbHold: storeRecords,
  cfbTrail: storeRecords,
  cfbFraming: cfb,
  cfbFilterMHz: cfb,
  cfbKeyLevel: cfbKeyed,
  cfbKeySoft: cfbKeyed,
  cfbKeyExt: cfbKeyed,
  cfbKeyAcceptDeg: cfbKeyed,
  cfbKeyHueDeg: {
    key: 'cfbKeyAcceptDeg',
    ok: above0,
    fix: 40,
    hint: 'key acceptance above 0',
  },
  cfbReturn: cfb,
  cfbClockPct: cfb,
  cfbNoiseIre: cfb,
  cfbGenlock: cfb,
  cfbRingSrc: {
    key: 'cfbRing',
    ok: above0,
    fix: 0.8,
    hint: 'loop ring mod above 0',
  },
  cfbCarrierKHz: {
    key: 'cfbRingSrc',
    ok: above0,
    fix: 1,
    hint: 'the ring carrier on "oscillator"',
  },
  cfbFilterQ: {
    key: 'cfbFilterMHz',
    ok: above0,
    fix: 3.58,
    hint: 'resonance freq above 0',
  },
  cfbFilterBoost: {
    key: 'cfbFilterMHz',
    ok: above0,
    fix: 3.58,
    hint: 'resonance freq above 0',
  },
  misfireLevelIre: misfiring,
  misfireNoiseIre: misfiring,
  misfireDashUs: misfiring,
  misfireWanderUs: misfiring,
  relockLevelIre: relocked,
  relockNoiseIre: relocked,
  lineLoopFeed: lineLoopIn,
  lineLoopDelayNs: lineLoopIn,
  lineLoopDriftNs: lineLoopIn,
  busSteps: switchPatched,
  burstReach: burstOpen,
  burstFrames: burstOpen,
  burstHueHz: burstOpen,
  burstLifeS: burstOpen,
  burstTurnDeg: burstOpen,
  burstKey: burstOpen,
  burstGrain: burstOpen,
  burstDetail: burstOpen,
  deskQuality: deskIn,
  deskGain: deskIn,
  deskHowl: deskIn,
  deskBassDb: deskIn,
  deskBoom: deskIn,
  deskDry: deskIn,
  deckAfterMixer: deskIn,
  deskBoomHz: deskIn,
  deskAudioV: deskIn,
  deskLeakPct: deskIn,
  deskSend: deskIn,
  deskFader: deskIn,
  deskEchoLines: pedalIn,
  deskPedalFlip: pedalIn,
  deskPedalSpeed: pedalIn,
  deskPedalKHz: pedalIn,
  deskPedalChunk: {
    key: 'deskPedalSpeed',
    ok: v => v !== 1,
    fix: -1,
    hint: 'pedal speed away from 1',
  },
  loosePull: tapeLoose,
  looseOld: tapeLoose,
  looseAt: tapePulled,
  looseSkewUs: tapePulled,
  looseUnevenUs: tapePulled,
  looseSlip: stripsUneven,
  looseTint: tapePulled,
  looseLap: tapeOld,
  looseSlipNs: tapeOld,
  looseRoll: tapeOld,
  tripReachIre: tripIn,
  tripNoiseIre: tripReached,
  tripLap: tripReached,
  tripLines: tripReached,
  tripSlipNs: tripReached,
  tripSelf: tripReached,
  dishOffMHz: dishIn,
  dishDevMHz: dishIn,
  dishWidthMHz: dishIn,
  dishSnow: dishIn,
  enhPeakQ: enhPeaking,
  enhPeakBoost: enhPeaking,
  enhLoopUs: {
    key: 'enhLoopGain',
    ok: above0,
    fix: 0.9,
    hint: 'loop feedback above 0',
  },
  enhSliceIre: {
    key: 'enhSync',
    ok: above0,
    fix: 1,
    hint: 'sync regen above 0',
  },
  aGain: dirtyPath,
  bRing: dirtyPath,
  busClip: dirtyPath,
  busDiode: dirtyPath,
  bLineHz: dirtyPath,
  bDetuneHz: dirtyPath,
  bRollLps: dirtyPath,
  bWanderUs: genlocked,
  bCaptureUs: genlocked,
  wipePos: wiping,
  wipeSoft: wiping,
  wipeRate: wiping,
  pipX: pip,
  pipY: pip,
  pipW: pip,
  pipH: pip,
  pipBorder: pip,
  pipSoft: pip,
  pipKey: pip,
  pipKeyLevel: pipKeyed,
  pipKeySoft: pipKeyed,
  bKeyHueDeg: chromaKeyed,
  bKeyAcceptDeg: chromaKeyed,
  bKeyClip: keyed,
  bKeySoft: keyed,
  bKeySpill: chromaKeyed,
  bKeyDelayUs: keyed,
  bKeySource: keyed,
  bKeyAdditive: chromaKeyed,
  bKeyLevel: additive,
  bKeyBackY: additive,
  // Genlocked as well as keyed: on the dirty sum there is no layer behind the
  // foreground for a fill to be, so the selector addresses nothing there.
  bKeyFill: {
    key: 'bGenlock',
    ok: above0,
    fix: 1,
    hint: 'genlock on "clean dissolve"',
  },
  bKeyEdge: {
    key: 'bGenlock',
    ok: above0,
    fix: 1,
    hint: 'genlock on "clean dissolve"',
  },
  bKeyEdgeUs: edged,
  bKeyEdgeY: edged,
  bKeyEdgeHueDeg: edged,
  bKeyEdgeSat: edged,
  bKeyMatteY: matteFill,
  bKeyMatteHueDeg: matteFill,
  bKeyMatteSat: matteFill,
  bKeyFillHueDeg: storeFill,
  bKeyFillMixA: storeFill,
  bKeyFillFraming: storeFill,
  synthFm: {
    key: 'synthOver',
    ok: above0,
    fix: 1,
    hint: 'the synth over the picture',
  },
  synthColorSoftPx: {
    key: 'synthColorSrc',
    ok: above0,
    fix: 1,
    hint: 'the colorizer input on "picture"',
  },
  synthColorSrc: {
    key: 'synthColor',
    ok: above0,
    fix: 0.9,
    hint: 'colorizer above 0',
  },
  synthColorMode: {
    key: 'synthColor',
    ok: above0,
    fix: 0.9,
    hint: 'colorizer above 0',
  },
  synthFmSrc: {
    key: 'synthFm',
    ok: above0,
    fix: 40000,
    hint: 'luma into osc A above 0',
  },
  strobeMs: {
    key: 'strobeHz',
    ok: above0,
    fix: 4,
    hint: 'a strobe rate above 0',
  },
  synthBHz: combined,
  synthBSrc: combined,
  synthShapeX: shaped,
  synthShapeY: shaped,
  synthShapeSize: shaped,
  synthShapeFold: shaped,
  synthHueDeg: {
    key: 'synthColor',
    ok: above0,
    fix: 1,
    hint: 'the colorizer above 0',
  },
  dropoutLenUs: {
    key: 'dropoutRate',
    ok: above0,
    fix: 10,
    hint: 'dropouts above 0',
  },
  aDropoutLenUs: {
    key: 'aDropoutRate',
    ok: above0,
    fix: 10,
    hint: "A's dropouts above 0",
  },
  bDropoutLenUs: {
    key: 'bDropoutRate',
    ok: above0,
    fix: 10,
    hint: "B's dropouts above 0",
  },
  dropoutComp: {
    key: 'dropoutRate',
    ok: above0,
    fix: 10,
    hint: 'dropouts above 0',
  },
  // The patch has to be magnetised before where-and-how-big mean anything. All
  // three sit behind the miniature's ▸ sliders, so these notes are only read by
  // somebody who opened that fold — the frame itself carries the same offer.
  crtPurityX: { key: 'crtPurity', ok: nonzero, fix: 0.6, hint: 'purity off 0' },
  crtPurityY: { key: 'crtPurity', ok: nonzero, fix: 0.6, hint: 'purity off 0' },
  crtPuritySize: {
    key: 'crtPurity',
    ok: nonzero,
    fix: 0.6,
    hint: 'purity off 0',
  },
  fbHaloPx: { key: 'fbHalo', ok: above0, fix: 1.2, hint: 'halo above 0' },
  fbStickS: {
    key: 'fbStick',
    ok: above0,
    fix: 1,
    hint: 'sticky picture above 0',
  },
  bendShape: bent,
  bendPeriod: bent,
  connectorMode: plugLoose,
  aConnectorMode: {
    key: 'aConnector',
    ok: above0,
    fix: 0.35,
    hint: "A's loose connector above 0",
  },
  bConnectorMode: {
    key: 'bConnector',
    ok: above0,
    fix: 0.3,
    hint: "B's loose connector above 0",
  },
  underJitterDeg: {
    key: 'colorUnderMix',
    ok: above0,
    fix: 0.8,
    hint: 'color-under above 0',
  },
  trackPos: {
    key: 'trackAmt',
    ok: above0,
    fix: 0.4,
    hint: 'tracking error above 0',
  },
  vFreqHz: {
    key: 'vHold',
    ok: below1,
    fix: 0.5,
    hint: 'vertical hold below 1',
  },
  scDetuneKHz: {
    key: 'burstLock',
    ok: below1,
    fix: 0,
    hint: 'burst lock below 1',
  },
  audioSagUs: {
    key: 'hvRing',
    ok: above0,
    fix: 0.5,
    hint: 'supply ring above 0 (in Deflection)',
  },
  crtZoomX: magnified,
  crtZoomY: magnified,
  audioLoad: {
    key: 'audioSagUs',
    ok: above0,
    fix: 10,
    hint: 'bass → HV sag above 0',
  },
}

// One line per stage for the spine's hover text — the role of the stage in the
// signal path, so the map explains itself without opening anything.
const PHASE_BLURBS: Record<Phase, string> = {
  'Source A':
    'input A becoming a composite waveform: the encoder, the static generator, and the deck and cable this one signal arrives on',
  Mix: 'where the two signals meet: the mixer that combines them, the wipe and the PiP inset, and the character generator keying text over the program. Everything but the character generator needs a source B',
  Channel:
    'everything between the encoder and the aerial socket: the tape it was recorded on, the tuner it came through, and the cable it came down',
  Receiver:
    'a TV finding sync and decoding colour from whatever arrives: hold, deflection, the decoder',
  Screen: 'the tube itself: beam profile, phosphor persistence, shadow mask',
}

// The signal-path phases, in order — the spine the panel is browsed along.
// The browsable spine, derived straight from each group's `place` so a group's
// stage lives in one spot (the group) and can't drift from a parallel list.
// The 'b' and 'audio' groups carry no phase: both are branches that join the
// trunk from below rather than divisions of it, and they are named below.
export const PHASES = PHASE_ORDER.map(name => ({
  name,
  blurb: PHASE_BLURBS[name],
  groups: GROUPS.filter(g => g.place === name),
}))

// The head of the trunk, named here as well as in PHASE_ORDER because it is the
// one stage something asks for by identity without knowing the chain: it holds
// A's picker, so it is where a session with nothing patched in yet has to land.
//
// `satisfies` rather than a `: Phase` annotation, which would widen it to the
// whole union and take the literal type off `PICKER_STAGE_NAMES` below — the
// point of that list being that it names three stages and not any six.
export const SOURCE_A_STAGE = 'Source A' satisfies Phase

// The mixer's own stage, on the trunk: everything downstream of it carries both
// signals, so it is something the picture passes through rather than a fork off
// it. Named here as well as in PHASE_ORDER because two other things ask about
// it by identity — the map, which draws it inert while there is no B to mix,
// and the diagram, which opens the panel at it.
export const MIX_STAGE = 'Mix'

// The stretch between the encoder and the aerial socket, and the widest stage
// on the map: nine groups, where no other trunk stage has more than five. It
// was called 'Tape' until the count made the case against it — the tape is one
// of the things a recording came through, and RF / Tuner, Cable / Wiring and
// Ghosting & leakage are three of the others, so a box marked TAPE was a stage
// named after a third of itself and the reason a hunt for 'snow' or 'ghosting'
// went to the search box instead of the map.
//
// Named here as well as in PHASE_ORDER because the stored-state
// migration in usePanelNav asks for it by identity.
export const CHANNEL_STAGE = 'Channel' satisfies Phase

// Input B, which is a stage of the panel without being a Phase: the second
// signal joins the trunk rather than dividing it, so it hangs *below* the trunk
// on its own row and is opened by the same click. A sixth entry in PHASE_ORDER
// would have drawn B as something the picture passes through on its way from A.
//
// Where it joins is not a choice: feedA / feedB → mixB, so B arrives at Mix.
export const SOURCE_B_STAGE = 'Source B'
export const SOURCE_B_BLURB =
  'input B, the same rig again — what B is on its own, and the deck and cable it arrives on, before either reaches the mixer'

// Sound, which is a second branch off the trunk for the same reason B is one:
// it is something patched *in*, not something the picture passes through. Where
// it joins is not a choice either — every routing in the group lands inside the
// receiver (the two hold oscillators, the HV supply, the deflection yoke, the
// colour reference, the video input), so it climbs into the Receiver box rather
// than arriving at the head of the chain like a signal would.
//
// It used to be a section of its own at the foot of the sidebar, which is what a
// control group gets when the map has nowhere to put it: an entry you find by
// scrolling rather than by following the signal. Nothing about the mechanism
// asked for that — the map just had no vocabulary for a second thing joining.
export const SOUND_STAGE = 'Audio'
export const SOUND_JOIN: Phase = 'Receiver'
export const SOUND_BLURB =
  'a mic, a track, a clip’s own audio, or whatever this machine is playing, patched into the receiver. It detunes both hold oscillators, loads the HV supply, drives the deflection and turns the colour reference, so the sound disturbs the set and the picture moves with it'

// Where the picture is watched from, which is the one box on the map that is not
// a piece of the rig. It sits at the end because that is where it is: the signal
// leaves the glass and reaches an eye, and the magnifier is the lens in between.
// The clock controls ride with it because "how fast the rig is stepped" is the
// same kind of answer as "how close you are standing" — a viewing condition, not
// a fault. Nothing here is in the path, and that is the whole point of drawing
// it apart from the path.
export const VIEW_STAGE = 'View'
// The one stage it hangs off, named like SOUND_JOIN above rather than spelled
// out at the drawing: the arrow points *out* of the chain into it, because the
// picture the glass makes is what feeds it.
export const VIEW_JOIN: Phase = 'Screen'
export const VIEW_BLURB =
  'where the picture is watched from: the magnifier and where it is pointed, how fast the whole simulation is stepped, and the frame-rate lock. Nothing in here changes the signal, and a mutate is forbidden to touch any of it'

// The modulation bay, which is a stage of the panel and not a piece of the rig
// at all. Everything else on the map is somewhere the signal goes; this is a
// hand on the knobs — LFOs, drift and the audio envelope wiggling controls that
// are scattered down every one of the other stages.
//
// So it is drawn floating, wired to nothing. The honest drawing is a dotted line
// to all two hundred controls, which is a drawing of nothing; the honest
// simplification is a box that visibly does not touch the chain. That is also
// exactly what it is: a routing leaves the resting value where it is and moves
// the picture by moving the control, so no wire on this map is the one it takes.
//
// It was a section at the foot of the sidebar, under the map and above MIDI —
// permanently on screen, and folded shut for the session it wasn't wanted in.
// A box on the map costs the panel nothing while it is closed, which is the
// whole reason it moved: the map is where you go looking for a thing to open.
export const MOD_STAGE = 'Modulation'
export const MOD_BLURB =
  'LFOs, drift, sample-and-hold and the audio envelope move a control around where its slider sits, and can lock to the beat. The stab gate cuts the whole patch to stock or to a held setting and back. Patch a slot with the + mod button on any control row'

// What the bay answers to beyond its name and its blurb. Only the words a
// searcher would actually type that the prose above does not already carry —
// the blurb is matched in full, exactly as a slider's help text is.
//
// 'strobe' is the one this list exists for. It is what most people call the
// gate, it is the app's third thing by that name (the beam's blanking strobe on
// Screen, the mixer loop's strobe hold), and it is the only one of the three
// that lives in no group — so before this it was the one word that found two
// strobes and hid the one being asked for.
// 'stabs' as well as 'stab', because the row is *labelled* "stabs" and the word
// somebody types is the one they can see. `freeMatches` asks whether a keyword
// contains the query, so the longer form has to be the one listed — a search for
// "stabs" against the entry 'stab' finds nothing, which is the failure this list
// is here to stop rather than an instance of it.
export const MOD_KEYWORDS: readonly string[] = [
  'strobe',
  'stabs',
  'tempo',
  'bpm',
  'wobble',
  'flip',
  'held look',
  'held patch',
]

// The deck: the panel's second organization of controls it already has, filed by
// the gesture that moves them instead of by the mechanism that breaks. See
// Deck.tsx for the case — the short version is that the signal path is the right
// axis for almost everything and the wrong one for the twenty controls a hand
// moves *during* a take, which are scattered across three stages (Mix, Channel
// and the view) and want to be under one hand.
//
// So it is the second free box on the map, beside the bay, and for a reason that
// rhymes with the bay's: both are the hand rather than the rig. The bay is the
// hand you set running and leave; the deck is the hand that is on it now. Wiring
// either into the chain would be a lie of the same kind — what the deck is
// patched into is Mix, Channel and the view at once, which is three wires
// saying less than none.
//
// It was a section immediately above the map, folded shut by default, which put
// the performance surface behind a fold in the one part of the panel a
// performance never scrolls to. On the map it costs the resting sidebar nothing
// and sits where you already look for something to open.
export const DECK_STAGE = 'Deck'
export const DECK_BLURB =
  'the hand on it now: the transition lever and its wipe patterns, the DVE inset, the tape transport, the tracking knob and the hold that stops the frame dead. Every row here is the real row from the stage that owns it, with its MIDI bind and its help — gathered by the gesture that moves it rather than by where the fault happens'

// The stages headed by a picker — the three things that can be patched in, and
// so the three that decide what everything downstream of them is working on.
// Named as a set because two separate questions are answered off it and would
// otherwise be answered twice: which stages render a picker above their groups,
// and which boxes stay pressable while nothing is patched into them. A box you
// press to patch something in has to open even while it is drawn inert — that is
// the entire reason to press it.
//
// Mix is the stage this excludes and the reason the set is worth writing down:
// with no source B its every control is inert exactly like B's own, but there is
// no picker for "a second signal" to offer, only B's. So it is drawn inert and
// opens nothing, and it is the only box in the app that is both.
// Two shapes of the same list, because two different questions are asked of it.
// The names keep their literal types so `PickerStage` can key the record app.tsx
// builds its pickers in: adding a fourth picker there without adding it here is
// then a compile error rather than a fourth box that draws inert and never
// opens. The set is for the drawings, which hold a stage name as a plain string.
const PICKER_STAGE_NAMES = [
  SOURCE_A_STAGE,
  SOURCE_B_STAGE,
  SOUND_STAGE,
] as const
export type PickerStage = (typeof PICKER_STAGE_NAMES)[number]
export const PICKER_STAGES: ReadonlySet<string> = new Set(PICKER_STAGE_NAMES)

// What a box says while nothing is patched into it, in place of its blurb. One
// per inert stage, here rather than at either drawing, because the miniature and
// the full diagram both draw the same dead branch and had drifted into
// describing it two different ways — one of them still pointing at an `Input`
// section that no longer exists.
//
// The first is an instruction and the second an explanation, which is the same
// division `PICKER_STAGES` makes: you press SOURCE B to fix the state the hint
// describes, and there is nothing to press on Mix.
export const OFF_HINT: Readonly<Record<string, string>> = {
  [SOURCE_B_STAGE]:
    'no source B — click to pick one and mix a second signal into the chain',
  [MIX_STAGE]:
    'nothing to mix — the mixer, the wipe and the inset all need a second signal, so pick a source B',
}

// The groups behind an openable stage name — trunk, branch or loop. One lookup
// rather than four, so anything that opens a stage (the map, the palette, the
// panel's own nav) reaches one without knowing it is not a Phase.
export function stageGroups(name: string): Group[] {
  if (name === SOURCE_B_STAGE) return B_GROUPS
  if (name === SOUND_STAGE) return AUDIO_GROUPS
  if (name === VIEW_STAGE) return VIEW_GROUPS
  const loop = LOOP_STAGES.find(l => l.name === name)
  if (loop !== undefined) return loopGroups(loop.loop)
  return PHASES.find(p => p.name === name)?.groups ?? []
}

// Every control, in signal-path order. The one flattening of GROUPS.
export const ALL_SLIDERS = GROUPS.flatMap(g => g.sliders)

// Span/step lookup for the code that maps external values onto controls —
// MIDI CC scaling, modulation depth, mutation — none of which have the group
// walk in hand.
export const SLIDER_BY_KEY = new Map<ControlKey, SliderDef>(
  ALL_SLIDERS.map(s => [s.key, s]),
)

// Every control has exactly one slider (controls.test.ts holds that), so the
// lookup is total: callers get a SliderDef, not a maybe they have to paper over
// with the control key as a stand-in label.
export function sliderFor(key: ControlKey): SliderDef {
  const def = SLIDER_BY_KEY.get(key)
  if (def === undefined) throw new Error(`no slider defined for ${key}`)
  return def
}

// A value landed on a control's own step grid and inside its range. One
// definition, because the four call sites that need it (MIDI CC scaling, the
// mutator, preset blending, the magnifier's curved travel) had grown two
// conventions: half anchored the grid at `min`, half at zero. They agree only
// because every slider's bounds happen to be multiples of its step — a control
// that broke that would have quietly produced values the UI cannot show.
export function snapToStep(
  def: Pick<SliderDef, 'min' | 'max' | 'step'>,
  value: number,
): number {
  const stepped =
    def.step > 0
      ? def.min + Math.round((value - def.min) / def.step) * def.step
      : value
  // Trim the float dust the multiply leaves: matchPreset compares controls with
  // ===, so a 0.30000000000000004 reads as a look someone edited.
  return Number(clamp(stepped, def.min, def.max).toFixed(6))
}

// Controls that move where you are looking rather than what the signal does.
// Still bindable, but they rank last: a knob spent on the magnifier is a knob not
// spent on the picture. The frame lock belongs here for the same reason the
// magnifier does: it shapes how the picture is watched, and a mutate that
// randomly halved the frame rate would be yanking the viewer, not the signal.
//
// Every key in the View group, and it has to stay that way — the group said "these
// are the VIEW_KEYS" for a year while `timeScale` was not one of them, so the one
// control that stops the rig was the one thing in the group a mutate could reach.
// At `wild` that is 0.3 of its whole span per hit and the range bottoms out at a
// frozen frame, which presents exactly like the lost rendering step in ADR 0004:
// a still picture in a healthy tab, sending you after the GPU instead of a knob.
// The invariant is asserted in controls.test.ts rather than left to this comment.
export const VIEW_KEYS = new Set<ControlKey>([
  'crtZoom',
  'crtZoomX',
  'crtZoomY',
  'timeScale',
  'frameLock',
])

// Every control a jitter may touch: all of them but the view.
//
// Mutate shakes the signal path, not where you are looking at it — the
// magnifier's zoom and pan stay put, so a roll never yanks the frame.
//
// Below `VIEW_KEYS` and not beside `ALL_SLIDERS`, which is where it reads more
// naturally: a `const` is in its temporal dead zone until its own line runs, so
// evaluating this any earlier throws at import time — as every test in the app
// said at once when it was up there.
export const MUTATE_SLIDERS = ALL_SLIDERS.filter(s => !VIEW_KEYS.has(s.key))

// The same set again, kept in its circuits rather than flattened, and under the
// name of the circuit it came out of.
//
// Two callers want the grouping and one of them wants the name with it. The
// roll that crosses two looks (ui/mutate.ts › `crossover`) decides per circuit
// which look answers for that stage, so what it needs is the grouping, and the
// flat list above throws exactly that away. A stage's drift switch
// (ui/drift.ts) needs the same list for one named group, and a second copy of
// this filter is how the roll and the switch would come to disagree about what
// a stage is.
//
// Empty groups drop out — the view group is nothing but view keys, so filtering
// leaves it with no sliders, and a circuit with nothing in it is a coin flipped
// over nothing and a switch that would set nothing wandering.
export const MUTATE_CIRCUIT_BY_GROUP: ReadonlyMap<
  string,
  readonly SliderDef[]
> = new Map(
  GROUPS.map(
    g => [g.name, g.sliders.filter(s => !VIEW_KEYS.has(s.key))] as const,
  ).filter(([, sliders]) => sliders.length > 0),
)

export const MUTATE_CIRCUITS: readonly (readonly SliderDef[])[] = [
  ...MUTATE_CIRCUIT_BY_GROUP.values(),
]

// The two branches' groups — off the spine, but on the map: each hangs under
// the trunk and joins the stage it actually feeds. The mixer is no longer among
// them: it is the Mix stage, always drawn, so only what is patched into each
// branch decides whether the branch opens.
export const B_GROUPS = GROUPS.filter(g => g.place === 'b')
export const AUDIO_GROUPS = GROUPS.filter(g => g.place === 'audio')
export const VIEW_GROUPS = GROUPS.filter(g => g.place === 'view')

// A loop's own groups, in table order — one or two apiece, which is the whole
// point of the loops being three stages instead of one: pressing the run you
// can see running now brings up that machine and nothing else, where before it
// brought up all five groups of 'Feedback' and left you to find which two were
// the camera's.
export function loopGroups(loop: LoopPlace): Group[] {
  return GROUPS.filter(g => g.place === loop)
}

// The loops are deliberately *not* in here. They are off the spine as a
// placement, but every one of them is a look-maker of the first order, so they
// keep their place in the leading band of the auto-map ranking — where they sat
// as part of 'Feedback', in the same order.
const OFF_SPINE = new Set<Placement>(['b', 'audio', 'view'])
const automapSliders = [
  ...GROUPS.filter(g => !OFF_SPINE.has(g.place)),
  ...B_GROUPS,
  ...AUDIO_GROUPS,
  ...VIEW_GROUPS,
].flatMap(g => g.sliders)

// Controls in auto-map priority order. A controller has far fewer knobs than
// there are controls, so the ranking decides what a 64-knob device actually
// reaches: every look-maker first, then the view. Within
// each band the signal-path spine leads and the contextual source-B and audio
// groups follow, so the low banks land on what is always on screen. Bindings are
// stored by key, so re-ranking only changes what a fresh sweep assigns.
export const AUTOMAP_KEYS: ControlKey[] = [
  ...automapSliders.filter(s => !VIEW_KEYS.has(s.key)),
  ...automapSliders.filter(s => VIEW_KEYS.has(s.key)),
].map(s => s.key)
