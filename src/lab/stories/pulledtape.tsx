import { useEffect, useState } from 'react'

import { clamp } from '../../core/math'
import { Button, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { wear, wobble } from '../looks'
import { CyclePresets } from '../LoopButton'
import { Extra } from '../more'
import { Range } from '../Range'
import { holds, useReopened } from '../reopened'
import { TapeTracks } from '../TapeTracks'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { usePresetCycle } from '../usePresetCycle'
import { usePress } from '../usePress'
import { XYPad } from '../XYPad'

import type { Controls } from '../../core/controls'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PressAt } from '../usePress'
import type { PadAxis, PadPoint } from '../XYPad'

// Each track the heads cross is a strip of the picture, so a harder pull cuts
// it finer.
const PULL: PadAxis = {
  key: 'loosePull',
  low: 'big chunks',
  high: 'threads',
  min: 2,
  max: 50,
  step: 1,
}

const SPREAD: PadAxis = {
  key: 'looseUnevenUs',
  low: 'strips line up',
  high: 'strips fly apart',
  min: 0,
  max: 39.2,
  step: 0.28,
}

const TAPE: Partial<Controls> = { looseOn: 1, chromaGain: 1.25, noiseIre: 1.5 }

// The heads wander along the tape, so the strip that plays the present goes up
// and down the picture and the subject comes together as it passes.
const WANDERS = wobble(1, 'looseAt', 'sine', 0.08, 0.35, [0, 1])

// `home` is where the pad starts and `tint` where the fader does.
const PULLS: readonly {
  slug: string
  name: string
  home: PadPoint
  tint: number
  look: Look
}[] = [
  {
    slug: 'curls',
    name: 'curling strips',
    home: { x: 14, y: 34 },
    tint: 0,
    look: { patch: TAPE },
  },
  {
    slug: 'wander',
    name: 'coming together',
    home: { x: 14, y: 34 },
    tint: 0,
    look: { patch: TAPE, mod: [WANDERS] },
  },
  {
    slug: 'chunks',
    name: 'big chunks',
    home: { x: 5, y: 34 },
    tint: 0,
    look: { patch: TAPE },
  },
  {
    slug: 'threads',
    name: 'threads',
    home: { x: 40, y: 34 },
    tint: 0,
    look: { patch: TAPE },
  },
  {
    slug: 'tinted',
    name: 'tinted strips',
    home: { x: 14, y: 34 },
    tint: 0.3,
    look: { patch: TAPE },
  },
]

const SLIPS = ['by themselves', 'on the kick'] as const

const throwsAt = (matrixClip: number): readonly Throw[] => [
  {
    name: 'Yank the tape',
    key: 'a',
    peak: { loosePull: 62, looseUnevenUs: 39.2 },
    frames: 16,
  },
  {
    // The colour is turned up until even a dark ground takes each strip's hue.
    name: 'Tint every strip',
    key: 's',
    peak: { looseTint: 1, chromaGain: 8, crtSat: 3, matrixClip },
    frames: 8,
  },
  {
    // Every strip lines up in its own colours, so the picture is whole while held.
    name: 'Put it back together',
    key: 'd',
    peak: { looseUnevenUs: 0, looseTint: 0 },
    frames: 24,
  },
]

// How hard the guns clip while every strip is tinted. Clipping lights up the dark
// parts of the portrait, but on moving clips it flashed more than three times a
// second, so any other picture gets a little of it.
const THROWS = throwsAt(0.2)
const PORTRAIT_THROWS = throwsAt(1)

const AT = pointCodec(
  numberCodec(PULL.min, PULL.max),
  numberCodec(SPREAD.min, SPREAD.max),
)

const steered = ({ x, y }: PadPoint) => ({ loosePull: x, looseUnevenUs: y })

const onPad = ({ loosePull, looseUnevenUs }: Controls) => ({
  x: clamp(loosePull, PULL.min, PULL.max),
  y: clamp(looseUnevenUs, SPREAD.min, SPREAD.max),
})

const knocked = () => ({ loosePull: between(35, 62), looseUnevenUs: 39.2 })

const FACE = 0.42
const NUDGE = 0.02

