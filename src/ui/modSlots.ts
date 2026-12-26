// The modulation patchbay, as data. Everything about slots that isn't React:
// what a routing is, how a stored one is repaired, and how the UI's view of the
// bay is turned into the flat list the render loop applies.
//
// Split out of ModSection because motion stopped being one panel section's
// private state: a preset carries it, a link carries it, undo restores it, and
// any control row can claim a slot. All of those need the same rules, and none
// of them should have to mount a section to get at them.

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { clamp } from '../core/math'
import {
  goesRound,
  PASS_THROUGH,
  PULLS,
  UNIPOLAR,
} from '../core/signal/modstate'
import { STAB_HZ_MAX } from '../core/signal/stab'
import { SLIDER_BY_KEY, sliderFor } from './controls'
import { SYNC_DIVISIONS } from './midi'

import type {
  BayField,
  BayKey,
  Controls,
  ModSlot,
  ModTarget,
} from '../core/controls'
import type { ModSource } from '../core/signal/modstate'
import type { StabPlan } from '../core/signal/stab'

// Eight rather than four: with a claim in every control row's ⋮, a slot is taken by
// asking rather than by opening a dedicated panel, and four ran out in about a
// minute of that.
export const N_SLOTS = 8

// A routing with no UI state in it: what is moving, driven by what, how fast
// and how far. Deliberately without min/max — those come from the control's own
// slider at apply time, so a routing stored in localStorage or pasted in a link
// can't pin a range that has since been retuned.
export interface ModRouting {
  target: ModTarget
  source: ModSource
  rateHz: number
  depth: number
  // Which SYNC_DIVISIONS entry the rate is locked to, if it is locked at all.
  //
  // Unlike the run switch this *is* part of the look and travels with a link: a
  // wobble on eighth notes is a statement about the patch, and the reader's own
  // tempo is what it should land against — which is the whole point of saying
  // it in beats rather than in Hz. `rateHz` rides along untouched underneath, so
  // a reader with no tempo at all still gets the rate it was authored at.
  syncDiv?: number
}

// A slot as the panel holds it: same fields, plus the off state. Position is
// identity — see normalizeSlots.
export interface UiSlot {
  target: ModTarget | '' // '' = slot off
  source: ModSource
  rateHz: number
  depth: number
  // The clock division this slot's rate is locked to — see ModRouting. Set, the
  // Hz above is what the slot falls back to rather than what it runs at, so
  // dropping the lock returns the rate you had dialed in before it.
  syncDiv?: number
  // Whether this routing is running, as opposed to whether it exists. A patch
  // you can park: `remove` throws the routing away and dragging depth to zero
  // throws away the depth you dialed in, so neither was a way to see the picture
  // without one wobble and then have it back the way it was.
  //
  // Deliberately *not* part of ModRouting, on the same rule the motion amount
  // follows: the routing is the look and the switch is a gesture, so a link
  // hands over the patch and leaves the reader to decide what runs. Absent from
  // a stored bay it reads as on, so every localStorage entry and every link
  // written before this existed still loads as a bay that moves.
  on: boolean
}

// What an unrouted slot holds, and what a row claims when it first asks for
// motion: slow enough to read as drift rather than flicker, deep enough that
// the picture visibly moves on the first click.
export const EMPTY_SLOT: UiSlot = {
  target: '',
  source: 'sine',
  rateHz: 0.5,
  depth: 0.2,
  on: true,
}

// Every source, with the name a picker gives it and the name it wears in the
// two characters a badge has. A record rather than a list, so a source cannot
// be looked up and come back missing — the old `find(...)?.label ?? value`
// left every readout carrying a fallback to the raw key.
const SOURCES: Record<ModSource, { label: string; short: string }> = {
  sine: { label: 'sine LFO', short: 'sine' },
  triangle: { label: 'triangle LFO', short: 'triangle' },
  turn: { label: 'full turn', short: 'turn' },
  walk: { label: 'random walk', short: 'walk' },
  smooth: { label: 'smooth noise', short: 'smooth' },
  hold: { label: 'sample & hold', short: 'S&H' },
  lorenz: { label: 'lorenz chaos', short: 'lorenz' },
  level: { label: 'audio level', short: 'audio level' },
  hit: { label: 'audio hit', short: 'audio hit' },
  trig: { label: 'one-shot (fire)', short: 'one-shot' },
  pull: { label: 'one-shot (pull)', short: 'pull' },
  ring: { label: 'one-shot (ring)', short: 'ring' },
  climb: { label: 'audio climb', short: 'audio climb' },
  note: { label: 'sequencer note', short: 'note' },
}

