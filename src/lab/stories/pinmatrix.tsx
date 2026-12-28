import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { isOneShot, UNIPOLAR } from '../../core/signal/modstate'
import {
  Button,
  LabChoice,
  ResetButton,
  sourceLabel,
  targetLabel,
} from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { useDeckB } from '../deck'
import { DrumKeys } from '../DrumKeys'
import { FAST, SONG, STEPS as STEPS_TRACK, withDrums } from '../drumMachine'
import { flagCodec, numberCodec, slugCodec } from '../hashParams'
import styles from '../lab.module.css'
import { labApi } from '../labApi'
import {
  COLOUR_IN_THE_DARK,
  STEADY_TAPE,
  TUBE_CAMERA,
  wear,
  wobble,
} from '../looks'
import { Extra } from '../more'
import { useMore } from '../moreContext'
import { AUTO_LOOP_MIX, autoStep, startAuto } from '../pinAuto'
import { FIRST_NOTE, noteName, readPinMidi } from '../pinMidi'
import { followsBeat, followsSteps, PIN_PATCHES } from '../pinPatches'
import { Range } from '../Range'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { StepGrid } from '../StepGrid'
import { useHashState } from '../useHashState'
import { watcherOn } from '../watch'

import type {
  ControlKey,
  Controls,
  ModSlot,
  ModTarget,
} from '../../core/controls'
import type { ModSource } from '../../core/signal/modstate'
import type { Voice } from '../../core/signal/songscore'
import type { Drums } from '../drumMachine'
import type { Codec } from '../hashParams'
import type { PinsApi } from '../labApi'
import type { Routing, StoryProps } from '../story'
import type { CSSProperties } from 'react'

interface Source {
  slug: string
  name: string
  source: ModSource
  // The rate knob's travel. The kick has no knob: the drum sets its rate.
  rate?: { min: number; max: number; start: number }
  // A one-shot struck by the loop's hats, where the others answer its clap.
  onHat?: boolean
  pin: string
}

// The patch board's voltage sources. Each one has its own pin
// colour, as the Synthi's white, red and green pins told the patcher what a
// pin carried. The envelope and the ring both wait for a strike: the envelope
// pushes a knob one way and lets it back, and the ring swings it both ways
// and dies away. While one of the lab's loops plays, its clap or snare
// strikes them too. The hat is an envelope with a short decay that the loop's
// hats strike. The note is the acid line's pitch, held from one note to the
// next, so a knob on it steps up and down with the tune. The climb counts
// kicks: it rises a step on each of eight and drops to rest on the next, so a
// knob builds over two bars.
const SOURCES: readonly Source[] = [
  {
    slug: 'walk',
    name: 'Random walk',
    source: 'walk',
    rate: { min: 0.1, max: 3, start: 0.5 },
    pin: '#ece6d6',
  },
  {
    slug: 'hold',
    name: 'Sample and hold',
    source: 'hold',
    rate: { min: 0.1, max: 3, start: 1 },
    pin: '#d65aa8',
  },
  {
    slug: 'chaos',
    name: 'Chaos',
    source: 'lorenz',
    rate: { min: 0.1, max: 2, start: 0.4 },
    pin: '#3d9a4f',
  },
  {
    slug: 'env',
    name: 'Envelope',
    source: 'trig',
    rate: { min: 0.5, max: 4, start: 1.5 },
    pin: '#e7b324',
  },
  {
    slug: 'ring',
    name: 'Ring',
    source: 'ring',
    rate: { min: 1, max: 6, start: 2 },
    pin: '#d9552e',
  },
  {
    slug: 'kick',
    name: 'Kick',
    source: 'hit',
    pin: '#3f6fd6',
  },
  {
    slug: 'hat',
    name: 'Hat',
    source: 'trig',
    rate: { min: 3, max: 15, start: 8 },
    onHat: true,
    pin: '#5ec4c9',
  },
  {
    slug: 'note',
    name: 'Note',
    source: 'note',
    pin: '#9bc94a',
  },
  {
    slug: 'climb',
    name: 'Climb',
    source: 'climb',
    pin: '#8e6ad6',
  },
]

interface Destination {
  slug: string
  name: string
  key: ControlKey
  // How far one pin swings the knob, as a share of the knob's travel.
  depth: number
  // The depth a kick pin uses in place of depth, where the kick's envelope
  // would hold the knob at its end for the whole beat.
  kickDepth?: number
  range: readonly [number, number]
}

