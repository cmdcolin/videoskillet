// Circuit-bender's modulation sources: low-frequency oscillators and random
// walks standing in for the hands, LFOs, and photocells benders patch into
// pots. Pure per-frame state advanced at the frame rate; the engine maps the
// returned values onto controls at the uniform boundary, so presets, saved looks,
// and the UI keep the resting value.

import { clamp, clamp01 } from '../math'
import { Lorenz, valueNoise } from './noise'

import type { ModSlot } from '../controls'

export type ModSource =
  | 'sine'
  | 'triangle'
  | 'turn'
  | 'walk'
  | 'smooth'
  | 'hold'
  | 'lorenz'
  | 'level'
  | 'hit'
  | 'trig'
  | 'pull'
  | 'ring'
  | 'climb'
  | 'note'

// Sources with no oscillator behind them: the audio followers hand their
// current value straight through, so `rateHz` addresses nothing and the UI
// hides the rate control rather than offering a knob wired to nowhere.
// `trig` keeps its rate — see the envelope below, where the rate is how fast
// the decay runs rather than how often anything repeats.
export const PASS_THROUGH: ReadonlySet<ModSource> = new Set<ModSource>([
  'level',
  'hit',
  'climb',
  'note',
])

// Sources that only ever push one way. `update` below returns [-1, 1] for the
// six that wobble around the resting value and [0, 1] for these three, so what
// a depth means differs: a bipolar routing swings the control either side of
// where the slider rests, and one of these lifts it off that setting and lets
// it back. Written down here because it is a property of the wave and the UI
// keeps having to ask — a band drawn on the track, a note about a control
// parked at one end of its range.
export const UNIPOLAR: ReadonlySet<ModSource> = new Set<ModSource>([
  'turn',
  'level',
  'hit',
  'trig',
  'pull',
  'climb',
])

// The turn runs from rest up through the control's range at a steady rate and
// starts again, so at full depth it goes once round. The value it drives comes
// back in at the bottom of the range when it passes the top, which on a hue is
// the same colour: the only source that can keep a hue going round.
export const goesRound = (source: ModSource): boolean => source === 'turn'

// Where a routing leaves its control: held at the ends of its range, or for a
// turn carried round from the top to the bottom.
export const swungTo = (
  source: ModSource,
  value: number,
  min: number,
  max: number,
): number =>
  goesRound(source) && value > max
    ? value - (max - min)
    : clamp(value, min, max)

// The one-shot that pulls instead of pushes. Same envelope, same strike, same
// decay; the bay hands it to the engine with its depth negated (modSlots ›
// toEngineSlots), so everything from the swing to the link format carries one
// number and this set is the only place the direction is named.
export const PULLS: ReadonlySet<ModSource> = new Set<ModSource>(['pull'])

export const isOneShot = (source: ModSource): boolean =>
  source === 'trig' || source === 'pull' || source === 'ring'

// The ring is a one-shot that swings both ways: a sine at rateHz that starts at
// the strike and dies away, the way a degaussing coil's alternating field does.
// The envelope loses this fraction of rateHz per second, so every rate rings
// for the same number of cycles.
const RING_DECAY_PER_CYCLE = 0.35

// The climb builds over two bars and lets go on a downbeat. A sound that knows
// its bars hands over where it is in the phrase, and the climb follows that.
// For any other sound it counts hits: it rises a step on each one, reaches the
// top on the last hit of a run and drops to rest on the next, and it holds its
// step while the kick is out. A hit counts when the onset envelope rises
// through CLIMB_ON, and the next one counts after it has fallen below
// CLIMB_OFF.
export const CLIMB_HITS = 8
const CLIMB_ON = 0.5
const CLIMB_OFF = 0.25
// The share of the way to a new step the climb moves each frame.
const CLIMB_GLIDE = 0.2

// The note is a sequencer's pitch voltage: the sound that plays a melody hands
// over each note as it starts, from -1 at the lowest to 1 at the highest, and
// the voltage holds that note until the next one. It moves this share of the
// way to a new note each frame, a slide of about three frames.
const NOTE_GLIDE = 0.6

export interface ModWave {
  // Stable identity of the routing this wave belongs to. The caller compacts
  // its slot list before handing it over (an off or zero-depth slot is dropped),
  // so position is NOT identity: keyed by index, enabling slot 1 would hand
  // slot 2's accumulated phase over to it and restart slot 2 from zero — a
  // running LFO visibly jumps, and a Lorenz slot re-enters elsewhere on the
  // attractor.
  id: number
  source: ModSource
  rateHz: number
}

const DT = 1 / 60

