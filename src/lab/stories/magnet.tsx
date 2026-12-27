import { useEffect, useState } from 'react'

import { clamp } from '../../core/math'
import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import {
  FILMED,
  LOOP_LETS_GO,
  TUBE_CAMERA,
  WEAK_SUPPLY,
  wear,
  wobble,
  WORN_TAPE,
} from '../looks'
import { CyclePresets } from '../LoopButton'
import { MAGNET_AXLES, magnetPlace, usePlaceLoop } from '../placeLoop'
import { Range } from '../Range'
import { holds, useReopened } from '../reopened'
import { ResetPlace } from '../ResetPlace'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { usePresetCycle } from '../usePresetCycle'
import { usePress } from '../usePress'

import type { Engine } from '../../core/gpu/pipeline'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PressAt } from '../usePress'

const HOME = { x: 0.62, y: 0.42 }
const NUDGE = 0.02

// The magnet sits on a loudspeaker's cone. While sound is playing, a kick
// drives the voice coil against the magnet, so the picture springs out of its
// field and falls back in. A coil that added to the field would leave the
// loudest kick on the mask, and the picture would stop answering.
const COIL_AGAINST = wobble(1, 'magField', 'hit', 1, -0.4, [-2, 2])

// In a loop the field is weak, so there a kick throws the whole picture round.
const COIL_THROWS = wobble(1, 'magPull', 'hit', 1, 0.32, [0, 0.5])

// The bass draws on the same supply as the picture, so each kick pulls it down
// and the raster heaves sideways.
const SUPPLY_SLUMPS = wobble(2, 'hvSagUs', 'hit', 1, 0.45, [0, 60])

// On the bare picture the mask keeps most of the field, so the colours stay
// wherever the magnet has been. The tape's grain and dropouts bend round the
// magnet with the picture, like filings.
const BARE: Look = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    hvSagUs: 4,
    magPull: 0.12,
    magStain: 1.8,
    magReach: 0.28,
    magHold: 0.6,
    chromaGain: 1.4,
    crtSat: 1.2,
  },
  mod: [COIL_AGAINST, SUPPLY_SLUMPS],
}

// A camera films the screen, so each lap drags the last one the same step
// round the magnet and the trails swirl. The mask keeps nothing here, because a
// stain would go round too and turn grey.
const SWIRL: Look = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    ...TUBE_CAMERA,
    hvSagUs: 6,
    noiseIre: 2,
    chromaNoiseIre: 5,
    magPull: 0.16,
    magStain: 0,
    magReach: 0.4,
    fbMix: 0.72,
    fbGain: 1.15,
    fbZoom: 1.003,
    fbShiftX: -0.012,
    fbFocus: 0.3,
    fbBlack: 0.05,
    fbKnee: 0.9,
    fbVign: 0.3,
    chromaGain: 1.35,
    crtSat: 1.15,
  },
  mod: [COIL_THROWS, SUPPLY_SLUMPS, LOOP_LETS_GO],
}

// The camera's image orthicon rings every highlight with dark, so the loop
// grows stripes. The magnet combs them round itself, and each bright stripe
// drags its own lines on the weak supply.
const COMBED: Look = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    hvSagUs: 4,
    fbLag: 0.3,
    crtBloom: 0.5,
    magPull: 0.08,
    magStain: 0.3,
    magReach: 0.4,
    fbMix: 0.5,
    fbGain: 1.25,
    fbZoom: 1.004,
    fbFocus: 3,
    fbBlack: 0.04,
    fbKnee: 1,
    fbVign: 0.2,
    fbHalo: 1.4,
    fbHaloPx: 16,
    chromaGain: 1.5,
    crtSat: 1.3,
  },
  mod: [COIL_THROWS, SUPPLY_SLUMPS, LOOP_LETS_GO],
}

const OVER: readonly { slug: string; name: string; look: Look }[] = [
  { slug: 'bare', name: 'bare picture', look: BARE },
  { slug: 'swirl', name: 'colour swirl', look: SWIRL },
  { slug: 'stripes', name: 'zebra stripes', look: COMBED },
]

const THROWS: readonly Throw[] = [
  {
    // The coil round the tube fires with the magnet still on it.
    name: 'Degauss',
    key: 'a',
    peak: { degauss: 1, magPull: 0.3, magReach: 0.45 },
    frames: 60,
  },
  { name: 'Turn it over', key: 's', peak: { magField: -1.4 }, frames: 16 },
  {
    name: 'Bigger magnet',
    key: 'd',
    peak: { magPull: 0.2, magReach: 0.45, magField: 1.8 },
    frames: 16,
  },
  {
    name: 'Film the set',
    key: 'g',
    peak: FILMED,
    frames: 30,
  },
]

