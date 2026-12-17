import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { LapLadder, ResetButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import {
  dropParam,
  numberCodec,
  pointCodec,
  readParam,
  writeParam,
} from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import {
  CAMERA_DRIFT,
  COLOUR_IN_THE_DARK,
  COMET_TAILS,
  HELD_GHOSTS,
  HIGHLIGHT_WARP,
  SCRAMBLED_LOOP,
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
    look: SCRAMBLED_LOOP,
    laps: 'echo',
    says: 'The channel arrives with its sync suppressed, and the loop feeds the torn lines back into the shadows.',
    x: {
      key: 'hDetuneHz',
      low: 'leans right',
      high: 'leans left',
      min: -30,
      max: 30,
      step: 1,
    },
    y: {
      key: 'cfbGain',
      low: 'soft colour',
      high: 'hard colour',
      min: 0.9,
      max: 1.8,
      step: 0.01,
    },
    hits: [knockTheDelay(6, 2.5, 0.02)],
  },
  {
    slug: 'comets',
    name: 'Comet tails',
    look: COMET_TAILS,
    laps: 'echo',
    says: 'A tube camera drags a tail behind each highlight, and a tint error turns the tail\u2019s hue on every lap.',
    x: {
      key: 'fbShiftX',
      low: 'stream left',
      high: 'stream right',
      min: 0.02,
      max: -0.02,
      step: 0.001,
    },
    y: {
      key: 'fbShiftY',
      low: 'stream down',
      high: 'stream up',
      min: -0.02,
      max: 0.02,
      step: 0.001,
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
    says: 'The camera sits off square to a monitor with its tint off, so each lap turns the picture and its hue.',
    x: {
      key: 'fbRotateDeg',
      low: 'turns left',
      high: 'turns right',
      min: -2,
      max: 2,
      step: 0.01,
    },
    y: {
      key: 'tintDeg',
      low: 'hue creeps',
      high: 'hue races',
      min: 8,
      max: 60,
      step: 1,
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
    laps: 'colour',
    says: 'Brightness pulls the delay of a colour loop, so every shade in the highlights runs through the rainbow at its own speed.',
    x: {
      key: 'cfbServoUs',
      low: 'in step',
      high: 'split apart',
      min: 0.02,
      max: 0.12,
      step: 0.01,
    },
    y: {
      key: 'cfbKeyLevel',
      low: 'whole picture',
      high: 'only the brightest',
      min: 8,
      max: 45,
      step: 1,
    },
    hits: [
      {
        name: 'Flood the key',
        slot: wobble(13, 'cfbKeyLevel', 'trig', 0.8, -1, [0, 60]),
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

const spanCodec = ({ min, max }: PadAxis) =>
  numberCodec(Math.min(min, max), Math.max(min, max))

const padCodec = ({ x, y }: (typeof PATCHES)[number]) =>
  pointCodec(spanCodec(x), spanCodec(y))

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

export function FeedbackPanel({ engine, onWhack }: StoryProps) {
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