// Per-routing oscillator state, continuous across frames.
interface WaveState {
  phase: number
  clock: number // unwrapped cycle count, for the aperiodic sources
  walk: number
  dest: number
  held: number
  lorenz: Lorenz
  // The one-shot envelope's level, 1 at the instant it is fired and decaying
  // from there. Held per routing like every other running quantity, so arming
  // and disarming a slot does not lose an envelope in flight.
  env: number
  // Cycles of the ring since its strike.
  ringCycles: number
  // The climb's hits so far in this run, its level, and whether the onset
  // envelope is still above the line from the hit it last counted.
  climbHits: number
  climb: number
  climbHigh: boolean
  note: number
}

// Where a wire-on-wire drive is kept between frames: `slot * 2` for a depth,
// `slot * 2 + 1` for a rate, both in the driven knob's own units. A Map so the
// engine needs no constant for how many slots the panel offers, and so an
// unpatched bay is one `size` check rather than a swept array.
export const driveAt = (slot: number, field: 'depth' | 'rate'): number =>
  slot * 2 + (field === 'depth' ? 0 : 1)

// This frame's bay, with last frame's drive folded into the knobs it landed on.
//
// Hands the list straight back when nothing drove anything, which is every
// session that has not reached for a wire — the copy is the frame path's only
// allocation here, so it is worth the check rather than mapping unconditionally.
export function driveSlots(
  slots: readonly ModSlot[],
  drive: ReadonlyMap<number, number>,
): readonly ModSlot[] {
  if (drive.size === 0) return slots
  return slots.map(s => {
    const dDepth = drive.get(driveAt(s.id, 'depth')) ?? 0
    const dRate = drive.get(driveAt(s.id, 'rate')) ?? 0
    if (dDepth === 0 && dRate === 0) return s
    return {
      ...s,
      // Clamped to the driven knob's own range, so a wire deep enough to push
      // depth past 1 parks there rather than inverting the wobble — the same
      // bargain a control row makes with a slider already at its end. A pull
      // carries its depth negated, and the wire drives its magnitude.
      depth:
        s.depth < 0 ? -clamp01(-s.depth + dDepth) : clamp01(s.depth + dDepth),
      // Floors at 0 rather than at the row's minimum: a wire is allowed to stop
      // an LFO dead, and a negative rate would walk the phase backwards past the
      // wrap `sample` detects a completed cycle with.
      rateHz: Math.max(0, s.rateHz + dRate),
    }
  })
}

export class ModState {
  // Keyed by ModWave.id, not position. A slot switched off keeps its state, so
  // switching it back on resumes rather than restarting.
  private waveState = new Map<number, WaveState>()

  // Routings whose envelope has been fired and not yet picked up by a frame,
  // against how hard each was struck. A trigger is an edge, and edges do not
  // survive being sampled at 60 Hz: a press between two frames has to still be
  // there when the next one runs, or firing from a button — or worse, from a
  // drummer — feels like it misses every few hits.
  //
  // It waits for the next frame and no longer: `update` empties this whether or
  // not a routing was there to collect it. An edge held indefinitely stops being
  // an edge and becomes a queue — press ⚡ on a slot that is parked, or whose
  // depth is at zero, and the press would sit here until the slot came back and
  // then fire an envelope nobody asked for, minutes later and at the velocity of
  // a hit they have forgotten making.
  private fired = new Map<number, number>()

  // Fire one routing's one-shot at `level`. `id` is ModWave.id — the slot's
  // identity, not its position — so a bay reordered between the press and the
  // frame still fires the envelope the finger was aimed at.
  //
  // The level is how hard it was struck, which is what makes a pad worth more
  // than a button: a note's velocity arrives here, so the same patch played
  // softly is a nudge and played hard is the whole excursion. The panel's own
  // buttons pass 1, since a click has no weight to report.
  fire(id: number, level = 1): void {
    this.fired.set(id, clamp01(level))
  }

  // Fire every routing that has an envelope on it. The performance gesture: one
  // key, and everything patched to a trigger hits together.
  fireAll(waves: readonly ModWave[], level = 1): void {
    for (const w of waves) if (isOneShot(w.source)) this.fire(w.id, level)
  }

  get ringing(): boolean {
    for (const s of this.waveState.values()) if (s.env > 0) return true
    return false
  }

  get loudest(): number {
    let env = 0
    for (const s of this.waveState.values()) env = Math.max(env, s.env)
    return env
  }

  // One value per wave: LFOs are bipolar [-1, 1] (a hand wiggling around the
  // resting setting), audio followers and the one-shot unipolar [0, 1] (a push
  // off it that comes back).
  update(
    waves: readonly ModWave[],
    level: number,
    hit: number,
    rand: () => number = Math.random,
    phrase: number | null = null,
    note: number | null = null,
  ): number[] {
    const out = this.sample(waves, level, hit, rand, phrase, note)
    // Whatever no routing collected above is dropped, not deferred — see the
    // note on `fired`. Called every frame, including the ones where the bay is
    // empty, so a press with nothing running to hear it dies on the next frame
    // rather than waiting for something to come back.
    this.fired.clear()
    return out
  }