// The knobs a pin reaches on the rig. Each depth is set by render so one pin
// changes the picture hard while the picture mostly holds. A pin never takes
// a knob past its range, so the range also sets which way a knob can go:
// Punch in only magnifies. The set swaps polarity once Negative passes
// halfway, and its depth is high enough that a slow source flips the picture
// at once. On the kick that depth would hold the picture negative until the
// next kick, so a kick pin flips it for about seven frames and lets it back. Loop
// lines moves the colour loop's return up or down the frame by whole lines,
// Sound hue turns the colour with the sound's own waveform, and Enhancer
// closes a loop round a video enhancer, which draws the picture in relief.
// Camera trails mixes more of the camera's re-filmed picture into the set,
// so a kick on it fills the frame with trails that fade by the next kick.
// Copies works on a rig with a keyer filling from the frame store: its depth
// is negative, so a pin takes the clip out of the fill and the store's copies
// of the cutout stay for longer.
const DESTINATIONS: readonly Destination[] = [
  {
    slug: 'gain',
    name: 'Loop gain',
    key: 'cfbGain',
    depth: 0.05,
    range: [-3, 3],
  },
  {
    slug: 'lines',
    name: 'Loop lines',
    key: 'cfbLines',
    depth: 0.02,
    range: [-240, 240],
  },
  {
    slug: 'camera',
    name: 'Camera pan',
    key: 'fbShiftX',
    depth: 0.05,
    range: [-1, 1],
  },
  {
    slug: 'turn',
    name: 'Camera turn',
    key: 'fbRotateDeg',
    depth: 0.01,
    range: [-180, 180],
  },
  {
    slug: 'zoom',
    name: 'Camera zoom',
    key: 'fbZoom',
    depth: 0.012,
    range: [0.2, 4],
  },
  {
    slug: 'trails',
    name: 'Camera trails',
    key: 'fbMix',
    depth: 0.55,
    range: [0, 1],
  },
  {
    slug: 'punch',
    name: 'Punch in',
    key: 'crtZoom',
    depth: 0.4,
    range: [1, 2],
  },
  {
    slug: 'tint',
    name: 'Tint',
    key: 'tintDeg',
    depth: 0.3,
    range: [-180, 180],
  },
  {
    slug: 'hue',
    name: 'Sound hue',
    key: 'audioHueDeg',
    depth: 0.5,
    range: [-180, 180],
  },
  {
    slug: 'subcarrier',
    name: 'Subcarrier',
    key: 'scDetuneKHz',
    depth: 0.1,
    range: [-200, 200],
  },
  {
    slug: 'colour',
    name: 'Colour',
    key: 'chromaGain',
    depth: 0.8,
    range: [0, 6],
  },
  {
    slug: 'negative',
    name: 'Negative',
    key: 'invert',
    depth: 40,
    kickDepth: 2,
    range: [0, 1],
  },
  {
    slug: 'enhance',
    name: 'Enhancer',
    key: 'enhLoopGain',
    depth: 0.7,
    range: [0, 1.5],
  },
  {
    slug: 'ghost',
    name: 'Ghost',
    key: 'ghostGain',
    depth: 0.45,
    range: [-1, 1],
  },
  {
    slug: 'cable',
    name: 'Open cable',
    key: 'termination',
    depth: 0.4,
    range: [-1, 1],
  },
  {
    slug: 'line',
    name: 'Line hold',
    key: 'hDetuneHz',
    depth: 0.04,
    range: [-3000, 3000],
  },
  {
    slug: 'field',
    name: 'Field hold',
    key: 'vFreqHz',
    depth: 0.03,
    range: [10, 180],
  },
  {
    slug: 'sag',
    name: 'Picture sag',
    key: 'hvSagUs',
    depth: 0.18,
    range: [-100, 100],
  },
  {
    slug: 'tear',
    name: 'Tape tear',
    key: 'tbStickNs',
    depth: 0.5,
    range: [0, 15000],
  },
  {
    slug: 'scramble',
    name: 'Scrambler',
    key: 'scramble',
    depth: 0.7,
    range: [0, 1],
  },
  {
    slug: 'copies',
    name: 'Copies',
    key: 'bKeyFillMixA',
    depth: -1,
    range: [0, 0.5],
  },
  {
    slug: 'pull',
    name: 'Sync pull',
    key: 'synthSyncIre',
    depth: 0.6,
    range: [0, 100],
  },
]

