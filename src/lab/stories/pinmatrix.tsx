import { useEffect, useRef, useState } from 'react'

import { isOneShot, UNIPOLAR } from '../../core/signal/modstate'
import { Button, LabChoice, ResetButton } from '../../ui/LabDiagram'
import { useDeckB } from '../deckB'
import { DrumKeys } from '../DrumKeys'
import { FAST, SONG, STEPS as STEPS_TRACK, withDrums } from '../drumMachine'
import { flagCodec, numberCodec, slugCodec } from '../hashParams'
import styles from '../lab.module.css'
import { labApi } from '../labApi'
import { COLOUR_IN_THE_DARK, wear, wobble } from '../looks'
import { AUTO_LOOP_MIX, autoStep, startAuto } from '../pinAuto'
import { FIRST_NOTE, noteName, readPinMidi } from '../pinMidi'
import { followsBeat, followsSteps, PIN_PATCHES } from '../pinPatches'
import { StepGrid } from '../StepGrid'
import { useHashState } from '../useHashState'
import { watcherOn } from '../watch'

import type { ControlKey, Controls, ModSlot } from '../../core/controls'
import type { ModSource } from '../../core/signal/modstate'
import type { Voice } from '../../core/signal/songscore'
import type { Drums } from '../drumMachine'
import type { Codec } from '../hashParams'
import type { PinsApi } from '../labApi'
import type { StoryProps } from '../story'
import type { CSSProperties, KeyboardEvent } from 'react'

interface Source {
  slug: string
  name: string
  // The column heading, one word so the board stays narrow.
  short: string
  source: ModSource
  // The rate knob's travel. The kick has no knob: the drum sets its rate.
  rate?: { min: number; max: number; start: number }
  // What sets a column with no rate knob, under its heading.
  setBy?: string
  // A one-shot struck by the loop's hats, where the others answer its clap.
  onHat?: boolean
  pin: string
}