// The order the picker offers them in. The two one-shots last: everything
// above them answers "what is this knob doing" continuously, and they answer
// "what did you just do" — a different kind of thing from the eight drifts
// above them. `pull` is the same strike sent the other way, for the controls
// whose fault is a drop: a scan collapsing, a hold letting go. `ring` swings
// both sides of rest and dies away, for a coil or a bell.
// The note is left out: only the lab's step sequencer plays one.
const SOURCE_ORDER: ModSource[] = [
  'sine',
  'triangle',
  'turn',
  'walk',
  'smooth',
  'hold',
  'lorenz',
  'level',
  'hit',
  'trig',
  'pull',
  'ring',
  'climb',
]

// Which way a routing's depth is sent to the engine.
export const depthSign = (source: ModSource): number =>
  PULLS.has(source) ? -1 : 1

export const MOD_SOURCES = SOURCE_ORDER.map(value => ({
  value,
  label: SOURCES[value].label,
}))

export const sourceLabel = (source: ModSource) => SOURCES[source].label

export const RATE_MIN = 0.02
export const RATE_MAX = 10

// A wire landed on another wire.
//
// Every other target in this app is a knob on the rig — a bias, a delay, a
// supply. These eight-times-two are the knobs on the *hand*: how far a routing
// swings and how fast it runs, driven by a second routing. What it buys is the
// thing a single layer of modulation cannot do, which is stop: an LFO at a
// fixed depth is a machine, and an LFO whose depth is being walked by a slow
// random walk comes and goes like a fault that has not made its mind up.
//
// A depth wire is the one to reach for first. It costs nothing when the driven
// slot rests at zero — the wobble is simply absent until the driver brings it
// in — which is why `toEngineSlots` keeps a zero-depth routing alive when
// something is driving it, where it drops every other one.
//
// Ranges are the driven knob's own: depth is the [0,1] fraction its row shows,
// rate the [RATE_MIN, RATE_MAX] Hz its row shows. So `depth` on a wire means
// the same thing here as everywhere else — a fraction of the target's span.
export interface BayTargetDef {
  key: BayKey
  slot: number
  field: BayField
  label: string
  min: number
  max: number
}

// The keys themselves, written out rather than built, so a key is a literal
// from the moment it exists: composing one from `slot + 1` would need an
// assertion at every site to get back into the union, and an assertion is
// exactly the thing that would let `bayDepth9` through.
const DEPTH_KEYS = [
  'bayDepth1',
  'bayDepth2',
  'bayDepth3',
  'bayDepth4',
  'bayDepth5',
  'bayDepth6',
  'bayDepth7',
  'bayDepth8',
] as const
const RATE_KEYS = [
  'bayRate1',
  'bayRate2',
  'bayRate3',
  'bayRate4',
  'bayRate5',
  'bayRate6',
  'bayRate7',
  'bayRate8',
] as const

export const bayKeyFor = (slot: number, field: BayField): BayKey =>
  field === 'depth' ? DEPTH_KEYS[slot]! : RATE_KEYS[slot]!

export const BAY_TARGETS: readonly BayTargetDef[] = DEPTH_KEYS.flatMap(
  (depthKey, i) => [
    {
      key: depthKey,
      slot: i,
      field: 'depth' as const,
      label: `slot ${i + 1} depth`,
      min: 0,
      max: 1,
    },
    {
      key: RATE_KEYS[i]!,
      slot: i,
      field: 'rate' as const,
      label: `slot ${i + 1} rate`,
      min: RATE_MIN,
      max: RATE_MAX,
    },
  ],
)

// Keyed by plain string, so asking whether an untrusted one is in here needs no
// assertion — which is the whole job of the guard below.
const BAY_BY_KEY: ReadonlyMap<string, BayTargetDef> = new Map(
  BAY_TARGETS.map(d => [d.key, d]),
)

export const isBayKey = (t: string): t is BayKey => BAY_BY_KEY.has(t)

// Throws on a key that is not one, the same shape `sliderFor` has and for the
// same reason: every caller has already established that it holds one, so a
// missing entry is a bug rather than a state to handle.
export function bayDef(key: BayKey): BayTargetDef {
  const def = BAY_BY_KEY.get(key)
  if (def === undefined) throw new Error(`no bay knob for ${key}`)
  return def
}

export const bayDefFor = (t: ModTarget): BayTargetDef | undefined =>
  isBayKey(t) ? bayDef(t) : undefined