// The rig under the board: a colour loop sends part of the picture's colour back
// round the mixer two lines late, and a camera films the set at a slight turn,
// so a pin on its pan streams the trails. Both loops lose a little on every
// lap, so with no pins in the picture holds. The tape drops out, the tube
// camera is slow to let go of light, and the set's supply sags under bright
// picture, so every patch plays on a machine that is already failing. The ghost sits nine microseconds
// behind the picture with no level, and every other knob on the board sits at
// rest, until a pin moves it.
const RIG: Partial<Controls> = {
  ...COLOUR_IN_THE_DARK.patch,
  ...STEADY_TAPE,
  ...TUBE_CAMERA,
  hvSagUs: 11,
  cfbMix: 0.62,
  cfbGain: 1,
  chromaGain: 1.7,
  crtSat: 1.3,
  killThresh: 0,
  hHold: 0.3,
  scrambleMode: 3,
  fbGain: 1.1,
  fbFocus: 0.9,
  fbRotateDeg: 0.4,
  fbZoom: 1.01,
  fbMix: 0.5,
  ghostDelayUs: 9,
}

const LOOP_WALKS = COLOUR_IN_THE_DARK.mod ?? []

const FIRST_PIN = 20

const cell = (row: number, col: number) => row * DESTINATIONS.length + col

const rowOf = (at: number) => Math.floor(at / DESTINATIONS.length)
const colOf = (at: number) => at % DESTINATIONS.length

const pinName = (at: number) =>
  `${SOURCES[rowOf(at)]!.slug}-${DESTINATIONS[colOf(at)]!.slug}`

const CELLS = SOURCES.length * DESTINATIONS.length

// The pins in the board, by cell, kept in the hash as source-knob pairs.
const pinsCodec: Codec<readonly number[]> = {
  read: text => {
    if (text === '') return []
    const found = text.split(',').map(name => {
      for (let at = 0; at < CELLS; at++) if (pinName(at) === name) return at
      return -1
    })
    return found.includes(-1)
      ? null
      : [...new Set(found)].toSorted((a, b) => a - b)
  },
  write: pins => pins.map(pinName).join(','),
}

const RATED = SOURCES.flatMap(s => (s.rate === undefined ? [] : [s.rate]))
const RATED_SLUGS = SOURCES.flatMap(s => (s.rate === undefined ? [] : [s.slug]))

const atOf = (name: string) => {
  for (let at = 0; at < CELLS; at++) if (pinName(at) === name) return at
  throw new Error(
    `No pin "${name}": a pin is a source and a knob, such as "walk-camera"`,
  )
}

type MidiState = 'off' | 'asking' | 'on' | 'none' | 'blocked'

const MIDI_WORDS: Record<MidiState, string> = {
  off: 'Connect MIDI',
  asking: 'Asking for MIDI',
  on: 'MIDI on',
  none: 'No MIDI in this browser',
  blocked: 'MIDI blocked',
}

// A link from before a column with a rate was added carries fewer rates, and
// the newer columns take their starting rates.
const ratesCodec: Codec<readonly number[]> = {
  read: text => {
    const given = text.split(',').map(Number)
    const rates = [...given, ...RATED.slice(given.length).map(r => r.start)]
    return given.length <= RATED.length &&
      rates.every((r, i) => r >= RATED[i]!.min && r <= RATED[i]!.max)
      ? rates
      : null
  },
  write: rates => rates.map(r => `${+r.toFixed(2)}`).join(','),
}

const cellsOf = (names: readonly string[]) =>
  [...new Set(names.map(atOf))].toSorted((a, b) => a - b)

// How many patches show before More controls is pressed.
const OUT_FRONT = 7

const PATCH_CELLS = PIN_PATCHES.map(patch => cellsOf(patch.pins))

const START_PINS = PATCH_CELLS[0]!

// A patch with a rig of its own puts those settings on over the board's rig,
// and they stay on until another patch goes in or every pin is pulled. The
// hash names the patch whose rig is on.
const RIGGED = PIN_PATCHES.filter(p => p.rig !== undefined)
const NO_RIG = RIGGED.length
const rigCodec = slugCodec([...RIGGED.map(p => p.slug), 'board'])
const rigIndexOf = (patch: (typeof PIN_PATCHES)[number]) => {
  const index = RIGGED.indexOf(patch)
  return index < 0 ? NO_RIG : index
}

const START_RATES = RATED.map(r => r.start)

// A rigged patch's board by number: 0 is the patch's own, and each scene
// after it is one of the boards it moves on to.
const sceneOf = (rig: number, scene: number) =>
  scene === 0 ? undefined : RIGGED[rig]?.scenes?.[scene - 1]

const SCENE_CELLS = RIGGED.map(patch =>
  [patch.pins, ...(patch.scenes ?? []).map(s => s.pins)].map(cellsOf),
)

// The bars each of a rigged patch's boards holds for, its own board first.
const SCENE_BARS = RIGGED.map(patch =>
  [patch, ...(patch.scenes ?? [])].map(board => board.bars ?? 2),
)