  private sample(
    waves: readonly ModWave[],
    level: number,
    hit: number,
    rand: () => number,
    phrase: number | null,
    note: number | null,
  ): number[] {
    // Turns at one rate share a phase, whenever each was patched. A key hue and
    // the picture's hue trim turned together have to stay in step, or the key
    // comes off its backing.
    const turns = new Map<number, number>()
    return waves.map(w => {
      let s = this.waveState.get(w.id)
      if (s === undefined) {
        s = {
          phase: 0,
          clock: 0,
          walk: 0,
          dest: rand() * 2 - 1,
          held: rand() * 2 - 1,
          lorenz: new Lorenz(),
          env: 0,
          ringCycles: 0,
          climbHits: 0,
          climb: 0,
          climbHigh: false,
          note: 0,
        }
        this.waveState.set(w.id, s)
      }
      const prev = s.phase
      const ph = (prev + w.rateHz * DT) % 1
      s.phase = ph
      s.clock += w.rateHz * DT
      const wrapped = ph < prev // one source cycle completed this frame
      let v: number
      if (w.source === 'sine') {
        v = Math.sin(2 * Math.PI * ph)
      } else if (w.source === 'triangle') {
        v = 1 - 4 * Math.abs(ph - 0.5)
      } else if (w.source === 'turn') {
        const shared = turns.get(w.rateHz)
        if (shared === undefined) turns.set(w.rateHz, ph)
        else s.phase = shared
        v = s.phase
      } else if (w.source === 'walk') {
        // a new destination once per cycle, slewed toward — the aimless drift
        // of a hand resting on a bend point rather than a periodic wave
        if (wrapped) {
          s.dest = rand() * 2 - 1
        }
        v = s.walk + (s.dest - s.walk) * Math.min(1, 5 * w.rateHz * DT)
        s.walk = v
      } else if (w.source === 'smooth') {
        // interpolated value noise: a gentler, more organic drift than walk
        v = valueNoise(s.clock, w.id)
      } else if (w.source === 'hold') {
        // sample & hold: a fresh random step latched once per cycle, held flat
        if (wrapped) {
          s.held = rand() * 2 - 1
        }
        v = s.held
      } else if (w.source === 'lorenz') {
        // strange-attractor coordinate: aperiodic but structured
        v = s.lorenz.step(w.rateHz * DT)
      } else if (isOneShot(w.source)) {
        // One-shot envelope: struck to full on a trigger, decaying back to rest
        // on its own. The bay's other seven sources all answer "what is this
        // knob doing" continuously; this is the only one that answers "what did
        // you just do", which is why it is the source a hand plays rather than
        // sets up.
        //
        // Instant attack and exponential decay, so a fired envelope reads as a
        // hit and not a swell — and exponential rather than linear because the
        // tail is what makes several of them at different rates sound like one
        // gesture instead of a set of ramps ending at different times.
        const struck = this.fired.get(w.id)
        if (struck !== undefined) {
          // Struck *to* the level, not summed onto what is left: a re-hit while
          // the tail is still ringing is a fresh hit at that strength, which is
          // how a drum answers and how the previous envelope stops mattering.
          s.env = struck
          s.ringCycles = 0
        }
        // rateHz is the decay rate: 1 Hz falls to 1/e in a second, so the
        // existing rate slider (and its clock lock) reads as speed here the
        // same way it does everywhere else — faster is shorter.
        const decayHz =
          w.source === 'ring' ? w.rateHz * RING_DECAY_PER_CYCLE : w.rateHz
        s.env = s.env * Math.exp(-Math.max(decayHz, 0) * DT)
        // Below this it is inaudible and only costs float traffic; snapping to
        // rest also lets the routing settle exactly on the value the sliders
        // show rather than a hair off it forever.
        if (s.env < 1e-4) s.env = 0
        s.ringCycles += w.rateHz * DT
        v =
          w.source === 'ring'
            ? s.env * Math.sin(2 * Math.PI * s.ringCycles)
            : s.env
      } else if (w.source === 'note') {
        // With no melody playing the voltage settles back to the middle.
        s.note += ((note ?? 0) - s.note) * NOTE_GLIDE
        v = s.note
      } else if (w.source === 'climb' && phrase !== null) {
        s.climbHits = 0
        s.climb = phrase
        v = phrase
      } else if (w.source === 'climb') {
        if (!s.climbHigh && hit >= CLIMB_ON) {
          s.climbHigh = true
          s.climbHits = (s.climbHits + 1) % CLIMB_HITS
          if (s.climbHits === 0) s.climb = 0
        } else if (s.climbHigh && hit < CLIMB_OFF) {
          s.climbHigh = false
        }
        const step = s.climbHits / (CLIMB_HITS - 1)
        s.climb += (step - s.climb) * CLIMB_GLIDE
        v = s.climb
      } else {
        v = w.source === 'level' ? level : hit
      }
      return v
    })
  }
}
