import { useEffect, useRef, useState } from 'react'

import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { createGestureLoop } from '../gestureLoop'
import { numberCodec, pointCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { COLOUR_IN_THE_DARK, wear } from '../looks'
import { LoopButton } from '../LoopButton'
import { STACKED_AMOUNT, useStacked } from '../onScreen'
import { useHashState } from '../useHashState'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { GestureLoop } from '../gestureLoop'
import type { StoryProps } from '../story'
import type { KeyboardEvent, PointerEvent } from 'react'

// The synth's shape generator makes a disc out of two ramps locked to the
// set's drive, and a comparator cuts it hard. The disc never reaches the
// screen as a picture: it is a control voltage into one box on A's cable.
const DISC = { synthBSrc: 2, synthMix: 3, synthAHz: 0 }

const PATCHES: readonly {
  label: string
  patch: Partial<Controls>
}[] = [
  {
    label: 'delay line',
    patch: { ...DISC, synthDelayUs: 2 },
  },
  {
    label: 'rings',
    patch: {
      synthBSrc: 2,
      synthMix: 1,
      synthAHz: 0,
      synthLevel: -1,
      synthShapeFold: 5,
      synthDelayUs: 1.5,
    },
  },
  {
    label: 'false sync',
    patch: { ...DISC, synthDirt: 0.5, synthSyncIre: 45, syncSlicer: 2 },
  },
]

const LOOP = COLOUR_IN_THE_DARK.patch
const MIX = LOOP.cfbMix ?? 0.88

// Trails opens the loop over its first third, then turns its gain up. Past a
// round trip of about 1.25 the colour piles up faster than it fades, and the
// hue the disc turned spreads across the picture.
const lapFor = (trails: number) => ({
  cfbMix: MIX * Math.min(1, trails * 3),
  cfbGain: 1 + 0.32 * trails,
})

// The slider runs from a small disc to a big one, and the generator's ramp
// gain runs the other way: more gain reaches the comparator's level sooner.
const SIZE = { small: 9, big: 2.5 }
const gainFor = (size: number) => SIZE.small + (SIZE.big - SIZE.small) * size

const HOME = { x: 0.3, y: -0.25 }
const KEY_STEP = 0.05

const clampUnit = (v: number) => Math.min(1, Math.max(-1, v))

const AT = pointCodec(numberCodec(-1, 1), numberCodec(-1, 1))

// The disc stays where the hand left it when the patch changes. Whichever of
// the stage and the panel sets the board first, the other one keeps it.
const placed = (engine: Engine) => {
  const { synthShapeX, synthShapeY } = engine.getControls()
  return { synthShapeX, synthShapeY }
}

// A whack knocks the stick, so the disc jumps and springs back to the hand.
const knocked = ({ synthShapeX, synthShapeY }: Controls) => ({
  synthShapeX: clampUnit(synthShapeX + between(-0.5, 0.5)),
  synthShapeY: clampUnit(synthShapeY + between(-0.5, 0.5)),
})

// The stage records the hand and the panel holds the button, so the two share
// one recorder per engine.
const recorders = new WeakMap<Engine, GestureLoop>()
const recorderFor = (engine: Engine) => {
  const found = recorders.get(engine)
  if (found !== undefined) return found
  const made = createGestureLoop()
  recorders.set(engine, made)
  return made
}

// How far the disc reaches from its centre, in half picture heights. The
// generator's level is (h² + v²) / 2 times the ramp gain. The comparator cuts
// where it passes osc A, held at mid level, and the folded ramp of the rings
// runs out where it reaches full level.
const discRadius = ({ synthShapeSize, synthMix }: Controls) =>
  Math.sqrt((synthMix === 3 ? 1 : 2) / Math.max(synthShapeSize, 0.01))

// The joystick is the picture itself: wherever the hand is on the screen, the
// disc's centre follows.
export function JoystickStage({ engine }: StoryProps) {
  const [at, setAt] = useHashState('at', AT, HOME)
  const [held, setHeld] = useState(false)
  const loop = recorderFor(engine)
  const ring = useRef<HTMLSpanElement>(null)

  // The outline follows the disc the engine is drawing, so it shows a
  // recorded move, a knock and a change of size as well as the hand.
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      const el = ring.current
      const box = el?.parentElement?.getBoundingClientRect()
      if (el && box) {
        const c = engine.getControls()
        const r = (discRadius(c) * box.height) / 2
        el.style.width = el.style.height = `${2 * r}px`
        el.style.left = `${((c.synthShapeX + 1) / 2) * box.width - r}px`
        el.style.top = `${((c.synthShapeY + 1) / 2) * box.height - r}px`
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine])

  useEffect(() => {
    engine.applyControls({ synthShapeX: at.x, synthShapeY: at.y })
  }, [engine, at])

  useEffect(() => {
    loop.drive(to => setAt({ x: to.x * 2 - 1, y: to.y * 2 - 1 }))
    return () => loop.stop()
  }, [loop, setAt])

  const byHand = (to: { x: number; y: number }) => {
    loop.hand({ x: (to.x + 1) / 2, y: (to.y + 1) / 2 })
    setAt(to)
  }

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    byHand({
      x: clampUnit(((e.clientX - r.left) / r.width) * 2 - 1),
      y: clampUnit(((e.clientY - r.top) / r.height) * 2 - 1),
    })
  }

  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key]
    if (d === undefined) return
    e.preventDefault()
    const by = KEY_STEP * (e.shiftKey ? 4 : 1)
    byHand({
      x: clampUnit(at.x + d[0]! * by),
      y: clampUnit(at.y + d[1]! * by),
    })
  }

  return (
    <div
      className={styles.joystick}
      role="slider"
      aria-roledescription="joystick"
      aria-label="Joystick"
      tabIndex={0}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={at.x}
      aria-valuetext={`across ${at.x.toFixed(2)}, down ${at.y.toFixed(2)}`}
      data-held={held}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setHeld(true)
        point(e)
      }}
      onPointerMove={e => {
        if (held) point(e)
      }}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onKeyDown={nudge}
    >
      <span ref={ring} className={styles.discRing} />
    </div>
  )
}

export function JoystickPanel(props: StoryProps) {
  const { engine } = props
  const [chosen, setChosen] = useHashState(
    'patch',
    numberCodec(0, PATCHES.length - 1),
    0,
  )
  const stacked = useStacked()
  const [trails, setTrails] = useHashState(
    'trails',
    numberCodec(0, 1),
    stacked ? 0.7 * STACKED_AMOUNT : 0.7,
  )
  const [size, setSize] = useHashState('disc', numberCodec(0, 1), 0.5)
  useJolt(props, knocked, 20)

  useEffect(() => {
    wear(engine, {
      patch: { ...LOOP, ...PATCHES[chosen]!.patch, ...placed(engine) },
      mod: COLOUR_IN_THE_DARK.mod,
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [chosen])

  useEffect(() => {
    engine.applyControls({
      ...lapFor(trails),
      synthShapeSize: gainFor(size),
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [chosen, trails, size])

  return (
    <div className={styles.booth}>
      <ToggleButtonGroup
        label="Patch"
        options={PATCHES.map(p => p.label)}
        value={chosen}
        onChange={i => setChosen(i)}
      />
      <LoopButton loop={recorderFor(engine)} of="joystick" />
      <label className={styles.fader}>
        Disc size
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={size}
          onChange={e => setSize(Number(e.currentTarget.value))}
        />
      </label>
      <label className={styles.fader}>
        Colour loop
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={trails}
          onChange={e => setTrails(Number(e.currentTarget.value))}
        />
      </label>
    </div>
  )
}
