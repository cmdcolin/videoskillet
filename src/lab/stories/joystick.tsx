import { useEffect, useRef, useState } from 'react'

import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { createGestureLoop } from '../gestureLoop'
import { numberCodec, pointCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { COLOUR_IN_THE_DARK, wear } from '../looks'
import { LoopButton } from '../LoopButton'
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
  // Osc A runs a ramp just over twice line rate, so its bars lean and creep,
  // and the summing amplifier stands them on the disc's cone. The delay line
  // turns the hue along every bar that crosses the disc.
  {
    label: 'bars',
    patch: {
      synthBSrc: 2,
      synthMix: 1,
      synthAHz: 31498,
      synthShape: 0,
      synthLevel: -1,
      synthDelayUs: 3,
    },
  },
]

// The shape generator's three ways of mixing its two ramps.
const SHAPES: readonly { label: string; bSrc: number }[] = [
  { label: 'disc', bSrc: 2 },
  { label: 'diamond', bSrc: 1 },
  { label: 'box', bSrc: 3 },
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

// A thrown disc keeps the hand's speed, in picture half-widths a second, and
// bounces off the edges of the raster. It loses a little at each bounce and a
// little more every second, so a throw settles after a few seconds.
const THROW = {
  minSpeed: 0.6,
  maxSpeed: 6,
  stopSpeed: 0.08,
  bounce: 0.92,
  dragPerS: 0.35,
  sampleMs: 80,
}

// A disc held still for a moment grows folds in the wavefolder, so rings
// bloom out of it.
// Moving the hand or letting go folds them away again quickly.
const BLOOM = {
  afterS: 0.3,
  stillSpeed: 0.3,
  growPerS: 3,
  fallPerS: 12,
  most: 8,
}

// Seconds since the last frame. A frame's timestamp can come before the clock
// read that started the animation, and a long stall is taken as one frame.
const frameStep = (now: number, last: number) =>
  Math.min(Math.max(now - last, 0), 50) / 1000

// One mirror reflection off an edge of the travel, with the speed turned round.
const reflect = (p: number, v: number) =>
  p > 1
    ? { p: 2 - p, v: -Math.abs(v) * THROW.bounce }
    : p < -1
      ? { p: -2 - p, v: Math.abs(v) * THROW.bounce }
      : { p, v }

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

// The wavefolder setting the patch rests at, which the bloom adds to.
const restFolds = new WeakMap<Engine, number>()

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

// How far the shape reaches from its centre, in half picture heights, across
// and down. The comparator cuts where the generator's level passes osc A, held
// at mid level, and a summed ramp runs out where it reaches full level. The
// disc's level is (h² + v²) / 2, the diamond's (h + v) / 2, and the box's the
// larger of 0.75 h and v.
const reach = ({ synthShapeSize, synthMix, synthBSrc }: Controls) => {
  const level = (synthMix === 3 ? 0.5 : 1) / Math.max(synthShapeSize, 0.01)
  if (synthBSrc === 1) return { across: 2 * level, down: 2 * level }
  if (synthBSrc === 3) return { across: level / 0.75, down: level }
  const r = Math.sqrt(2 * level)
  return { across: r, down: r }
}

// The joystick is the picture itself: wherever the hand is on the screen, the
// disc's centre follows.
export function JoystickStage({ engine }: StoryProps) {
  const [at, setAt] = useHashState('at', AT, HOME)
  const [held, setHeld] = useState(false)
  const [flying, setFlying] = useState(false)
  const loop = recorderFor(engine)
  const ring = useRef<HTMLSpanElement>(null)
  const trail = useRef<{ x: number; y: number; t: number }[]>([])
  const fling = useRef(0)
  const hand = useRef({ held: false, at, still: at })

  // The outline follows the disc the engine is drawing, so it shows a
  // recorded move, a knock and a change of size as well as the hand.
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      const el = ring.current
      const box = el?.parentElement?.getBoundingClientRect()
      if (el && box) {
        const c = engine.getControls()
        const { across, down } = reach(c)
        const diamond = c.synthBSrc === 1
        // A diamond is a square stood on its corner, its side √2 of its reach.
        const w = ((diamond ? Math.SQRT2 : 2) * across * box.height) / 2
        const h = ((diamond ? Math.SQRT2 : 2) * down * box.height) / 2
        el.style.width = `${w}px`
        el.style.height = `${h}px`
        el.style.left = `${((c.synthShapeX + 1) / 2) * box.width - w / 2}px`
        el.style.top = `${((c.synthShapeY + 1) / 2) * box.height - h / 2}px`
        el.dataset.shape = SHAPES.find(s => s.bSrc === c.synthBSrc)?.label
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine])

  useEffect(() => {
    hand.current.at = at
    engine.applyControls({ synthShapeX: at.x, synthShapeY: at.y })
  }, [engine, at])

  useEffect(() => {
    loop.drive(to => setAt({ x: to.x * 2 - 1, y: to.y * 2 - 1 }))
    return () => loop.stop()
  }, [loop, setAt])

  // Folds bloom while the hand holds the disc still and fall away when it
  // moves or lets go. The loop writes the wavefolder only while a bloom is up.
  useEffect(() => {
    let bloom = 0
    let stillFor = 0
    let last = performance.now()
    let frame = requestAnimationFrame(function grow(now) {
      const dt = frameStep(now, last)
      last = now
      const h = hand.current
      if (dt === 0) {
        frame = requestAnimationFrame(grow)
        return
      }
      const moved = Math.hypot(h.at.x - h.still.x, h.at.y - h.still.y) / dt
      h.still = h.at
      stillFor = h.held && moved < BLOOM.stillSpeed ? stillFor + dt : 0
      const growing = stillFor > BLOOM.afterS
      const next = growing
        ? Math.min(BLOOM.most, bloom + BLOOM.growPerS * dt)
        : Math.max(0, bloom - BLOOM.fallPerS * dt)
      if (next !== bloom) {
        bloom = next
        engine.applyControls({
          synthShapeFold: (restFolds.get(engine) ?? 1) + bloom,
        })
      }
      frame = requestAnimationFrame(grow)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine])

  const land = () => {
    cancelAnimationFrame(fling.current)
    fling.current = 0
    setFlying(false)
  }
  useEffect(() => land, [])

  const byHand = (to: { x: number; y: number }) => {
    loop.hand({ x: (to.x + 1) / 2, y: (to.y + 1) / 2 })
    setAt(to)
  }

  // Letting go mid-move throws the disc; a hand that stopped before letting go
  // leaves it where it is. The flight goes through the recorder
  // like the hand does, so a recorded throw plays back, and a loop set playing
  // takes the disc back from it.
  const throwFrom = (t: number) => {
    const moves = trail.current
    trail.current = []
    const b = moves.at(-1)
    if (b === undefined || t - b.t > THROW.sampleMs) return
    // The hand's speed over its last moves, or over its last two when the
    // pointer reports less often than that.
    const a =
      moves.find(s => b.t - s.t <= THROW.sampleMs && s !== b) ?? moves.at(-2)
    if (a === undefined || b.t - a.t > 2 * THROW.sampleMs) return
    const dt = (b.t - a.t) / 1000
    if (dt <= 0) return
    let vx = (b.x - a.x) / dt
    let vy = (b.y - a.y) / dt
    const speed = Math.hypot(vx, vy)
    if (speed < THROW.minSpeed) return
    const k = Math.min(1, THROW.maxSpeed / speed)
    vx *= k
    vy *= k
    let { x, y } = b
    let last = performance.now()
    setFlying(true)
    fling.current = requestAnimationFrame(function fly(now) {
      if (loop.state === 'playing') {
        land()
        return
      }
      const step = frameStep(now, last)
      last = now
      const drag = Math.exp(-THROW.dragPerS * step)
      vx *= drag
      vy *= drag
      const across = reflect(x + vx * step, vx)
      const down = reflect(y + vy * step, vy)
      x = across.p
      vx = across.v
      y = down.p
      vy = down.v
      byHand({ x, y })
      if (Math.hypot(vx, vy) < THROW.stopSpeed) land()
      else fling.current = requestAnimationFrame(fly)
    })
  }

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const to = {
      x: clampUnit(((e.clientX - r.left) / r.width) * 2 - 1),
      y: clampUnit(((e.clientY - r.top) / r.height) * 2 - 1),
    }
    trail.current.push({ ...to, t: e.timeStamp })
    if (trail.current.length > 12) trail.current.shift()
    byHand(to)
  }

  const letGo = (e: PointerEvent<HTMLDivElement>) => {
    hand.current.held = false
    setHeld(false)
    throwFrom(e.timeStamp)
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
    land()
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
      data-flying={flying}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        land()
        trail.current = []
        hand.current.held = true
        setHeld(true)
        point(e)
      }}
      onPointerMove={e => {
        if (held) point(e)
      }}
      onPointerUp={letGo}
      onPointerCancel={() => {
        hand.current.held = false
        trail.current = []
        setHeld(false)
      }}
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
  const [shape, setShape] = useHashState(
    'shape',
    numberCodec(0, SHAPES.length - 1),
    0,
  )
  const [trails, setTrails] = useHashState('trails', numberCodec(0, 1), 0.7)
  const [size, setSize] = useHashState('disc', numberCodec(0, 1), 0.5)
  useJolt(props, knocked, 20)

  useEffect(() => {
    const { patch } = PATCHES[chosen]!
    restFolds.set(engine, patch.synthShapeFold ?? 1)
    wear(engine, {
      patch: {
        ...LOOP,
        ...patch,
        synthBSrc: SHAPES[shape]!.bSrc,
        ...placed(engine),
      },
      mod: COLOUR_IN_THE_DARK.mod,
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [chosen, shape])

  useEffect(() => {
    engine.applyControls({
      ...lapFor(trails),
      synthShapeSize: gainFor(size),
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [chosen, shape, trails, size])

  return (
    <div className={styles.booth}>
      <ToggleButtonGroup
        label="Patch"
        options={PATCHES.map(p => p.label)}
        value={chosen}
        onChange={i => setChosen(i)}
      />
      <ToggleButtonGroup
        label="Shape"
        options={SHAPES.map(s => s.label)}
        value={shape}
        onChange={i => setShape(i)}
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
