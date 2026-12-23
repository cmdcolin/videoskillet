import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { clamp } from '../../core/math'
import { ToggleButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { DrumKeys } from '../DrumKeys'
import { withDrums } from '../drumMachine'
import {
  dropParam,
  flagCodec,
  numberCodec,
  pointCodec,
  readParam,
  writeParam,
} from '../hashParams'
import styles from '../lab.module.css'
import { FAILING_SET, STEADY_TAPE, wear, wobble } from '../looks'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { useSongLook } from '../useSongLook'
import { XYPad } from '../XYPad'

import type { Controls, ModSlot } from '../../core/controls'
import type { Drums } from '../drumMachine'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis, PadPoint } from '../XYPad'

const SUPPRESSED_SYNC = 3

// A pad axis turns a control, or, with `slot`, the depth of the routing that
// carries the kick into that control. With `pulls`, the kick lowers the control.
type Knob = PadAxis & { slot?: number; pulls?: boolean }

interface Patch {
  slug: string
  name: string
  look: Look
  x: Knob
  y: Knob
  fix?: { name: string; patch: Look['patch'] }
}

// The amplifier draws on the set's own supply, so a kick pulls the raster over.
const SUPPLY_SLUMPS = wobble(3, 'hvSagUs', 'hit', 1, 0.45, [0, 60])