// Blank every wire onto a knob of an empty slot, and every wire onto theirs. An
// orphaned wire holds a slot of its own, shows nowhere but the bay, and drives
// whatever routing is next patched into the empty one. Slots it leaves alone
// keep their identity.
export function dropOrphans(slots: readonly UiSlot[]): UiSlot[] {
  let out = [...slots]
  for (let grew = true; grew;) {
    grew = false
    out = out.map(s => {
      const bay = s.target === '' ? undefined : bayDefFor(s.target)
      if (bay === undefined || out[bay.slot]!.target !== '') return s
      grew = true
      return EMPTY_SLOT
    })
  }
  return out
}

// Hand slot `at` back, with every wire hanging off it.
export const unpatch = (slots: readonly UiSlot[], at: number): UiSlot[] =>
  dropOrphans(slots.map((s, i) => (i === at ? EMPTY_SLOT : s)))

// Patch `routing` onto `key`: in place when a slot already drives it, so its
// phase carries, or into the first free slot. Null when every slot is busy.
export function patchSlot(
  slots: readonly UiSlot[],
  key: ModTarget,
  routing: Omit<ModRouting, 'target'>,
): UiSlot[] | null {
  const at = slots.findIndex(s => s.target === key)
  const claiming = at === -1
  const index = claiming ? slots.findIndex(s => s.target === '') : at
  if (index === -1) return null
  return slots.map((s, j) =>
    j === index
      ? // A fresh claim always runs; a patch to an existing routing keeps the
        // switch where it is, so changing a parked routing's rate from the
        // editor doesn't quietly start it up again.
        { ...s, ...routing, target: key, on: claiming ? true : s.on }
      : s,
  )
}

// What a routing is driving, named the way the bay names it. Every reader of a
// slot's target has to be able to say this — the strip, the slot head, the
// "who is holding the slots" note — and only some targets are sliders.
export const targetLabel = (t: ModTarget): string =>
  isBayKey(t) ? bayDef(t).label : sliderFor(t).label

// The stab gate as the panel holds it (see signal/stab.ts for the mechanism).
//
// In the bay rather than in DEFAULT_CONTROLS on purpose, and it is the decision
// worth understanding before moving it: a stab rate is not a setting on the
// signal path, it is a clock driving the whole board — the same family as the
// routings it sits with, and it wants the tempo row already at the top of this
// section. Making it a control instead would mean a slider in some GROUP (the
// panel gives every control exactly one row and a test holds that), which means a
// stage on the chain map for a thing that gates every stage; it would also have
// to be exempted from mutate and from the gate's own sweep to stock, since a
// control that cleans itself twice a second stops being a control.
export interface Stab {
  // Stabs per second. 0 is off — the look runs continuously, which is what every
  // session that has never touched this has, so it is also the resting value.
  hz: number
  // How long each stab lasts, in milliseconds. Absolute rather than a fraction of
  // the cycle: doubling the rate on a duty-cycle gate halves the hit, so the one
  // number a set wants to hold still is the one that would move.
  ms: number
  // Which SYNC_DIVISIONS entry the rate is locked to, if it is locked at all —
  // the same lock a slot's rate carries, and for a stronger reason. "Twice a
  // second" is already a musical statement, so a stab train is the thing in this
  // panel most worth locking to the beat.
  syncDiv?: number
  // The look at the far end of the gate, or absent for stock — which is what the
  // gate has always flipped to, and what every session that never holds one
  // gets. Held here rather than beside the saved looks because it is not a look
  // you are keeping, it is one end of a gate: it has no name, it is not in the
  // library, and dropping it puts the gate back to stabbing stock.
  //
  // A whole board rather than a preset name on purpose. What you want at the far
  // end is usually the look you just had — clean is the special case, not the
  // general one — and a name could only ever point at something authored.
  to?: Controls
  // The pulse as a share of the cycle rather than an absolute length, which is
  // the right number for a flip and the wrong one for a stab — PulsePlan.duty
  // carries the argument. Absent while the far end is stock, where `ms` is what
  // the row shows and what the gate runs on.
  duty?: number
}

// Off, at a length that reads as a hit rather than a flicker. 60ms is about four
// frames: long enough for the phosphor and the loops to take a visible bite out
// of the clean picture behind it, short enough that the clean side is what you
// are looking at.
export const DEFAULT_STAB: Stab = { hz: 0, ms: 60 }

// The rate a switch brings the gate on at, for the two surfaces that offer it
// without a slider — the look bar's menu and the ⌘K palette. Both exist because
// the gate is the one thing in the bay that needs no patching and was reachable
// only by opening the bay, which is a box on the map you have to know is there.
//
// Twice a second against `DEFAULT_STAB.ms` of 60 leaves the clean signal on
// screen 88% of the time: unmistakably a gate rather than a look, and slow
// enough to read what each stab actually pokes through. Every rate above it is a
// drag on the row this switch is there to find.
export const STAB_ON_HZ = 2
export const STAB_MS_MIN = 8
export const STAB_MS_MAX = 400