// A drag up or down the picture picks the part of it that stays whole.
export function PulledtapeStage({ engine }: StoryProps) {
  const [whole, setWhole] = useHashState(
    'whole',
    numberCodec(0, 1),
    FACE,
    () => engine.getControls().looseAt,
  )
  const move = (y: number) => setWhole(clamp(y, 0, 1))
  const point = (hand: PressAt, el: HTMLDivElement) => {
    const r = el.getBoundingClientRect()
    move((hand.clientY - r.top) / r.height)
  }
  const { ref, handlers } = usePress<HTMLDivElement>({
    down: point,
    move: point,
  })

  useEffect(() => {
    engine.applyControls({ looseAt: whole })
  }, [engine, whole])

  return (
    <div
      ref={ref}
      className={styles.dragStage}
      role="slider"
      aria-label="The part of the picture that stays whole"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(100 * whole)}
      aria-valuetext={`${Math.round(100 * whole)}% of the way down`}
      tabIndex={0}
      {...handlers}
      onKeyDown={e => {
        const by = { ArrowUp: -NUDGE, ArrowDown: NUDGE }[e.key]
        if (by === undefined) return
        e.preventDefault()
        move(whole + by)
      }}
    />
  )
}

export function PulledtapePanel({
  engine,
  onWhack,
  onBackdrop = false,
}: StoryProps) {
  useJolt({ engine, onWhack }, knocked)
  const [chosen, setChosen] = useHashState(
    'pull',
    slugCodec(PULLS.map(p => p.slug)),
    0,
  )
  const { look, home, tint: homeTint } = PULLS[chosen]!
  const [at, setAt] = useHashState('pad', AT, home, () =>
    onPad(engine.getControls()),
  )
  const [tint, setTint] = useHashState(
    'tint',
    numberCodec(0, 1),
    homeTint,
    () => engine.getControls().looseTint,
  )
  const [slip, setSlip] = useHashState(
    'slip',
    slugCodec(['alone', 'kick']),
    0,
    () => engine.getControls().looseSlip,
  )
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () => reopened && !holds(engine.getControls(), look.patch),
  )
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    setChosen(index)
    setAt(PULLS[index]!.home)
    setTint(PULLS[index]!.tint)
    setLost(false)
    setTake(n => n + 1)
  }
  const cycle = usePresetCycle(() => pick((chosen + 1) % PULLS.length))

  useEffect(() => {
    wear(engine, { ...look, patch: { ...look.patch, ...steered(at) } })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, look, take])

  useEffect(() => {
    engine.applyControls(steered(at))
  }, [engine, at])

  useEffect(() => {
    engine.applyControls({ looseTint: tint, looseSlip: slip })
  }, [engine, tint, slip])

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <ToggleButtonGroup
          label="Preset"
          options={PULLS.map(p => p.name)}
          value={lost ? -1 : chosen}
          onChange={index => {
            cycle.stop()
            pick(index)
          }}
        />
        <CyclePresets cycle={cycle} />
      </div>
      <XYPad
        label="Tape"
        x={PULL}
        y={SPREAD}
        at={at}
        home={home}
        onMove={setAt}
      />
      <TapeTracks
        engine={engine}
        range={PULL}
        onPull={x => setAt(on => ({ ...on, x }))}
      />
      <Throws
        engine={engine}
        throws={onBackdrop ? PORTRAIT_THROWS : THROWS}
        label="Tape"
      />
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      <Extra>
        <div className={styles.row}>
          <span className={styles.lineLabel} aria-hidden="true">
            Strips slip
          </span>
          <ToggleButtonGroup
            label="Strips slip"
            options={[...SLIPS]}
            value={slip}
            onChange={setSlip}
          />
          {slip === 1 ? (
            <Button
              type="button"
              onClick={() => engine.audioState.strikeByHand()}
            >
              Slip now
            </Button>
          ) : null}
        </div>
        <label className={styles.fader}>
          Tinted strips
          <Range min={0} max={1} step={0.01} value={tint} onTurn={setTint} />
        </label>
        <p className={styles.stickHint}>
          The heads (white) read a strip of the picture from each track they
          cross. Drag the tape to pull it.
        </p>
        <p className={styles.stickHint}>
          {slip === 1 ? 'Play a sound, and the strips jump on each kick. ' : ''}
          Tap the TV picture, or drag up or down it, to choose the part that
          stays whole.
        </p>
      </Extra>
    </div>
  )
}
