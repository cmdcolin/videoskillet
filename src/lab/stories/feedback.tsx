import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { LapLadder, ResetButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import {
  dropParam,
  numberCodec,
  pointCodec,
  readParam,
  slugCodec,
  writeParam,
} from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import {
  BLINKING_ZEBRA,
  CAMERA_DRIFT,
  COLOUR_IN_THE_DARK,
  COMET_TAILS,
  HELD_GHOSTS,
  HIGHLIGHT_WARP,
  HUNTING_SERVOS,
  WARM_TORN_SHADOWS,
  wear,
  wobble,
} from '../looks'
import { ThrowButtons } from '../throws'
import { useHashState } from '../useHashState'
import { XYPad } from '../XYPad'

import type { ControlKey, Controls, ModSlot } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const SHOWS = [
  { slug: 'popeye', name: 'Popeye', channel: 2, only: 'popeye' },
  { slug: 'woody', name: 'Woody Woodpecker', channel: 2, only: 'woody' },
  { slug: 'mouse', name: 'Mighty Mouse', channel: 2, only: 'mighty' },
  { slug: 'felix', name: 'Felix the Cat', channel: 2, only: 'felix' },
  { slug: 'superman', name: 'Superman', channel: 7, only: 'superman' },
] as const

const SHADOW_KEY = { key: 'cfbKeyLevel', step: 1 } as const

interface Hit {
  name: string
  slot: ModSlot
}

const LINES = [-240, 240] as const

const SLAM_THE_GAIN: Hit = {
  name: 'Slam the gain',
  slot: wobble(5, 'cfbGain', 'trig', 1.5, 0.1, [-3, 3]),
}

const knockTheDelay = (id: number, rateHz: number, depth: number) => ({
  name: 'Knock the delay',
  slot: wobble(id, 'cfbLines', 'trig', rateHz, depth, LINES),
})

// The frame store's freeze button: the held frame fills the whole picture
// until it is let go.
const HIT_FREEZE: Throw = {
  name: 'Hit freeze',
  key: 'a',
  peak: { cfbMix: 1, cfbKeyLevel: 100 },
  frames: 30,
}

const PATCHES: readonly {
  slug: string
  name: string
  look: Look
  says: string
  laps: string
  x: PadAxis
  y: PadAxis
  hits: readonly Hit[]
  throws?: readonly Throw[]
  knob?: Hit
}[] = [
  {
    slug: 'colour',
    name: 'Colour wire',
    look: {
      ...COLOUR_IN_THE_DARK,
      patch: { ...COLOUR_IN_THE_DARK.patch, cfbGain: 1.28 },
    },
    says: 'Only the colour goes round the loop.',
    laps: 'colour',
    x: {
      key: 'cfbLines',
      low: 'drifts down',
      high: 'drifts up',
      min: -6,
      max: 6,
      step: 1,
    },
    y: {
      key: 'cfbGain',
      low: 'colour fades',
      high: 'colour runs away',
      min: 1.1,
      max: 1.8,
      step: 0.01,
    },
    hits: [],
    knob: SLAM_THE_GAIN,
  },
  {
    slug: 'held',
    name: 'Held frame',
    look: HELD_GHOSTS,
    laps: 'echo',
    says: 'The frame store holds a frame and lets it back where the picture is dark.',
    x: {
      key: 'cfbHold',
      low: 'short hold',
      high: 'long hold',
      min: 3,
      max: 60,
      step: 1,
    },
    y: {
      ...SHADOW_KEY,
      low: 'shadows only',
      high: 'whole picture',
      min: 30,
      max: 80,
    },
    hits: [knockTheDelay(1, 1, 0.12)],
    throws: [HIT_FREEZE],
  },
  {
    slug: 'two-loops',
    name: 'Two loops',
    look: WARM_TORN_SHADOWS,
    laps: 'echo',
    says: 'A camera films the monitor over a loop that multiplies the shadows by an oscillator.',
    x: {
      key: 'cfbCarrierKHz',
      low: 'oscillator flat',
      high: 'oscillator sharp',
      min: -60,
      max: 60,
      step: 1,
    },
    y: {
      ...SHADOW_KEY,
      low: 'deep shadows',
      high: 'into the midtones',
      min: 15,
      max: 60,
    },
    hits: [
      {
        name: 'Bump the camera',
        slot: wobble(7, 'fbRotateDeg', 'ring', 2, 0.05, [-180, 180]),
      },
    ],
  },
  {
    slug: 'scrambler',
    name: 'Scrambler',
    look: {
      ...BLINKING_ZEBRA,
      patch: { ...BLINKING_ZEBRA.patch, chromaGain: 2 },
    },
    laps: 'echo',
    says: 'The loop returns each line the scrambler inverts a few lines further on.',
    x: {
      key: 'cfbLines',
      low: 'drifts down',
      high: 'drifts up',
      min: -8,
      max: 8,
      step: 1,
    },
    y: {
      key: 'scramble',
      low: 'light scrambling',
      high: 'heavy scrambling',
      min: 0.5,
      max: 1,
      step: 0.01,
    },
    hits: [knockTheDelay(6, 2.5, 0.02)],
  },
  {
    slug: 'servos',
    name: 'Hunting servos',
    look: HUNTING_SERVOS,
    laps: 'echo',
    says: 'The beam limiter and the camera iris each meter the loop, and neither can settle.',
    x: {
      key: 'fbIris',
      low: 'iris steady',
      high: 'iris hunts',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'abl',
      low: 'limiter off',
      high: 'limiter clamps',
      min: 0,
      max: 1,
      step: 0.01,
    },
    hits: [
      {
        name: 'Flash the lens',
        slot: wobble(9, 'fbGain', 'trig', 1.5, 0.6, [1, 1.6]),
      },
    ],
  },
  {
    slug: 'comets',
    name: 'Comet tails',
    look: COMET_TAILS,
    laps: 'echo',
    says: 'A tube camera drags a trail behind each highlight, and each lap shoots it again.',
    x: {
      key: 'fbComet',
      low: 'short trails',
      high: 'long trails',
      min: 0.3,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'fbLag',
      low: 'clean shadows',
      high: 'smeared shadows',
      min: 0,
      max: 0.6,
      step: 0.01,
    },
    hits: [
      {
        name: 'Flare the tube',
        slot: wobble(10, 'fbGain', 'trig', 1.2, 0.6, [1.1, 1.7]),
      },
    ],
  },
  {
    slug: 'drift',
    name: 'Camera drift',
    look: CAMERA_DRIFT,
    laps: 'echo',
    says: 'The camera sits slightly off square, so each lap turns and magnifies the picture.',
    x: {
      key: 'fbRotateDeg',
      low: 'turns left',
      high: 'turns right',
      min: -2,
      max: 2,
      step: 0.01,
    },
    y: {
      key: 'fbZoom',
      low: 'sinks inward',
      high: 'opens outward',
      min: 0.98,
      max: 1.03,
      step: 0.001,
    },
    hits: [
      {
        name: 'Bump the camera',
        slot: wobble(12, 'fbShiftX', 'ring', 2, 0.02, [-0.05, 0.05]),
      },
    ],
  },
  {
    slug: 'warp',
    name: 'Highlight warp',
    look: HIGHLIGHT_WARP,
    laps: 'echo',
    says: 'A varactor pulls the loop delay by the brightness passing through, so lit shapes tear into ribbons.',
    x: {
      key: 'cfbServoUs',
      low: 'no pull',
      high: 'hard pull',
      min: 0,
      max: 60,
      step: 1,
    },
    y: {
      key: 'cfbKeyLevel',
      low: 'most of the picture',
      high: 'only the brightest',
      min: 30,
      max: 70,
      step: 1,
    },
    hits: [
      {
        name: 'Jerk the varactor',
        slot: wobble(13, 'cfbServoUs', 'trig', 1.5, 0.5, [-60, 60]),
      },
    ],
  },
]

export const LOOP_SLUGS = PATCHES.map(p => p.slug)
export const LOOP_NAMES = PATCHES.map(p => p.name)

const liveValue = (engine: Engine, key: ControlKey) => {
  const { slots, values } = engine.readModLive()
  return slots.reduce((value, slot, i) => {
    const swing = slot.depth * (slot.max - slot.min) * values[i]!
    return slot.bay === undefined && slot.target === key
      ? Math.min(Math.max(value + swing, slot.min), slot.max)
      : value
  }, engine.getControls()[key])
}

// The camera loops run on the monitor-and-camera path, so the ladder reads
// that path's mix and gain whenever the mixer loop is shut.
const liveLap = (engine: Engine, onMixer: boolean) => {
  const [mix, gain]: [ControlKey, ControlKey] = onMixer
    ? ['cfbMix', 'cfbGain']
    : ['fbMix', 'fbGain']
  return {
    tBar: Math.round(liveValue(engine, mix) * 100) / 100,
    gain: Math.round(liveValue(engine, gain) * 100) / 100,
  }
}

function useLiveLap(engine: Engine, onMixer: boolean) {
  const [lap, setLap] = useState(() => liveLap(engine, onMixer))
  useEffect(() => {
    let frame = requestAnimationFrame(function read() {
      const next = liveLap(engine, onMixer)
      setLap(was =>
        was.tBar === next.tBar && was.gain === next.gain ? was : next,
      )
      frame = requestAnimationFrame(read)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine, onMixer])
  return lap
}

const loopFromHash = () => {
  const found = PATCHES.findIndex(p => p.slug === readParam('loop'))
  return found < 0 ? 0 : found
}

const padCodec = ({ x, y }: (typeof PATCHES)[number]) =>
  pointCodec(numberCodec(x.min, x.max), numberCodec(y.min, y.max))

const fed = ({ patch }: Look, amount: number) => ({
  cfbMix: (patch.cfbMix ?? 0) * amount,
  fbMix: (patch.fbMix ?? 0) * amount,
})

const rest = ({ look, x, y }: (typeof PATCHES)[number]) => ({
  x: look.patch[x.key] ?? DEFAULT_CONTROLS[x.key],
  y: look.patch[y.key] ?? DEFAULT_CONTROLS[y.key],
})

const withHits = ({ look, hits, knob }: (typeof PATCHES)[number]) => ({
  patch: look.patch,
  mod: [
    ...(look.mod ?? []),
    ...[...hits, ...(knob === undefined ? [] : [knob])].map(hit => hit.slot),
  ],
})

const loopKnockedOpen = ({ fbRotateDeg }: Controls) => ({
  cfbMix: 0,
  fbShiftX: either() * between(0.015, 0.04),
  fbShiftY: between(0.01, 0.03),
  fbRotateDeg: fbRotateDeg + either() * between(1, 2.5),
})

const colourSurge = () => ({
  cfbGain: 1.95,
  cfbLines: either() * between(3, 6),
})

export function FeedbackPanel({ engine, showPicture, onWhack }: StoryProps) {
  const [show, setShow] = useHashState(
    'show',
    slugCodec(SHOWS.map(s => s.slug)),
    0,
  )
  const cartoon = SHOWS[show]!
  useBroadcast(engine, cartoon.channel, showPicture, cartoon.only)
  const [chosen, setChosen] = useState(loopFromHash)
  const [amount, setAmount] = useHashState('fader', numberCodec(0, 1), 1)
  const patch = PATCHES[chosen]!
  const home = rest(patch)
  const [at, setAt] = useHashState('pad', padCodec(patch), home)
  const lap = useLiveLap(engine, (patch.look.patch.cfbMix ?? 0) > 0)
  useJolt(
    { engine, onWhack },
    patch.slug === 'colour' ? colourSurge : loopKnockedOpen,
  )

  useEffect(() => {
    wear(engine, withHits(patch))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch])

  useEffect(() => {
    engine.applyControls({
      ...fed(patch.look, amount),
      [patch.x.key]: at.x,
      [patch.y.key]: at.y,
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, amount, at])

  return (
    <div className={styles.booth}>
      <ToggleButtonGroup
        label="Loop"
        options={PATCHES.map(p => p.name)}
        value={chosen}
        onChange={index => {
          writeParam('loop', PATCHES[index]!.slug)
          dropParam('pad')
          setChosen(index)
          setAt(rest(PATCHES[index]!))
        }}
      />
      <ToggleButtonGroup
        label="Cartoon"
        options={SHOWS.map(s => s.name)}
        value={show}
        onChange={setShow}
      />
      <p className={styles.padReading}>{patch.says}</p>
      <XYPad
        label={`${patch.name} loop`}
        x={patch.x}
        y={patch.y}
        at={at}
        onMove={setAt}
      />
      <ResetButton
        label="Reset pad"
        disabled={at.x === home.x && at.y === home.y}
        onClick={() => setAt(home)}
      />
      <LapLadder tBar={lap.tBar} gain={lap.gain} what={patch.laps} />
      {patch.hits.length > 0 && (
        <div className={styles.row} role="group" aria-label="Hit the loop">
          {patch.hits.map(hit => (
            <button
              key={hit.name}
              type="button"
              onClick={() => engine.fireMod(hit.slot.id)}
            >
              {hit.name}
            </button>
          ))}
          <ThrowButtons engine={engine} throws={patch.throws ?? []} />
        </div>
      )}
      <label className={styles.fader}>
        Feedback
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={amount}
          onChange={e => setAmount(Number(e.currentTarget.value))}
        />
      </label>
      {patch.knob !== undefined && (
        <div className={styles.row}>
          <button
            type="button"
            onClick={() => engine.fireMod(SLAM_THE_GAIN.slot.id)}
          >
            Slam the gain
          </button>
        </div>
      )}
    </div>
  )
}