// The flip's share of the cycle, and where a fresh hold lands: half and half,
// which is what "flip between two looks" means before you bias it either way.
// Neither end goes to zero — a gate that spends none of its cycle at one end is
// a gate that is off, and the rate row is where you say that.
export const DUTY_MIN = 0.05
export const DUTY_MAX = 0.95
export const DEFAULT_DUTY = 0.5

// Whether the gate is flipping between two looks rather than stabbing stock.
// One predicate rather than `stab.to !== undefined` spelled out at each of the
// six places that ask, because every one of them is asking the same question and
// two of them phrase the answer for a human.
export const gateFlips = (stab: Stab): boolean => stab.to !== undefined

// The gate as the engine takes it: the resolved rate, and the length in whichever
// of the two ways this gate is dialed. Built here rather than in the hook so the
// one rule that matters — a duty only rides along while there is a look to flip
// to — is a testable statement rather than a spread in an effect.
//
// A duty left on a gate whose look has been dropped would make the stab's length
// row a lie: the row would read 60ms while the gate ran at half the cycle.
export function gatePlan(stab: Stab, hz: number): StabPlan {
  return gateFlips(stab) && stab.duty !== undefined
    ? { hz, ms: stab.ms, duty: stab.duty }
    : { hz, ms: stab.ms }
}

// What the bay is holding: the number the map's MODULATION box wears its amber
// for, and the clause that says what the number counts.
//
// Both, from one function, because the number alone is the mark a *stage of the
// rig* wears — "3 controls off stock" — and that is the wrong sentence about a
// bay. Nothing here is a control moved off its resting value: they are slots
// with something patched into them, and the count is what the section header's
// dot used to say while the bay was a fold in the sidebar.
//
// The gate counts, and it is the reason this is a function rather than a
// `.length`: it is the one thing in the bay that moves the picture without
// occupying a slot, so a box drawn idle while the whole board is being cut in
// and out four times a second would leave the panel's most visible effect with
// nothing anywhere pointing at where it lives. It is also why the clause is
// built here rather than at the two drawings — "2 slots patched" is a lie when
// one of the two is the gate, and that is exactly the kind of thing two callers
// phrase differently.
//
// A parked routing (`on: false`) still counts, on the same rule: it is patched,
// it is holding a slot, and the switch that restarts it is inside the bay.
export interface BayLoad {
  n: number
  // Reads as a clause on its own — "2 slots patched" — because both drawings
  // drop it into a sentence of theirs: the box's hover puts it in brackets after
  // the blurb, the stage heading puts it in front of what a click would do.
  // Empty when the bay is holding nothing, which is also when neither draws it.
  say: string
}

export function bayLoad(slots: readonly UiSlot[], stab: Stab): BayLoad {
  const patched = slots.filter(s => s.target !== '').length
  const gate = stab.hz > 0
  const slotsSay = `${patched} slot${patched === 1 ? '' : 's'} patched`
  // Which gate it is, because the two do visibly different things and the box on
  // the map is the only thing pointing at either. "The stab gate running" over a
  // board flipping between two full looks would be the drawing describing the
  // feature this gate used to be.
  const gateSay = gateFlips(stab)
    ? 'the board flipping against a held one'
    : 'the stab gate running'
  return {
    n: patched + (gate ? 1 : 0),
    say: !gate
      ? patched === 0
        ? ''
        : slotsSay
      : patched === 0
        ? gateSay
        : `${slotsSay}, and ${gateSay}`,
  }
}

// What the gate runs at: the tempo-derived rate while it is locked and something
// is providing a tempo, the dialed Hz otherwise. Same rule (and the same reason)
// as slotRate above, except that 0 stays 0 — an off gate that a tempo lock could
// silently start is a gate that turns itself on.
export function stabRate(stab: Stab, bpm: number | null): number {
  const div = stab.syncDiv
  return div === undefined || bpm === null || stab.hz === 0
    ? stab.hz
    : clamp(bpm / 60 / SYNC_DIVISIONS[div]!.beats, 0, STAB_HZ_MAX)
}