// The columns are the patch board's voltage sources. Each one has its own pin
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
    short: 'Walk',
    source: 'walk',
    rate: { min: 0.1, max: 3, start: 0.5 },
    pin: '#ece6d6',
  },
  {
    slug: 'hold',
    name: 'Sample and hold',
    short: 'Hold',
    source: 'hold',
    rate: { min: 0.1, max: 3, start: 1 },
    pin: '#d65aa8',
  },
  {
    slug: 'chaos',
    name: 'Chaos',
    short: 'Chaos',
    source: 'lorenz',
    rate: { min: 0.1, max: 2, start: 0.4 },
    pin: '#3d9a4f',
  },
  {
    slug: 'env',
    name: 'Envelope',
    short: 'Env',
    source: 'trig',
    rate: { min: 0.5, max: 4, start: 1.5 },
    pin: '#e7b324',
  },
  {
    slug: 'ring',
    name: 'Ring',
    short: 'Ring',
    source: 'ring',
    rate: { min: 1, max: 6, start: 2 },
    pin: '#d9552e',
  },
  {
    slug: 'kick',
    name: 'Kick',
    short: 'Kick',
    source: 'hit',
    pin: '#3f6fd6',
  },
  {
    slug: 'hat',
    name: 'Hat',
    short: 'Hat',
    source: 'trig',
    rate: { min: 3, max: 15, start: 8 },
    onHat: true,
    pin: '#5ec4c9',
  },
  {
    slug: 'note',
    name: 'Note',
    short: 'Note',
    source: 'note',
    setBy: 'Tune',
    pin: '#9bc94a',
  },
  {
    slug: 'climb',
    name: 'Climb',
    short: 'Climb',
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

// The rows are knobs on the rig. Each depth is set by render so one pin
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
// lap, so with no pins in the picture holds. The ghost sits nine microseconds
// behind the picture with no level, and every other knob on the board sits at
// rest, until a pin moves it.
const RIG: Partial<Controls> = {
  ...COLOUR_IN_THE_DARK.patch,
  cfbMix: 0.62,
  cfbGain: 1,
  chromaGain: 1.25,
  crtSat: 1.15,
  killThresh: 0,
  hHold: 0.3,
  scrambleMode: 3,
  fbGain: 1.04,
  fbFocus: 0.9,
  fbRotateDeg: 0.4,
  fbZoom: 1.01,
  fbMix: 0.35,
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

// One pin is one routing: the row's source into the column's knob.
const slotsFor = (
  pins: readonly number[],
  rates: readonly number[],
  depth: number,
  rig: number,
  scene: number,
): ModSlot[] => [
  ...LOOP_WALKS,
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
  ...rigMod(rig, scene),
]

const pinColour = (pin: string): CSSProperties & Record<'--pin', string> => ({
  '--pin': pin,
})

const struckRow = (row: number) => isOneShot(SOURCES[row]!.source)

// Which one-shots a voice of the loop strikes: the clap strikes the envelope
// and the ring, and the hats strike the hat.
const struckBy = (row: number, voice: 'backbeat' | 'hat') =>
  struckRow(row) && (SOURCES[row]!.onHat === true) === (voice === 'hat')

const STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export const PinmatrixPanel = withDrums(function PinmatrixBooth({
  engine,
  onWhack,
  onSoundFile,
  drums,
}: StoryProps & { drums: Drums }) {
  const [pins, setPins] = useHashState('pins', pinsCodec, START_PINS)
  const [rates, setRates] = useHashState('rates', ratesCodec, START_RATES)
  const [depth, setDepth] = useHashState('depth', numberCodec(0, 1.5), 1)
  const [rig, setRig] = useHashState('rig', rigCodec, NO_RIG)
  const [auto, setAuto] = useHashState('auto', flagCodec, false)
  const [scene, setScene] = useState(0)
  const [said, setSaid] = useState('')
  const holes = useRef<(HTMLButtonElement | null)[]>([])
  const [focusAt, setFocusAt] = useState(pins[0] ?? 0)
  const struck = pins.some(at => struckRow(rowOf(at)))
  const deck = useDeckB()
  const putOnB = useRef(false)

  const strike = () => {
    for (const at of pins)
      if (struckRow(rowOf(at))) engine.fireMod(FIRST_PIN + at)
  }

  // The voice that jumps the picture back and how far, set by a script.
  const rewindOn = useRef<{
    voice: Voice
    steps: number
    repeats?: number
    reverse?: boolean
  } | null>(null)

  // A rig's own envelopes answer the backbeat, as the envelope pins do.
  const strikeFor = (voice: 'backbeat' | 'hat') => {
    for (const at of pins)
      if (struckBy(rowOf(at), voice)) engine.fireMod(FIRST_PIN + at)
    if (voice === 'backbeat')
      for (const slot of rigMod(rig, scene))
        if (isOneShot(slot.source)) engine.fireMod(slot.id)
  }

  useEffect(() =>
    onWhack(() => {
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
    if (boards === undefined || boards.length < 2) return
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
      mod: slotsFor(pins, rates, depth, rig, scene),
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
    engine.setModSlots(slotsFor(pins, rates, depth, rig, scene))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [pins, rates, depth, rig, scene])

  const toggle = (at: number) =>
    setPins(now =>
      now.includes(at)
        ? now.filter(p => p !== at)
        : [...now, at].toSorted((a, b) => a - b),
    )

  const move = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const step = STEPS[e.key]
    if (step === undefined) return
    e.preventDefault()
    const row = Math.min(SOURCES.length - 1, Math.max(0, rowOf(at) + step[0]))
    const col = Math.min(
      DESTINATIONS.length - 1,
      Math.max(0, colOf(at) + step[1]),
    )
    const next = cell(row, col)
    setFocusAt(next)
    holes.current[next]?.focus()
  }

  // A patch that has moved on to one of its scenes still shows as in.
  const patched = PATCH_CELLS.findIndex((own, i) => {
    const rigged = rigIndexOf(PIN_PATCHES[i]!) === rig
    const cells = rigged && scene > 0 ? SCENE_CELLS[rig]![scene]! : own
    return (
      rigged &&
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
    setPins(PATCH_CELLS[index]!)
    setRig(rigIndexOf(chosen))
    setScene(0)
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

  // Each pinned cell fills with its source's live value, read from the bay
  // the last frame ran, so the board shows what each pin is doing right now.
  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      const { slots, values } = engine.readModLive()
      slots.forEach((slot, i) => {
        const at = slot.id - FIRST_PIN
        const el = holes.current[at]
        if (el === undefined || el === null) return
        const v = values[i] ?? 0
        const level = UNIPOLAR.has(slot.source) ? v : (v + 1) / 2
        el.style.setProperty('--level', level.toFixed(3))
      })
      frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine])

  return (
    <div className={styles.booth}>
      <DrumKeys drums={drums} />
      <StepGrid drums={drums} />
      <div title="Keys 1 to 9 pick a patch.">
        <LabChoice
          name="Patch"
          options={PIN_PATCHES.map(p => p.name)}
          pressed={i => i === patched}
          onPick={patch}
        />
      </div>
      <div className={styles.pinScroll}>
        <table className={styles.pinBoard} aria-label="Pin matrix">
          <thead>
            <tr>
              <td />
              {SOURCES.map((s, row) => (
                <th
                  key={s.slug}
                  scope="col"
                  title={s.name}
                  aria-label={s.name}
                  style={pinColour(s.pin)}
                >
                  <span className={styles.pinSource}>{s.short}</span>
                  {s.rate === undefined ? (
                    <span className={styles.pinRateNote}>
                      {s.setBy ?? 'Beat'}
                    </span>
                  ) : (
                    <input
                      type="range"
                      className={styles.pinRate}
                      aria-label={`${s.name} rate`}
                      min={s.rate.min}
                      max={s.rate.max}
                      step="0.05"
                      value={rateFor(row, rates)}
                      onChange={e =>
                        setRate(row, Number(e.currentTarget.value))
                      }
                    />
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DESTINATIONS.map((d, col) => (
              <tr key={d.slug}>
                <th scope="row">{d.name}</th>
                {SOURCES.map((s, row) => {
                  const at = cell(row, col)
                  const pinned = pins.includes(at)
                  return (
                    <td key={s.slug} style={pinColour(s.pin)}>
                      <button
                        ref={el => {
                          holes.current[at] = el
                        }}
                        type="button"
                        className={styles.pinHole}
                        aria-label={`${s.name} into ${d.name}`}
                        aria-pressed={pinned}
                        title={
                          midi === 'on'
                            ? `Pad ${noteName(FIRST_NOTE + col * SOURCES.length + row)}`
                            : undefined
                        }
                        tabIndex={at === focusAt ? 0 : -1}
                        onFocus={() => setFocusAt(at)}
                        onClick={() => toggle(at)}
                        onKeyDown={e => move(e, at)}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.pinActions}>
        <label className={styles.fader}>
          Depth
          <input
            type="range"
            min="0"
            max="1.5"
            step="0.01"
            value={depth}
            onChange={e => setDepth(Number(e.currentTarget.value))}
          />
        </label>
        <Button type="button" onClick={() => setAuto(!auto)}>
          {auto ? 'Stop playing' : 'Play by itself'}
        </Button>
        <Button type="button" disabled={!struck} onClick={strike}>
          Strike
        </Button>
        <Button
          type="button"
          disabled={midi !== 'off'}
          title="Pads from C2 toggle the cells in reading order. CC 0 to 3 set the first four rates, and CC 4 sets the depth."
          onClick={connectMidi}
        >
          {MIDI_WORDS[midi]}
        </Button>
        <ResetButton
          label="Pull all pins"
          disabled={pins.length === 0 && rig === NO_RIG}
          onClick={() => {
            setPins([])
            setRig(NO_RIG)
            setScene(0)
          }}
        />
      </div>
      {auto ? (
        <p className={styles.pinSaid} aria-live="polite">
          {said}
        </p>
      ) : null}
    </div>
  )
})