// The board that holds a bar, counting the bars round a patch's boards.
const sceneAtBar = (lengths: readonly number[], bar: number) => {
  let from = 0
  return lengths.findIndex(length => {
    from += length
    return bar < from
  })
}

// A scene's routings and its rig take the place of its patch's.
const rigMod = (rig: number, scene: number) =>
  sceneOf(rig, scene)?.mod ?? RIGGED[rig]?.mod ?? []

const rigPatch = (rig: number, scene: number): Partial<Controls> => ({
  ...RIG,
  ...(sceneOf(rig, scene)?.rig ?? RIGGED[rig]?.rig),
})

const rateFor = (row: number, rates: readonly number[]) => {
  const rated = SOURCES.slice(0, row).filter(s => s.rate !== undefined).length
  return SOURCES[row]!.rate === undefined ? 1 : rates[rated]!
}

// One pin is one routing: the row's source into the column's knob. The routings
// a patch brings with it, which for Burst is all it has, swing by the same depth.
const slotsFor = (
  pins: readonly number[],
  rates: readonly number[],
  depth: number,
  rig: number,
  scene: number,
  pulled: ReadonlySet<number>,
): ModSlot[] => [
  ...LOOP_WALKS.filter(slot => !pulled.has(slot.id)),
  ...pins.map(at => {
    const { key, depth: swing, kickDepth, range } = DESTINATIONS[colOf(at)]!
    const row = rowOf(at)
    const { source } = SOURCES[row]!
    return wobble(
      FIRST_PIN + at,
      key,
      source,
      rateFor(row, rates),
      (source === 'hit' || SOURCES[row]!.onHat === true
        ? (kickDepth ?? swing)
        : swing) * depth,
      range,
    )
  }),
  ...rigMod(rig, scene)
    .filter(slot => !pulled.has(slot.id))
    .map(slot => ({ ...slot, depth: slot.depth * depth })),
]

const NONE_PULLED: ReadonlySet<number> = new Set()

const pinColour = (pin: string): CSSProperties & Record<'--pin', string> => ({
  '--pin': pin,
})

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// A script can hand the engine a control or a source that does not exist, and
// its row then shows the word the script used.
const nameOr = (name: () => string, word: string) => {
  try {
    return capital(name())
  } catch {
    return word
  }
}

// The panel's label for a camera control leaves the camera to its section's
// heading, which a row here does not have.
const knobName = (target: ModTarget) =>
  DESTINATIONS.find(d => d.key === target)?.name ??
  nameOr(
    () => `${target.startsWith('fb') ? 'camera ' : ''}${targetLabel(target)}`,
    target,
  )

const isPin = (id: number | undefined): id is number =>
  id !== undefined && id >= FIRST_PIN && id < FIRST_PIN + CELLS

// The board's own source behind a routing. A pin's id names it, and any other
// routing goes by its wave, which the envelope and the hat share.
const sourceOf = ({ own, slot }: Routing) =>
  isPin(own)
    ? SOURCES[rowOf(own - FIRST_PIN)]
    : SOURCES.find(s => s.source === slot.source)