// What the gate is running at once the freeze has had its say — which is the
// number the "stabs" row reads, and the whole board's cutting rate.
//
// The freeze has to mean it. `❚❚` says "hold everything still", and a gate still
// cutting the whole board in and out four times a second while the wobbles are
// stopped would make that a lie — so the motion amount gates the stabs as an
// on/off rather than scaling them, since half a stab is just a shorter stab and
// the length is already a knob.
//
// Its own function rather than an expression inside the hook because this is the
// rule the row reads *back*: while it answered 0, the slider sat at 0 however far
// it was dragged, and there was nothing here for a test to hold. The fix for that
// lives at the write end (useModSlots lifts the freeze when the gate is dialed
// on), so what this owes the tests is the reading: frozen is 0, and a lock still
// beats the dial.
export function gateRate(
  stab: Stab,
  master: number,
  bpm: number | null,
): number {
  return master === 0 ? 0 : stabRate(stab, bpm)
}

// Off → each division → off: the cycle the ♩ walks, wherever it is pressed.
//
// One definition rather than one per thing that carries a lock, on the rule
// `math.ts` states about `wrap`: the step off the end of the list is where the
// sign error hides, and a second copy is a second place for it to hide. The
// two callers below name the shape they hand it, so the lock stays a field on
// a slot and on a gate rather than becoming a type either has to know about.
//
// The dialed rate rides along untouched — `rateHz` on a slot, `hz` on the gate
// — so it is what comes back at the end of the cycle.
const withNextDivision = <T extends { syncDiv?: number }>(o: T): T => {
  const next = o.syncDiv === undefined ? 0 : o.syncDiv + 1
  if (next < SYNC_DIVISIONS.length) return { ...o, syncDiv: next }
  const free = { ...o }
  delete free.syncDiv
  return free
}

export const withNextStabSync = (stab: Stab): Stab => withNextDivision(stab)

// A stored board, or null if it isn't one. Every key is taken from
// CONTROL_KEYS and defaulted, so a look held before a control existed loads with
// that control at stock rather than undefined — which would otherwise reach the
// engine as a NaN uniform and take the picture out on the far half of every
// cycle. Unknown keys in the stored object are dropped by construction.
//
// Null rather than DEFAULT_CONTROLS for junk, and the distinction is the point:
// stock *is* a valid far board, so "this isn't a board" and "this board is
// stock" have to stay different answers or a corrupted entry would silently
// become a working flip to clean.
export function readBoard(raw: unknown): Controls | null {
  if (typeof raw !== 'object' || raw === null) return null
  const board = { ...DEFAULT_CONTROLS }
  for (const k of CONTROL_KEYS) {
    const v = field(raw, k)
    if (typeof v === 'number' && Number.isFinite(v)) board[k] = v
  }
  return board
}

// A stored duty, as the patch to spread — the same shape syncDivision hands
// back, and for the same reason: "not flipping" has to stay an *absent* key
// rather than an undefined one that survives a JSON round-trip.
function storedDuty(v: unknown): { duty: number } | null {
  return typeof v === 'number' && Number.isFinite(v)
    ? { duty: clamp(v, DUTY_MIN, DUTY_MAX) }
    : null
}

// A stored gate, or the default if it isn't one. Field-checked for the same
// reason readSlot is: localStorage is an untrusted string, and a stored `null`
// used to take the whole app down at mount.
export function readStab(raw: unknown): Stab {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_STAB
  const hz = field(raw, 'hz')
  const ms = field(raw, 'ms')
  const to = readBoard(field(raw, 'to'))
  return {
    hz:
      typeof hz === 'number' && Number.isFinite(hz)
        ? clamp(hz, 0, STAB_HZ_MAX)
        : DEFAULT_STAB.hz,
    ms:
      typeof ms === 'number' && Number.isFinite(ms)
        ? clamp(ms, STAB_MS_MIN, STAB_MS_MAX)
        : DEFAULT_STAB.ms,
    ...syncDivision(field(raw, 'syncDiv')),
    // Both only where there is a look to flip to. A duty with no far board is
    // the state `gatePlan` refuses to build a plan from, so letting one back in
    // off storage would put that disagreement one reload away.
    ...(to === null ? null : { to, ...storedDuty(field(raw, 'duty')) }),
  }
}

// The schema lookups, written to hand back the typed value rather than to
// assert one: a link and a localStorage entry are both untrusted strings, and
// "is this in the table" is the only honest way to find out what they name.
export function modTarget(v: unknown): ModTarget | null {
  for (const key of SLIDER_BY_KEY.keys()) {
    if (key === v) return key
  }
  return typeof v === 'string' && isBayKey(v) ? v : null
}

export function modSource(v: unknown): ModSource | null {
  return MOD_SOURCES.find(s => s.value === v)?.value ?? null
}

const field = (o: object, k: string): unknown =>
  k in o ? Reflect.get(o, k) : undefined