const PATCHES: readonly Patch[] = [
  {
    // The amplifier shares the set's supply, so a kick empties it: the raster
    // rings, grows and rolls, and snow comes up as the tuner starves.
    slug: 'supply',
    name: 'power supply',
    look: {
      patch: {
        ...FAILING_SET,
        audioRoll: 10,
        audioSagUs: 30,
        hvRing: 0.9,
        vHold: 0.3,
        hHold: 0.2,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'audioLoad', 'hit', 1, 0.7, [0, 12]),
        wobble(2, 'vSize', 'hit', 1, 0.12, [0.01, 4]),
        wobble(3, 'noiseIre', 'hit', 1, 0.12, [0, 150]),
      ],
    },
    x: {
      key: 'audioLoad',
      slot: 1,
      low: 'light draw',
      high: 'heavy draw',
      min: 0,
      max: 1,
      step: 0.01,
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
      name: 'Regulated supply',
      patch: { audioSagUs: 0, audioRoll: 0, hvSagUs: 0 },
    },
  },
  {
    // Each kick sets off a deck's dropout patcher from the shadows up, and its
    // timebase corrector takes the outline of the picture for sync.
    slug: 'patcher',
    name: 'dropout patcher',
    look: {
      patch: {
        misfireMode: 2,
        misfireLevelIre: 0,
        misfireNoiseIre: 10,
        misfireWanderUs: 4,
        noiseIre: 3,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'misfireLevelIre', 'hit', 1, 0.6, [0, 110]),
        wobble(2, 'relockPull', 'hit', 1, 0.6, [0, 1]),
      ],
    },
    x: {
      key: 'misfireLevelIre',
      slot: 1,
      low: 'kick ignored',
      high: 'kick shatters',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'relockPull',
      slot: 2,
      low: 'lines hold',
      high: 'lines tear',
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  {
    // The kick turns up an audio mixer beside the picture, whose bass is the
    // brightness of whole areas of the screen. A worn deck records the flood
    // and takes it for a fault, and a camera at the monitor lets it burn on.
    slug: 'mixer',
    name: 'audio mixer',
    look: {
      patch: {
        deskOn: 1,
        deskQuality: 0.4,
        deskLeakPct: 0,
        deskDry: 0.95,
        deskFader: 0.12,
        syncSlicer: 1,
        deckAfterMixer: 1,
        misfireMode: 1,
        misfireLevelIre: 64,
        misfireNoiseIre: 20,
        misfireWanderUs: 9,
        relockLevelIre: 80,
        noiseIre: 3,
        chromaGain: 2.6,
        hvSagUs: 5,
        fbMix: 0.3,
        fbGain: 1,
        fbZoom: 1.05,
      },
      mod: [
        wobble(1, 'deskFader', 'hit', 1, 0.3, [0, 3]),
        wobble(2, 'deskBassDb', 'hit', 1, 0.5, [-15, 24]),
        wobble(3, 'relockPull', 'hit', 1, 1, [0, 1]),
        wobble(4, 'vSize', 'hit', 1, 0.045, [0.01, 4]),
        wobble(5, 'fbMix', 'hit', 1, 0.4, [0, 1]),
      ],
    },
    x: {
      key: 'deskFader',
      slot: 1,
      low: 'kick ignored',
      high: 'kick floods',
      min: 0,
      max: 0.6,
      step: 0.01,
    },
    y: {
      key: 'deskBassDb',
      low: 'bass flat',
      high: 'bass up',
      min: 0,
      max: 15,
      step: 0.5,
    },
  },
  {
    slug: 'ghost',
    name: 'ghost',
    look: {
      patch: {
        ...FAILING_SET,
        ghostDelayUs: 6,
        ghostGain: 0.15,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        SUPPLY_SLUMPS,
        wobble(1, 'ghostGain', 'hit', 1, 0.4, [-1, 1]),
        wobble(2, 'ghostDelayUs', 'hit', 1, 0.2, [0, 20]),
      ],
    },
    x: {
      key: 'ghostGain',
      slot: 1,
      low: 'kick ignored',
      high: 'kick doubles',
      min: 0,
      max: 0.5,
      step: 0.01,
    },
    y: {
      key: 'ghostDelayUs',
      low: 'ghost close',
      high: 'ghost far',
      min: 0,
      max: 14,
      step: 0.1,
    },
  },
  {
    // The amplifier's output lands on the video cable with the kick, over sync
    // and picture alike.
    slug: 'cable',
    name: 'video cable',
    look: {
      patch: {
        ...FAILING_SET,
        syncSlicer: 0,
        agc: 0,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'audioIre', 'hit', 1, 0.4, [0, 150]),
        wobble(2, 'hvSagUs', 'hit', 1, 0.13, [-100, 100]),
      ],
    },
    x: {
      key: 'audioIre',
      slot: 1,
      low: 'quiet',
      high: 'loud',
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
    // The kick opens the wire from the amplifier to the yoke, so the bass bends
    // the picture for as long as the kick lasts.
    slug: 'deflection',
    name: 'deflection',
    look: {
      patch: {
        ...FAILING_SET,
        hHold: 0.1,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'audioBendUs', 'hit', 1, 0.5, [-80, 80]),
        wobble(2, 'audioHueDeg', 'hit', 1, 0.35, [-180, 180]),
        wobble(3, 'relockPull', 'hit', 1, 0.6, [0, 1]),
      ],
    },
    x: {
      key: 'audioBendUs',
      slot: 1,
      low: 'straight',
      high: 'bent',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'audioHueDeg',
      slot: 2,
      low: 'tint holds',
      high: 'tint swings',
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  {
    // The kick opens the camera's fader and pushes it in, so the trails burn on
    // after the hit, and the corrector rips them along the outlines.
    slug: 'camera',
    name: 'camera loop',
    look: {
      patch: {
        ...FAILING_SET,
        fbMix: 0.2,
        fbGain: 1.2,
        fbZoom: 1.05,
        fbRotateDeg: 1,
        fbHalo: 1.2,
        fbHaloPx: 14,
        fbKnee: 1,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'fbMix', 'hit', 1, 0.5, [0, 1]),
        wobble(2, 'fbZoom', 'hit', 1, 0.1, [1, 2]),
        wobble(3, 'relockPull', 'hit', 1, 0.8, [0, 1]),
      ],
    },
    x: {
      key: 'fbMix',
      slot: 1,
      low: 'kick ignored',
      high: 'kick burns on',
      min: 0,
      max: 0.8,
      step: 0.01,
    },
    y: {
      key: 'fbRotateDeg',
      low: 'level',
      high: 'tilted',
      min: 0,
      max: 3,
      step: 0.05,
    },
  },
  {
    slug: 'scrambler',
    name: 'scrambler',
    look: {
      patch: {
        ...FAILING_SET,
        chromaGain: 2.4,
        crtSat: 1.5,
        killThresh: 0,
        accLagLines: 30,
        afpcLagLines: 40,
        hHold: 0.3,
        scrambleMode: SUPPRESSED_SYNC,
      },
      mod: [SUPPLY_SLUMPS, wobble(1, 'scramble', 'hit', 1, 0.35, [0, 1])],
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
    // The kick starves the vertical output stage. The same beam lands in a
    // thinner raster, so the squashed picture burns brighter.
    slug: 'height',
    name: 'picture height',
    look: {
      patch: { ...FAILING_SET, chromaGain: 1.8, crtSat: 1.4, crtBloom: 0.6 },
      mod: [
        wobble(1, 'vSize', 'hit', 1, -0.2, [0.01, 4]),
        wobble(2, 'hvSagUs', 'hit', 1, 0.13, [-100, 100]),
        wobble(3, 'crtBloom', 'hit', 1, 0.35, [0, 6]),
      ],
    },
    x: {
      key: 'vSize',
      slot: 1,
      pulls: true,
      low: 'kick ignored',
      high: 'kick squashes',
      min: 0,
      max: 0.25,
      step: 0.005,
    },
    y: {
      key: 'vSize',
      low: 'short between kicks',
      high: 'full between kicks',
      min: 0.6,
      max: 1,
      step: 0.01,
    },
  },
  {
    slug: 'loop',
    name: 'colour loop',
    look: {
      patch: {
        ...STEADY_TAPE,
        cfbMix: 0.8,
        cfbLines: 2,
        chromaGain: 3,
        crtSat: 1.7,
        noiseIre: 3,
        hvSagUs: 5,
        cfbGenlock: 1,
        cfbGain: 1,
        cfbDelayUs: 0.419,
        cfbReturn: 1,
      },
      mod: [
        wobble(1, 'cfbGain', 'hit', 1, 0.05, [-3, 3]),
        wobble(2, 'cfbDelayUs', 'hit', 1, 0.05, [0, 63]),
        wobble(3, 'hvSagUs', 'hit', 1, 0.2, [-100, 100]),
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
  {
    slug: 'subcarrier',
    name: 'subcarrier',
    look: {
      patch: { ...FAILING_SET, chromaGain: 2.6, crtSat: 1.6 },
      mod: [
        wobble(1, 'scDetuneKHz', 'hit', 1, 0.3, [-200, 200]),
        wobble(2, 'hvSagUs', 'hit', 1, 0.15, [-100, 100]),
        wobble(3, 'relockPull', 'hit', 1, 0.8, [0, 1]),
      ],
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
]

const sign = ({ pulls }: Knob) => (pulls ? -1 : 1)

const valueOf = ({ patch, mod }: Look, knob: Knob) =>
  knob.slot === undefined
    ? (patch[knob.key] ?? DEFAULT_CONTROLS[knob.key])
    : sign(knob) * (mod?.find(m => m.id === knob.slot)?.depth ?? 0)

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
          m.id === knob.slot ? { ...m, depth: sign(knob) * value } : m,
        ),
      }

// The patch with the pad's two knobs turned to `at`.
const turned = ({ look, x, y }: Patch, at: PadPoint): Look =>
  twist(twist(look, x, at.x), y, at.y)

// A knob's value as the board and the bay have it.
const knobOn = (board: Controls, slots: readonly ModSlot[], knob: Knob) =>
  clamp(
    knob.slot === undefined
      ? board[knob.key]
      : sign(knob) * (slots.find(s => s.id === knob.slot)?.depth ?? 0),
    knob.min,
    knob.max,
  )

// Whether the board still has what this preset set, leaving out its knobs.
const kept = (board: Controls, { look, x, y, fix }: Patch, fixed: boolean) =>
  holds(
    board,
    fix && fixed ? { ...look.patch, ...fix.patch } : look.patch,
    [x, y].filter(knob => knob.slot === undefined).map(knob => knob.key),
  )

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

// After the patches comes the whole set, which moves from look to look with the
// parts of the song. It has no knobs of its own.
const WHOLE_SET = { slug: 'song', name: 'whole set' }
const CHOICES = [...PATCHES, WHOLE_SET]
const SONG = PATCHES.length

const patchFromHash = () =>
  Math.max(
    0,
    CHOICES.findIndex(p => p.slug === readParam('patch')),
  )

export const AudioglitchPanel = withDrums(function AudioglitchBooth({
  engine,
  onWhack,
  onSoundFile,
  drums,
}: StoryProps & { drums: Drums }) {
  const [chosen, setChosen] = useState(patchFromHash)
  const whole = chosen === SONG
  const patch = PATCHES[chosen] ?? PATCHES[0]!
  const [fixed, setFixed] = useHashState('fix', flagCodec, false, () => {
    const board = engine.getControls()
    return patch.fix !== undefined && holds(board, patch.fix.patch)
  })
  const fix = whole ? undefined : patch.fix
  const home = rest(patch)
  const [at, setAt] = useHashState('pad', padCodec(patch), home, () => {
    const board = engine.getControls()
    const slots = engine.getModSlots()
    return {
      x: knobOn(board, slots, patch.x),
      y: knobOn(board, slots, patch.y),
    }
  })
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () => reopened && !whole && !kept(engine.getControls(), patch, fixed),
  )
  const pick = (index: number) => {
    writeParam('patch', CHOICES[index]!.slug)
    dropParam('pad')
    setChosen(index)
    setAt(rest(PATCHES[index] ?? PATCHES[0]!))
    if (lost) engine.applyControls(STORE_AT_REST)
    setLost(false)
  }

  useEffect(() => onWhack(drums.thump))
  useEffect(() => onSoundFile(drums.openOwn))

  useSongLook(engine, drums, whole)

  useEffect(() => {
    if (whole) return
    const look = turned(patch, at)
    wear(
      engine,
      // A supply that holds steady passes nothing of the kick on.
      fix && fixed ? { patch: { ...look.patch, ...fix.patch } } : look,
    )
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, fixed, at, whole])

  return (
    <div className={styles.booth}>
      <DrumKeys drums={drums} play />
      <div className={styles.intoRow}>
        <span className={styles.lineLabel} aria-hidden="true">
          Into
        </span>
        <ToggleButtonGroup
          label="The sound goes into"
          options={CHOICES.map(p => p.name)}
          value={lost ? -1 : chosen}
          onChange={pick}
        />
        {fix ? (
          <ToggleButton
            label={fix.name}
            pressed={fixed}
            onChange={to => {
              setLost(false)
              setFixed(to)
            }}
          />
        ) : null}
      </div>
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      {whole ? null : (
        <XYPad
          label={`${patch.name} patch`}
          x={patch.x}
          y={patch.y}
          at={at}
          home={home}
          onMove={to => {
            setLost(false)
            setAt(to)
          }}
        />
      )}
      <Throws engine={engine} throws={THROWS} />
    </div>
  )
})