export const PinmatrixPanel = withDrums(function PinmatrixBooth({
  engine,
  bay,
  onWhack,
  onSoundFile,
  drums,
}: StoryProps & { drums: Drums }) {
  const [pins, setPins] = useHashState('pins', pinsCodec, START_PINS)
  const [rates, setRates] = useHashState('rates', ratesCodec, START_RATES)
  const [depth, setDepth] = useHashState('depth', numberCodec(0, 1.5), 1)
  const [rig, setRig] = useHashState('rig', rigCodec, NO_RIG)
  const [auto, setAuto] = useHashState('auto', flagCodec, false)
  const more = useMore()
  const [scene, setScene] = useState(0)
  const [said, setSaid] = useState('')
  // The ids of the patch's own routings that have been pulled out. The next
  // patch goes in whole.
  const [pulled, setPulled] = useState(NONE_PULLED)
  const routings = useSyncExternalStore(bay.subscribe, bay.routings)
  const meters = useRef(new Map<number, HTMLElement>())
  const [adding, setAdding] = useState({ source: 0, knob: 0 })
  const addAt = cell(adding.source, adding.knob)
  // The rig is the patch's settings on the board, which other experiments can
  // change. A patch that moves through scenes may have been left on any one.
  const reopened = useReopened()
  const [lost, setLost] = useState(() => {
    if (!reopened) return false
    const board = engine.getControls()
    const boards = SCENE_CELLS[rig]?.length ?? 1
    return !Array.from({ length: boards }, (_, i) => i).some(i =>
      holds(board, rigPatch(rig, i)),
    )
  })
  const putBack = () => {
    setLost(false)
    engine.applyControls(STORE_AT_REST)
    wear(engine, {
      patch: rigPatch(rig, scene),
      mod: slotsFor(pins, rates, depth, rig, scene, pulled),
    })
  }
  const deck = useDeckB()
  const putOnB = useRef(false)

  const strikeWhere = (hears: (routing: Routing) => boolean) => {
    for (const routing of bay.routings())
      if (isOneShot(routing.slot.source) && hears(routing))
        bay.fire(routing.key)
  }
  const strike = () => strikeWhere(() => true)

  // The voice that jumps the picture back and how far, set by a script.
  const rewindOn = useRef<{
    voice: Voice
    steps: number
    repeats?: number
    reverse?: boolean
  } | null>(null)

  // The hats strike the hat's pins, and the backbeat strikes every other
  // one-shot on the board: the envelope, the ring, a rig's own and a script's.
  const strikeFor = (voice: 'backbeat' | 'hat') =>
    strikeWhere(
      routing =>
        (isPin(routing.own) && sourceOf(routing)?.onHat === true) ===
        (voice === 'hat'),
    )

  useEffect(() =>
    onWhack(byKick => {
      // The pins hear the kick themselves.
      if (byKick) return
      drums.thump()
      strike()
    }),
  )

  useEffect(() => onSoundFile(drums.openOwn))

  // A patch with scenes moves on to its next board on a bar's downbeat, while
  // its board is still as the patch left it. Under a loop as long as its
  // boards, which the Song is for Burst, the board is the one that holds the
  // bar the loop has reached. Under any other loop each board holds for its
  // own count of bars.
  const barsIn = useRef(0)
  const onBar = () => {
    const boards = SCENE_CELLS[rig]
    if (boards === undefined || boards.length < 2 || pulled.size > 0) return
    const now = boards[scene]!
    if (now.length !== pins.length || now.some(at => !pins.includes(at))) return
    const lengths = SCENE_BARS[rig]!
    const where = drums.bar()
    const total = lengths.reduce((sum, length) => sum + length, 0)
    let next = scene
    if (where?.of === total) next = sceneAtBar(lengths, where.at)
    else if (++barsIn.current >= lengths[scene]!)
      next = (scene + 1) % boards.length
    if (next === scene) return
    barsIn.current = 0
    setScene(next)
    setPins(boards[next]!)
  }

  // The loop's backbeat strikes the envelope and the ring, so a pin on either
  // answers the clap as a pin on the kick answers the kick, and its hats
  // strike the hat.
  useEffect(() =>
    drums.onBeat(voice => {
      if (voice === 'bar') onBar()
      else if (voice === 'backbeat' || voice === 'hat') strikeFor(voice)
      const back = rewindOn.current
      const step = drums.stepSeconds()
      if (back?.voice === voice && step !== null)
        engine.rewind({
          seconds: back.steps * step,
          repeats: back.repeats,
          reverse: back.reverse,
        })
    }),
  )

  useEffect(() => {
    wear(engine, {
      patch: rigPatch(rig, scene),
      mod: slotsFor(pins, rates, depth, rig, scene, pulled),
    })
    // A rig with a cutout puts its clip on deck B, and the next rig takes off
    // only a clip the board put there.
    const cutout = RIGGED[rig]?.cutout
    if (cutout !== undefined) deck.set({ kind: 'clip', clip: cutout })
    else if (putOnB.current) deck.set(null)
    putOnB.current = cutout !== undefined
    // oxlint-disable-next-line react/exhaustive-deps
  }, [rig, scene])

  useEffect(() => {
    engine.setModSlots(slotsFor(pins, rates, depth, rig, scene, pulled))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [pins, rates, depth, rig, scene, pulled])

  // Takes routings of the board's own out: a pin, or part of a patch.
  const pullOwn = (ids: readonly number[]) => {
    const pinIds = ids.filter(isPin)
    const rest = ids.filter(id => !isPin(id))
    if (pinIds.length > 0)
      setPins(now => now.filter(at => !pinIds.includes(FIRST_PIN + at)))
    if (rest.length > 0) setPulled(now => new Set([...now, ...rest]))
  }
  const pull = (routing: Routing) => {
    if (routing.own === undefined) bay.pull(routing.key)
    else pullOwn([routing.own])
  }

  // A script that rewrites the engine's bay can leave out some of the board's
  // own routings, and those come out of the board too. A panel that opens
  // again after one catches up as it mounts.
  const followScript = () => {
    const running = new Set(engine.getModSlots().map(slot => slot.id))
    pullOwn(
      slotsFor(pins, rates, depth, rig, scene, pulled)
        .map(slot => slot.id)
        .filter(id => !running.has(id)),
    )
  }
  useEffect(() => bay.onScript(followScript))
  // oxlint-disable-next-line react/exhaustive-deps
  useEffect(followScript, [])

  const toggle = (at: number) =>
    setPins(now =>
      now.includes(at)
        ? now.filter(p => p !== at)
        : [...now, at].toSorted((a, b) => a - b),
    )

  // A patch that has moved on to one of its scenes still shows as in.
  const patched = PATCH_CELLS.findIndex((own, i) => {
    const rigged = !lost && rigIndexOf(PIN_PATCHES[i]!) === rig
    const cells = rigged && scene > 0 ? SCENE_CELLS[rig]![scene]! : own
    return (
      rigged &&
      pulled.size === 0 &&
      cells.length === pins.length &&
      cells.every(at => pins.includes(at))
    )
  })
  // A patch on the beat starts a loop when the set is silent, so the press
  // that puts the pins in also gives them a beat to follow: the step
  // sequencer for a patch on its hats or its tune, and the fast techno for the
  // rest.
  const patch = (index: number) => {
    const chosen = PIN_PATCHES[index]!
    // The rig effect runs only for a change of rig.
    if (lost && rigIndexOf(chosen) === rig)
      wear(engine, { patch: rigPatch(rig, 0) })
    setLost(false)
    setPins(PATCH_CELLS[index]!)
    setRig(rigIndexOf(chosen))
    setScene(0)
    setPulled(NONE_PULLED)
    bay.pullScript()
    barsIn.current = 0
    if (drums.playing !== null) return
    if (chosen.song === true) drums.toggleTrack(SONG)
    else if (followsBeat(chosen))
      drums.toggleTrack(followsSteps(chosen) ? STEPS_TRACK : FAST)
  }

  // The number keys pick a patch, so a hand on the keyboard can change the
  // whole board on a beat. A slider keeps the keys while it has the focus.
  const patchRef = useRef(patch)
  patchRef.current = patch
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const busy =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      const index = '123456789'.indexOf(e.key)
      if (busy || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.key.length !== 1 || index < 0 || index >= PIN_PATCHES.length) return
      e.preventDefault()
      patchRef.current(index)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const setRate = (row: number, value: number) => {
    const rated = SOURCES.slice(0, row).filter(s => s.rate !== undefined).length
    setRates(now => now.map((r, i) => (i === rated ? value : r)))
  }

  // A script's verbs for the board: the same state the clicks set, so a
  // routing changes on the next frame and the board stays open.
  const rowOfSource = (slug: string) => {
    const row = SOURCES.findIndex(s => s.slug === slug && s.rate !== undefined)
    if (row < 0)
      throw new Error(
        `No rate for "${slug}": rates are ${RATED_SLUGS.join(', ')}`,
      )
    return row
  }
  const api: PinsApi = {
    describe: () => ({
      sources: SOURCES.map(s => ({
        slug: s.slug,
        name: s.name,
        rate: s.rate === undefined ? null : [s.rate.min, s.rate.max],
      })),
      knobs: DESTINATIONS.map(d => ({ slug: d.slug, name: d.name })),
      pins: pins.map(pinName),
      rates: Object.fromEntries(
        RATED_SLUGS.map((slug, i) => [slug, rates[i]!]),
      ),
      depth,
      rig: RIGGED[rig]?.slug ?? null,
      scene: sceneOf(rig, scene)?.name ?? null,
    }),
    set: names => setPins(cellsOf(names)),
    patches: () =>
      PIN_PATCHES.map(p => ({
        slug: p.slug,
        name: p.name,
        pins: [...p.pins],
        ...(p.rig === undefined ? {} : { rig: { ...p.rig } }),
      })),
    patch: slug => {
      const index = PIN_PATCHES.findIndex(p => p.slug === slug)
      if (index < 0)
        throw new Error(
          `No patch "${slug}": patches are ${PIN_PATCHES.map(p => p.slug).join(', ')}`,
        )
      patch(index)
    },
    toggle: name => toggle(atOf(name)),
    rate: (slug, hz) => {
      const row = rowOfSource(slug)
      const { min, max } = SOURCES[row]!.rate!
      setRate(row, Math.min(max, Math.max(min, hz)))
    },
    depth: d => setDepth(Math.min(1.5, Math.max(0, d))),
    strike,
    auto: on => setAuto(on),
    rewind: (voice, steps = 2, opts = {}) => {
      rewindOn.current = voice === null ? null : { voice, steps, ...opts }
      if (voice !== null) engine.armRewind()
    },
  }
  // MIDI waits for a press, so opening the board never asks for permission.
  const [midi, setMidi] = useState<MidiState>('off')
  const live = useRef(api)
  live.current = api
  // One object for the life of the board, whose verbs reach the state of the
  // latest render, so a script can keep hold of it between calls.
  useEffect(() => {
    const verbs: PinsApi = {
      describe: () => live.current.describe(),
      set: names => live.current.set(names),
      patches: () => live.current.patches(),
      patch: slug => live.current.patch(slug),
      toggle: name => live.current.toggle(name),
      rate: (slug, hz) => live.current.rate(slug, hz),
      depth: d => live.current.depth(d),
      strike: () => live.current.strike(),
      auto: on => live.current.auto(on),
      rewind: (voice, steps, opts) => live.current.rewind(voice, steps, opts),
    }
    labApi.pins = verbs
    return () => {
      if (labApi.pins === verbs) labApi.pins = undefined
    }
  }, [])
  const play = (data: ArrayLike<number>) => {
    const asked = readPinMidi(data, SOURCES.length, DESTINATIONS.length)
    if (asked === null) return
    const now = live.current.describe()
    if (asked.kind === 'toggle')
      live.current.toggle(pinName(cell(asked.source, asked.knob)))
    else if (asked.kind === 'depth') live.current.depth(asked.amount * 1.5)
    else {
      const slug = RATED_SLUGS[asked.index]!
      const [min, max] = now.sources.find(s => s.slug === slug)!.rate!
      const hz = min + asked.amount * (max - min)
      live.current.rate(slug, Math.round(hz * 20) / 20)
    }
  }
  const playRef = useRef(play)
  playRef.current = play
  // Playing by itself: a look at the set ten times a second, and a move on
  // the board when the look calls for one.
  useEffect(() => {
    if (!auto) return undefined
    const watcher = watcherOn(engine)
    const loopMix = engine.getControls().cfbMix
    engine.applyControls({ cfbMix: AUTO_LOOP_MIX })
    let state = startAuto(performance.now())
    setSaid('Watching the clip and the sound')
    const timer = setInterval(() => {
      const now = performance.now()
      const step = autoStep(state, watcher.read(), now)
      state = step.state
      const next = step.move
      const verbs = live.current
      const was = verbs.describe()
      if (next.pins !== undefined) verbs.set(next.pins)
      if (Math.abs(was.rates.walk! - next.walkRate) >= 0.05)
        verbs.rate('walk', next.walkRate)
      if (Math.abs(was.rates.chaos! - next.chaosRate) >= 0.05)
        verbs.rate('chaos', next.chaosRate)
      if (Math.abs(was.depth - next.depth) >= 0.02) verbs.depth(next.depth)
      if (next.strike) verbs.strike()
      if (next.hit !== undefined) labApi.hit?.(next.hit)
      if (next.said !== undefined) setSaid(next.said)
    }, 100)
    return () => {
      clearInterval(timer)
      // The loop goes back to where it was, unless someone moved it since.
      if (engine.getControls().cfbMix === AUTO_LOOP_MIX)
        engine.applyControls({ cfbMix: loopMix })
    }
  }, [auto, engine])

  const connectMidi = () => {
    if (!('requestMIDIAccess' in navigator)) {
      setMidi('none')
      return
    }
    setMidi('asking')
    navigator.requestMIDIAccess().then(
      access => {
        const listen = () => {
          for (const input of access.inputs.values())
            input.onmidimessage = e => {
              if (e.data !== null) playRef.current(e.data)
            }
        }
        listen()
        // A controller plugged in later is heard too.
        access.addEventListener('statechange', listen)
        setMidi('on')
      },
      () => setMidi('blocked'),
    )
  }

  // Each routing's meter follows its wave from the last frame the engine ran.
  // A wave that swings both ways fills from the middle. A tab that is covered
  // gets no animation frames, so the timer looks for a script's write there.
  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      const levels = bay.levels()
      for (const [key, meter] of meters.current) {
        const level = Math.min(1, Math.max(-1, levels.get(key) ?? 0))
        meter.style.setProperty('--level', level.toFixed(3))
      }
      frame = requestAnimationFrame(draw)
    })
    const timer = setInterval(bay.levels, 250)
    return () => {
      cancelAnimationFrame(frame)
      clearInterval(timer)
    }
  }, [bay])

  // The rate is the source's, so the first routing on a source carries it.
  const rated = new Map<number, number>()
  for (const { key, own } of routings) {
    if (!isPin(own)) continue
    const row = rowOf(own - FIRST_PIN)
    if (SOURCES[row]!.rate !== undefined && !rated.has(row)) rated.set(row, key)
  }

  const patches =
    more || patched >= OUT_FRONT ? PIN_PATCHES : PIN_PATCHES.slice(0, OUT_FRONT)

  return (
    <div className={styles.booth}>
      <div title="Keys 1 to 9 pick a patch.">
        <LabChoice
          name="Patch"
          options={patches.map(p => p.name)}
          pressed={i => i === patched}
          onPick={patch}
        />
      </div>
      <ul className={styles.bay} aria-label="Running now">
        {routings.map((routing, i) => {
          const { key, own, slot } = routing
          const source = sourceOf(routing)
          const from =
            source?.name ?? nameOr(() => sourceLabel(slot.source), slot.source)
          const to = knobName(slot.target)
          const row = isPin(own) ? rowOf(own - FIRST_PIN) : -1
          const rate = rated.get(row) === key ? source?.rate : undefined
          return (
            <li
              key={`${key}-${i}`}
              className={styles.bayRow}
              style={pinColour(source?.pin ?? 'var(--fg3)')}
            >
              <span className={styles.pinSource}>
                <span className={styles.bayFrom} title={from}>
                  {from}
                </span>
              </span>
              <span className={styles.bayKnob} title={slot.target}>
                {to}
              </span>
              <span
                ref={el => {
                  if (el !== null) meters.current.set(key, el)
                  return () => {
                    if (meters.current.get(key) === el)
                      meters.current.delete(key)
                  }
                }}
                className={styles.bayMeter}
                data-both={!UNIPOLAR.has(slot.source)}
                aria-hidden
              />
              {rate === undefined ? (
                <span />
              ) : (
                <Range
                  className={styles.bayRate}
                  aria-label={`${from} rate`}
                  title="Rate"
                  min={rate.min}
                  max={rate.max}
                  step={0.05}
                  value={rateFor(row, rates)}
                  onTurn={turned => setRate(row, turned)}
                />
              )}
              <Button
                type="button"
                aria-label={`Pull ${from} out of ${to}`}
                onClick={() => pull(routing)}
              >
                Pull
              </Button>
            </li>
          )
        })}
      </ul>
      <div className={styles.row}>
        <Button type="button" onClick={() => setAuto(!auto)}>
          {auto ? 'Stop playing' : 'Play by itself'}
        </Button>
      </div>
      {auto ? (
        <p className={styles.pinSaid} aria-live="polite">
          {said}
        </p>
      ) : null}
      {lost ? <Changed onPutBack={putBack} /> : null}
      <Extra>
        <div className={styles.pinActions}>
          <select
            aria-label="Source"
            value={adding.source}
            onChange={e => {
              const source = Number(e.currentTarget.value)
              setAdding(now => ({ ...now, source }))
            }}
          >
            {SOURCES.map((s, i) => (
              <option key={s.slug} value={i}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Knob"
            value={adding.knob}
            onChange={e => {
              const knob = Number(e.currentTarget.value)
              setAdding(now => ({ ...now, knob }))
            }}
          >
            {DESTINATIONS.map((d, i) => (
              <option key={d.slug} value={i}>
                {d.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            disabled={pins.includes(addAt)}
            title={
              midi === 'on'
                ? `Pad ${noteName(FIRST_NOTE + adding.knob * SOURCES.length + adding.source)}`
                : undefined
            }
            onClick={() => toggle(addAt)}
          >
            Add pin
          </Button>
        </div>
        <div className={styles.pinActions}>
          <label className={styles.fader}>
            Depth
            <Range
              min={0}
              max={1.5}
              step={0.01}
              value={depth}
              onTurn={setDepth}
            />
          </label>
          <Button
            type="button"
            disabled={!routings.some(r => isOneShot(r.slot.source))}
            onClick={strike}
          >
            Strike
          </Button>
          <Button
            type="button"
            disabled={midi !== 'off'}
            title="Pads from C2 toggle the pins, a source at a time and then the next knob. CC 0 to 3 set the first four rates, and CC 4 sets the depth."
            onClick={connectMidi}
          >
            {MIDI_WORDS[midi]}
          </Button>
          <ResetButton
            label="Pull all pins"
            disabled={
              pins.length === 0 &&
              rig === NO_RIG &&
              !routings.some(r => r.script)
            }
            onClick={() => {
              setPins([])
              setRig(NO_RIG)
              setScene(0)
              bay.pullScript()
            }}
          />
        </div>
        <DrumKeys drums={drums} />
        <StepGrid drums={drums} />
      </Extra>
    </div>
  )
})