// A stored/pasted division index, as the patch to spread onto a slot: `{syncDiv}`
// when the list has one there, null when it doesn't. Handing back the patch
// rather than the number keeps "unlocked" as an *absent* key everywhere — a slot
// carrying `syncDiv: undefined` would survive JSON round-trips as a key that
// `'syncDiv' in slot` answers yes to and every reader has to re-check.
export function syncDivision(v: unknown): { syncDiv: number } | null {
  return typeof v === 'number' &&
    Number.isInteger(v) &&
    v >= 0 &&
    v < SYNC_DIVISIONS.length
    ? { syncDiv: v }
    : null
}

// What a slot's LFO actually runs at: the tempo-derived rate while it is locked
// to a division and something is providing a tempo, and the dialed Hz otherwise
// — including while a lock is set but no tempo is known, so unplugging the clock
// leaves the wobble where it was rather than stopping it.
//
// Clamped to the rate slider's own range: at 200 BPM a 1/16 lock asks for 13Hz,
// which is past what the slot can hold, and a rate the readout can't show is a
// slot that looks unlocked while running.
export function slotRate(slot: UiSlot, bpm: number | null): number {
  const div = slot.syncDiv
  return div === undefined || bpm === null
    ? slot.rateHz
    : clamp(bpm / 60 / SYNC_DIVISIONS[div]!.beats, RATE_MIN, RATE_MAX)
}

export const withNextSync = (slot: UiSlot): UiSlot => withNextDivision(slot)

// One rate, as a row says it: two decimals at the drift end of the range, no
// trailing zeros at the buzz end.
const hzText = (hz: number) => `${Number(hz.toFixed(3))}Hz`

// Everything a routed row shows about the routing on it, built in one place for
// the two kinds of row that can hold one — a control, and one of the bay's own
// knobs. They are driven by the same kind of thing and must not describe it in
// two voices.
export interface ModPatch {
  // Beside the value, in the width a badge gets.
  reading: string
  // The same routing at tooltip length.
  detail: string
  // What the engine will swing the target by, as the fraction of the row's own
  // range it works in (pipeline.ts › applyMod): the dialed depth scaled by the
  // motion amount, so the freeze collapses every band on the board at once and
  // the fader narrows them together.
  depth: number
  // Which way that swing goes from where the slider rests — see modstate's
  // UNIPOLAR. A wobble covers both sides of the resting value; a follower or a
  // struck envelope lifts it off that setting and lets it back.
  bipolar: boolean
  // Whether it comes back in at the bottom of the range past the top.
  round: boolean
}

export const modPatch = (
  slot: UiSlot,
  bpm: number | null,
  master: number,
): ModPatch => ({
  reading: modReading(slot, bpm),
  detail: modDetail(slot, bpm),
  depth: slot.depth * master * depthSign(slot.source),
  bipolar: !UNIPOLAR.has(slot.source),
  round: goesRound(slot.source),
})

// What a routing is, in the width of a badge: what is driving the control and
// how fast it is running. A patched row used to read the same whether a slow
// walk or a 6Hz buzz was on it — `mod` said that something was moving and the
// only way to find out what was to open the editor, which is a click to answer
// a question the row could have answered by standing there.
//
// The rate is the one that is running, so a beat lock reads as the beat: `♩1/4`
// is what the slot is doing, where the Hz it works out to is arithmetic the
// reader would have to undo to get back to the division they set. With no tempo
// yet the lock isn't running, so the dialed Hz is the honest number.
//
// A follower has no rate at all (modstate.ts › PASS_THROUGH), so it says its
// name and stops rather than quoting a number that addresses nothing.
export function modReading(slot: UiSlot, bpm: number | null) {
  const div = slot.syncDiv
  const short = SOURCES[slot.source].short
  return PASS_THROUGH.has(slot.source)
    ? short
    : div !== undefined && bpm !== null
      ? `${short} ♩${SYNC_DIVISIONS[div]!.label}`
      : `${short} ${hzText(slot.rateHz)}`
}

// The same routing at tooltip length, where there is room for the source's full
// name, the tempo behind a lock, and the depth — the third number of the three
// that decide what a wobble looks like, and the one a badge has no width for.
export function modDetail(slot: UiSlot, bpm: number | null) {
  const div = slot.syncDiv
  const rate = PASS_THROUGH.has(slot.source)
    ? ''
    : div !== undefined && bpm !== null
      ? ` at ♩${SYNC_DIVISIONS[div]!.label} of ${bpm.toFixed(1)} BPM (${hzText(slotRate(slot, bpm))})`
      : ` at ${hzText(slot.rateHz)}`
  const def =
    slot.target === '' || isBayKey(slot.target)
      ? undefined
      : SLIDER_BY_KEY.get(slot.target)
  const reach =
    def === undefined || slot.depth === 0
      ? ''
      : ` (${UNIPOLAR.has(slot.source) ? (PULLS.has(slot.source) ? '−' : '+') : '±'}${sig(slot.depth * (def.max - def.min))}${def.unit})`
  return `${SOURCES[slot.source].label}${rate}, swinging ${depthPct(slot.depth)} of the row’s range${reach}`
}