const AT = pointCodec(numberCodec(0, 1), numberCodec(0, 1))
const unit = (v: number) => Math.min(1, Math.max(0, v))

const useMagnetAt = (engine: Engine) =>
  useHashState('at', AT, HOME, () => {
    const { magX, magY } = engine.getControls()
    return { x: unit(magX), y: unit(magY) }
  })

const hold = (engine: Engine, x: number, y: number) =>
  engine.applyControls({ magX: unit(x), magY: unit(y) })

// The magnet follows the pointer over the glass and stays where it is let go.
export function MagnetStage({ engine }: StoryProps) {
  const [at, setAt] = useMagnetAt(engine)
  const loop = usePlaceLoop(engine, to =>
    setAt({ x: unit(to.x), y: unit(1 - to.y) }),
  )
  const move = (x: number, y: number) => {
    loop.hand({ x: unit(x), y: 1 - unit(y) })
    setAt({ x: unit(x), y: unit(y) })
  }
  const point = (hand: PressAt, el: HTMLDivElement) => {
    const r = el.getBoundingClientRect()
    move((hand.clientX - r.left) / r.width, (hand.clientY - r.top) / r.height)
  }
  const { ref, handlers } = usePress<HTMLDivElement>({
    down: point,
    move: point,
  })

  useEffect(() => {
    hold(engine, at.x, at.y)
  }, [engine, at])

  // The panel's Reset puts the magnet back on the board, and it moves here too.
  useEffect(
    () =>
      engine.subscribeControls(() => {
        const { magX, magY } = engine.getControls()
        setAt(now =>
          now.x === magX && now.y === magY ? now : { x: magX, y: magY },
        )
      }),
    [engine, setAt],
  )

  return (
    <div
      ref={ref}
      className={styles.dragStage}
      role="application"
      aria-roledescription="magnet"
      aria-label="Drag the magnet over the glass"
      tabIndex={0}
      {...handlers}
      onKeyDown={e => {
        const d = {
          ArrowLeft: [-NUDGE, 0],
          ArrowRight: [NUDGE, 0],
          ArrowUp: [0, -NUDGE],
          ArrowDown: [0, NUDGE],
        }[e.key]
        if (d === undefined) return
        e.preventDefault()
        move(at.x + d[0]!, at.y + d[1]!)
      }}
    />
  )
}

const knocked = () => ({
  magX: between(0.1, 0.9),
  magY: between(0.1, 0.9),
  magField: either() * between(1.5, 2),
})

export function MagnetPanel({ engine, onWhack }: StoryProps) {
  useJolt({ engine, onWhack }, knocked, 20)
  const [over, setOver] = useHashState(
    'over',
    slugCodec(OVER.map(o => o.slug)),
    0,
  )
  const [strength, setStrength] = useHashState(
    'strength',
    numberCodec(0, 1.5),
    1,
    () => clamp(engine.getControls().magField, 0, 1.5),
  )
  const { look } = OVER[over]!
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () =>
      reopened &&
      !holds(engine.getControls(), look.patch, ['magX', 'magY', 'magField']),
  )
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    setOver(index)
    if (lost) setStrength(1)
    setLost(false)
    setTake(n => n + 1)
  }
  const cycle = usePresetCycle(() => pick((over + 1) % OVER.length))

  useEffect(() => {
    const { magX, magY } = engine.getControls()
    wear(engine, {
      ...look,
      patch: { ...look.patch, magX, magY, magField: strength },
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, look, take])

  useEffect(() => {
    engine.applyControls({ magField: strength })
  }, [engine, strength])

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <ToggleButtonGroup
          label="Magnet over"
          options={OVER.map(o => o.name)}
          value={lost ? -1 : over}
          onChange={index => {
            cycle.stop()
            pick(index)
          }}
        />
        <CyclePresets cycle={cycle} />
      </div>
      {lost ? <Changed onPutBack={() => pick(over)} /> : null}
      <Throws engine={engine} throws={THROWS} label="Coil and magnet" />
      <label className={styles.fader}>
        Magnet
        <Range
          min={0}
          max={1.5}
          step={0.01}
          value={strength}
          onTurn={setStrength}
        />
      </label>
      <div className={styles.row}>
        <p className={styles.stickHint}>
          Drag the magnet over the picture. Play a sound and it kicks.
        </p>
        <ResetPlace
          engine={engine}
          of="magnet"
          from={magnetPlace}
          axles={MAGNET_AXLES}
          label="Reset magnet"
          home={{ magX: HOME.x, magY: HOME.y, magField: 1 }}
          onReset={() => setStrength(1)}
        />
      </div>
    </div>
  )
}
