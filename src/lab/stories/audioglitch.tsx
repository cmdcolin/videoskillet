import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import {
  ResetButton,
  ToggleButton,
  ToggleButtonGroup,
} from '../../ui/LabDiagram'
import { DrumKeys } from '../DrumKeys'
import { useDrumMachine } from '../drumMachine'
import {
  dropParam,
  flagCodec,
  numberCodec,
  pointCodec,
  readParam,
  writeParam,
} from '../hashParams'
import styles from '../lab.module.css'
import { wear, wobble } from '../looks'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { XYPad } from '../XYPad'

import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis, PadPoint } from '../XYPad'

const SUPPRESSED_SYNC = 3

// A pad axis turns a control, or, with `slot`, the depth of the routing that
// carries the kick into that control.
type Knob = PadAxis & { slot?: number }

interface Patch {
  slug: string
  name: string
  says: string
  look: Look
  x: Knob
  y: Knob
  fix?: { name: string; patch: Look['patch'] }
}

const PATCHES: readonly Patch[] = [
  {
    slug: 'supply',
    name: 'Power supply',
    says: 'Each kick pulls down the supply that the sound amplifier shares with the scan circuits.',
    look: {
      patch: {
        audioRoll: 5,
        audioTear: 130,
        audioLoad: 2.2,
        hvSagUs: 4,
        audioSagUs: 24,
        hvRing: 0.5,
        vHold: 0.45,
        hHold: 0.3,
        noiseIre: 2,
        chromaGain: 1.6,
        crtSat: 1.3,
      },
    },
    x: {
      key: 'audioLoad',
      low: 'light draw',
      high: 'heavy draw',
      min: 0,
      max: 12,
      step: 0.1,
    },
    y: {
      key: 'audioRoll',
      low: 'holds',
      high: 'lurches',
      min: 0,
      max: 32,
      step: 0.5,
    },
    fix: {
      name: 'Regulated',
      patch: {
        audioLoad: 0,
        audioSagUs: 0,
        audioRoll: 0,
        audioTear: 0,
        hvSagUs: 0,
      },
    },
  },
  {
    slug: 'deflection',
    name: 'Deflection',
    says: 'The audio waveform drives the horizontal deflection and the tint, one sample per scan line.',
    look: {
      patch: {
        audioBendUs: 25,
        audioHueDeg: 90,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
    },
    x: {
      key: 'audioBendUs',
      low: 'straight',
      high: 'bent',
      min: 0,
      max: 80,
      step: 1,
    },
    y: {
      key: 'audioHueDeg',
      low: 'tint holds',
      high: 'tint swings',
      min: 0,
      max: 180,
      step: 1,
    },
  },
  {
    slug: 'subcarrier',
    name: 'Subcarrier',
    says: 'Each kick pulls the colour oscillator off frequency, so the hue runs along every line.',
    look: {
      patch: { chromaGain: 2.6, crtSat: 1.6, killThresh: 0 },
      mod: [wobble(1, 'scDetuneKHz', 'hit', 1, 0.3, [-200, 200])],
    },
    x: {
      key: 'scDetuneKHz',
      slot: 1,
      low: 'on frequency',
      high: 'pulled far',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'chromaGain',
      low: 'pale',
      high: 'hot',
      min: 1,
      max: 4,
      step: 0.05,
    },
  },
  {
    slug: 'scrambler',
    name: 'Scrambler',
    says: 'An envelope follower turns up a cable scrambler\u2019s sync suppression on each kick.',
    look: {
      patch: {
        chromaGain: 2.4,
        crtSat: 1.5,
        killThresh: 0,
        accLagLines: 30,
        afpcLagLines: 40,
        hHold: 0.3,
        scrambleMode: SUPPRESSED_SYNC,
      },
      mod: [wobble(1, 'scramble', 'hit', 1, 0.7, [0, 1])],
    },
    x: {
      key: 'scramble',
      slot: 1,
      low: 'kick ignored',
      high: 'kick tears',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'scramble',
      low: 'clear between kicks',
      high: 'torn between kicks',
      min: 0,
      max: 0.5,
      step: 0.01,
    },
  },
  {
    slug: 'loop',
    name: 'Colour loop',
    says: 'An envelope follower opens the gain of a colour feedback loop and lengthens its delay on each kick, so the colour builds on itself and turns with the drum.',
    look: {
      patch: {
        cfbMix: 0.9,
        cfbLines: 2,
        chromaGain: 2.8,
        crtSat: 1.7,
        noiseIre: 1.2,
        cfbGenlock: 1,
        cfbGain: 1.08,
        cfbDelayUs: 0.419,
        cfbReturn: 1,
        killThresh: 0,
      },
      mod: [
        wobble(1, 'cfbGain', 'hit', 1, 0.1, [-3, 3]),
        wobble(2, 'cfbDelayUs', 'hit', 1, 0.02, [0, 63]),
      ],
    },
    x: {
      key: 'cfbGain',
      slot: 1,
      low: 'kick ignored',
      high: 'kick floods',
      min: 0,
      max: 0.2,
      step: 0.005,
    },
    y: {
      key: 'cfbGain',
      low: 'dies between kicks',
      high: 'builds between kicks',
      min: 0.6,
      max: 1.15,
      step: 0.01,
    },
  },
]

const valueOf = ({ patch, mod }: Look, { key, slot }: Knob) =>
  slot === undefined
    ? (patch[key] ?? DEFAULT_CONTROLS[key])
    : (mod?.find(m => m.id === slot)?.depth ?? 0)

const rest = ({ look, x, y }: Patch): PadPoint => ({
  x: valueOf(look, x),
  y: valueOf(look, y),
})

const twist = (look: Look, knob: Knob, value: number): Look =>
  knob.slot === undefined
    ? { ...look, patch: { ...look.patch, [knob.key]: value } }
    : {
        ...look,
        mod: (look.mod ?? []).map(m =>
          m.id === knob.slot ? { ...m, depth: value } : m,
        ),
      }

// The patch with the pad's two knobs turned to `at`.
const turned = ({ look, x, y }: Patch, at: PadPoint): Look =>
  twist(twist(look, x, at.x), y, at.y)

const spanCodec = ({ min, max }: PadAxis) => numberCodec(min, max)

const padCodec = ({ x, y }: Patch) => pointCodec(spanCodec(x), spanCodec(y))

// Played by hand over the beat. With the burst lost, the colour oscillator runs
// free and the chroma AGC opens up because it has no burst to measure.
const THROWS: readonly Throw[] = [
  {
    name: 'Pull the colour crystal',
    key: 'a',
    peak: { burstLock: 0, scDetuneKHz: 0.08, chromaGain: 3 },
    frames: 80,
  },
  { name: 'Flip the polarity', key: 's', peak: { invert: 1 }, frames: 8 },
]

const patchFromHash = () =>
  Math.max(
    0,
    PATCHES.findIndex(p => p.slug === readParam('patch')),
  )

export function AudioglitchPanel({
  engine,
  on,
  onWhack,
  onSoundFile,
}: StoryProps) {
  const [chosen, setChosen] = useState(patchFromHash)
  const drums = useDrumMachine(engine, on ? 1 : 0)
  const [fixed, setFixed] = useHashState('fix', flagCodec, false)
  const patch = PATCHES[chosen]!
  const fix = patch.fix
  const home = rest(patch)
  const [at, setAt] = useHashState('pad', padCodec(patch), home)

  useEffect(() => onWhack(drums.thump))
  useEffect(() => onSoundFile(drums.openOwn))

  useEffect(() => {
    const look = turned(patch, at)
    wear(
      engine,
      fix && fixed ? { ...look, patch: { ...look.patch, ...fix.patch } } : look,
    )
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, fixed, at])

  return (
    <div className={styles.booth}>
      <DrumKeys drums={drums} />
      <div className={styles.intoRow}>
        <span className={styles.lineLabel} aria-hidden="true">
          Into
        </span>
        <ToggleButtonGroup
          label="The sound goes into"
          options={PATCHES.map(p => p.name)}
          value={chosen}
          onChange={index => {
            writeParam('patch', PATCHES[index]!.slug)
            dropParam('pad')
            setChosen(index)
            setAt(rest(PATCHES[index]!))
          }}
        />
        {fix ? (
          <ToggleButton label={fix.name} pressed={fixed} onChange={setFixed} />
        ) : null}
      </div>
      <p className={styles.padReading}>{patch.says}</p>
      <XYPad
        label={`${patch.name} patch`}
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
      <Throws engine={engine} throws={THROWS} />
    </div>
  )
}