const sig = (v: number) => String(Number(v.toPrecision(2)))

// Whole percent reads a crystal wander of ±20 Hz on the ±200 kHz detune
// slider as 0%, so a depth under 1% keeps two significant digits.
export const depthPct = (depth: number) =>
  depth === 0 || Math.abs(depth) >= 0.01
    ? `${Math.round(depth * 100)}%`
    : `${sig(depth * 100)}%`

// One stored/pasted entry, or null if it isn't one. Field-checked rather than
// trusted: `readArray` guards the parse, not the shape, and a stored `[null]`
// used to throw out of the loader at mount and take the whole app with it.
function readSlot(raw: unknown): UiSlot | null {
  if (typeof raw !== 'object' || raw === null) return null
  const rawTarget = field(raw, 'target')
  const target = rawTarget === '' ? '' : modTarget(rawTarget)
  const source = modSource(field(raw, 'source'))
  const rateHz = field(raw, 'rateHz')
  const depth = field(raw, 'depth')
  if (target === null || source === null) return null
  if (typeof rateHz !== 'number' || !Number.isFinite(rateHz)) return null
  if (typeof depth !== 'number' || !Number.isFinite(depth)) return null
  return {
    target,
    source,
    rateHz: clamp(rateHz, RATE_MIN, RATE_MAX),
    depth: clamp(depth, 0, 1),
    // A lock on a division this build no longer has is dropped rather than
    // kept, on the same rule useClockSync's loader follows: every read of it
    // indexes straight into SYNC_DIVISIONS, so a stale index would throw at the
    // first frame instead of degrading to a free-running rate.
    ...syncDivision(field(raw, 'syncDiv')),
    // Only an explicit `false` parks a routing. Anything else — a bay stored
    // before the switch existed, a link's ModRouting, a hand-edited entry — is
    // a routing that should run, and reading it as parked would silently stop
    // every wobble a returning user had patched.
    on: field(raw, 'on') !== false,
  }
}

// Pad a stored bay out to N_SLOTS, blanking bad entries **in place**.
//
// Position is what ModState keys a wave's phase and noise seed by, so a stale
// entry must leave a hole rather than be filtered out: compacting and then
// padding (which is what this used to do) hands slot 2's running phase to slot
// 1 and restarts everything below it — a Lorenz slot re-enters somewhere else
// on the attractor and every LFO jumps, for the sake of one dead routing.
export function normalizeSlots(stored: readonly unknown[]): UiSlot[] {
  return dropOrphans(
    Array.from(
      { length: N_SLOTS },
      (_, i) => readSlot(stored[i]) ?? EMPTY_SLOT,
    ),
  )
}

// The bay as the render loop takes it: off and zero-depth slots dropped, the
// target's live range attached, and the slot's position carried along as `id`.
//
// The id has to travel because this list is compacted: keyed by index into the
// compacted list, switching one slot off would hand its neighbour's accumulated
// phase over and restart the rest.
//
// `master` scales every depth at once — the motion amount. At 0 nothing routes,
// so the loop skips modulation entirely and every wave holds its phase, which
// is what makes the freeze resume rather than restart.
//
// `bpm` is what a clock-locked slot's rate is derived from. Resolved here rather
// than written into the slot so the lock stays a lock: the tempo moves, every
// locked rate follows it, and nothing has to write the bay back on each tick.
export function toEngineSlots(
  slots: readonly UiSlot[],
  master = 1,
  bpm: number | null = null,
): ModSlot[] {
  // Which slots have a wire on one of their own knobs, so a routing resting at
  // zero depth is kept rather than dropped: its depth is about to be driven,
  // and dropping it would mean the driver had nothing to bring in. A rate wire
  // does not save a slot — a routing at zero depth is silent however fast it
  // runs — so only the depth wires count here.
  const driven = new Set(
    slots.flatMap(s => {
      const def = s.target === '' || !s.on ? undefined : bayDefFor(s.target)
      return def?.field !== 'depth' || s.depth * master === 0 ? [] : [def.slot]
    }),
  )
  return slots.flatMap((s, id): ModSlot[] => {
    if (s.target === '' || !s.on) return []
    const depth = s.depth * master * depthSign(s.source)
    const bay = bayDefFor(s.target)
    if (bay !== undefined) {
      // A wire onto its own slot would be a routing driving how far it swings
      // by how far it swings. One frame of lag makes that stable rather than
      // circular, so it is refused for being unreadable rather than unsafe:
      // nothing on the row could say what the number under your finger meant.
      return depth === 0 || bay.slot === id
        ? []
        : [
            {
              id,
              source: s.source,
              rateHz: slotRate(s, bpm),
              depth,
              target: bay.key,
              bay: { slot: bay.slot, field: bay.field },
              min: bay.min,
              max: bay.max,
            },
          ]
    }
    const def = isBayKey(s.target) ? undefined : SLIDER_BY_KEY.get(s.target)
    return def === undefined || (depth === 0 && !driven.has(id))
      ? []
      : [
          {
            id,
            source: s.source,
            rateHz: slotRate(s, bpm),
            depth,
            target: def.key,
            min: def.min,
            max: def.max,
          },
        ]
  })
}

// Whether two bays are patched the same way, slot for slot — position
// included, since position is identity here.
//
// The walk does not normally ask (`sameLook` in useMix compares controls and
// says why), and this exists for the one gesture that changes the bay and
// nothing else: a motion roll would otherwise be a step the walk could not tell
// from no step at all, so pressing it twice would leave only the first roll
// reachable.
// Whether two gates are dialed the same way. Sibling of `sameBay`, asked by the
// same walk and for the same reason — the reset is a gesture that stops the
// gate, so a walk that could not tell two gates apart would step back onto a
// board with the stab silently gone.
//
// `to` by reference, which is exact here rather than lax: the held board is a
// snapshot taken once by `holdLook` and never edited, so two gates share one
// only by being the same hold. Comparing all ~230 values instead would answer
// the same question at every entry in the walk.
export function sameGate(a: Stab, b: Stab): boolean {
  return (
    a.hz === b.hz &&
    a.ms === b.ms &&
    a.syncDiv === b.syncDiv &&
    a.duty === b.duty &&
    a.to === b.to
  )
}

export function sameBay(a: readonly UiSlot[], b: readonly UiSlot[]): boolean {
  return (
    a.length === b.length &&
    a.every((s, i) => {
      const o = b[i]!
      return (
        s.target === o.target &&
        s.source === o.source &&
        s.rateHz === o.rateHz &&
        s.depth === o.depth &&
        s.syncDiv === o.syncDiv &&
        s.on === o.on
      )
    })
  )
}

// A bay from a preset's or a link's routings: positional, padded, capped.
export function routingsToSlots(mod: readonly ModRouting[]): UiSlot[] {
  return normalizeSlots(mod.slice(0, N_SLOTS))
}

// What the look is made of, for a link or a saved look. A *parked* routing is still
// a routing and goes in: the patch is the look, the switch is a gesture on top
// of it (the same division the motion amount is on the wrong side of the URL
// for), so a link carries the routing and the browser that threw the switch is
// the one that remembers it — see loadSlots.
export function slotsToRoutings(slots: readonly UiSlot[]): ModRouting[] {
  // A wire onto another wire names its target by position, and this list is
  // compacted — so an empty slot above the driven one would leave the link
  // pointing at whatever slid up into its place. Positions are worked out
  // first, then every bay target is rewritten to the position it will land on.
  const keptDepth = new Set(
    slots.flatMap(s => {
      const def =
        s.target === '' || s.depth === 0 ? undefined : bayDefFor(s.target)
      return def?.field !== 'depth' ? [] : [def.slot]
    }),
  )
  const keep = slots.map(
    (s, i) => s.target !== '' && (s.depth > 0 || keptDepth.has(i)),
  )
  const at = new Map<number, number>()
  keep.forEach((k, i) => {
    if (k) at.set(i, at.size)
  })
  return slots.flatMap((s, i): ModRouting[] => {
    if (!keep[i] || s.target === '') return []
    const bay = bayDefFor(s.target)
    // A wire whose driven routing did not survive the compaction is dropped
    // with it: the alternative is a link that arrives pointing at an empty
    // slot, which reads as a wobble that does nothing.
    const moved = bay === undefined ? undefined : at.get(bay.slot)
    if (bay !== undefined && moved === undefined) return []
    return [
      {
        target: bay === undefined ? s.target : bayKeyFor(moved!, bay.field),
        source: s.source,
        rateHz: s.rateHz,
        depth: s.depth,
        ...(s.syncDiv === undefined ? {} : { syncDiv: s.syncDiv }),
      },
    ]
  })
}
