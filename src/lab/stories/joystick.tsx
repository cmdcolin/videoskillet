import { useEffect, useMemo, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ResetButton } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { OWN, withDrums } from '../drumMachine'
import { createGestureLoop, useLoopState } from '../gestureLoop'
import {
  flagCodec,
  numberCodec,
  pointCodec,
  readParamAs,
  slugCodec,
} from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import {
  COLOUR_IN_THE_DARK,
  FAILING_SET,
  FIELD_HZ,
  ROUGH_RAMPS,
  wear,
} from '../looks'
import { MoveButtons } from '../LoopButton'
import { useMore } from '../moreContext'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { useHashState } from '../useHashState'
import { usePress } from '../usePress'
import { Pads } from '../XYPad'

import type { ControlKey, Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { Axles } from '../cycle'
import type { Drums } from '../drumMachine'
import type { GestureLoop } from '../gestureLoop'
import type { StoryProps } from '../story'
import type { PressAt } from '../usePress'
import type { ReactNode } from 'react'

// One of the stick's two travels: the control it turns and the range it
// turns it through. A frequency moves on a log scale, so equal travel is an
// equal musical step. With `snap` the control only takes whole multiples of it.
interface Axis {
  key: ControlKey
  min: number
  max: number
  log?: boolean
  snap?: number
}

interface SynthPatch {
  slug: string
  label: string
  // What the stick does, in one sentence under the patch choice.
  hint: string
  // The two knobs the stick turns, across and up, named on the panel's stick.
  knobs: readonly [across: string, up: string]
  patch: Partial<Controls>
  across: Axis
  up: Axis
  // Whether the mixer's colour loop runs behind the synth.
  loop: boolean
}

// The set turned up for the synth's colour.
const VIVID = { chromaGain: 2.2, crtSat: 1.3, noiseIre: 1.2 }

// The mixer's colour loop at a little over unity, so the hue the synth turns
// piles up lap after lap and drifts.
const LOOP = { ...COLOUR_IN_THE_DARK.patch, cfbGain: 1.11 }

const RAMPS_A_FIELD: Axis = {
  key: 'synthAHz',
  min: 3 * FIELD_HZ,
  max: 6 * FIELD_HZ,
  log: true,
  snap: FIELD_HZ,
}

// Every patch is the whole picture: the stick plays two knobs of one synth
// patch, and nothing on the screen is a shape the stick moves around.
const PATCHES: readonly SynthPatch[] = [
  // The comparator switches a delay line in A's cable between two lengths, so
  // uneven slabs of the picture jump sideways and change hue. Where its two
  // inputs sit close together it chatters, and the slab goes ragged. The set
  // keeps a plain sync circuit here, because a slower one pulls the slabs back
  // into line.
  {
    slug: 'slabs',
    label: 'torn slabs',
    knobs: ['slabs', 'shove'],
    hint: 'Across sets how many slabs the picture breaks into, and up sets how far they jump.',
    patch: {
      ...VIVID,
      ...FAILING_SET,
      hvSagUs: 8,
      syncSlicer: 0,
      hHold: 0.35,
      agc: 0,
      ...ROUGH_RAMPS,
      chromaGain: 1.8,
    },
    across: RAMPS_A_FIELD,
    up: { key: 'synthDelayUs', min: 4, max: 14 },
    loop: false,
  },
  // A ramp near twice line rate against a second ramp near line rate, through
  // the comparator, steps the delay line between two values, so the picture
  // splits into bands at two positions and two hues.
  {
    slug: 'bands',
    label: 'torn bands',
    knobs: ['bands', 'tear'],
    hint: 'Across sets how many bands the picture splits into, and up sets how far apart they tear.',
    patch: {
      ...VIVID,
      synthBHz: 15770,
      synthShape: 0,
      synthMix: 3,
      synthJitterUs: 12,
      synthDriftPct: 3,
    },
    across: { key: 'synthAHz', min: 15800, max: 64000, log: true },
    up: { key: 'synthDelayUs', min: 1.5, max: 5 },
    loop: true,
  },
  // The synth is subtracted from A's cable, which pulls the picture down
  // toward sync level along each of its troughs. There the sync separator
  // takes picture for sync pulses, so those lines start at the wrong time and
  // tear sideways, and the picture under them sinks toward black.
  {
    slug: 'lostsync',
    label: 'lost sync',
    knobs: ['tears', 'depth'],
    hint: 'Across sets how many tears run down the picture, and up sets how deep the synth cuts into sync.',
    patch: {
      ...VIVID,
      ...FAILING_SET,
      hvSagUs: 24,
      agc: 0,
      syncSlicer: 1,
      ...ROUGH_RAMPS,
    },
    across: RAMPS_A_FIELD,
    up: { key: 'synthSyncIre', min: 34, max: 48 },
    loop: false,
  },
  // A pulse oscillator near line rate on a VCA in A's cable turns the picture
  // down along bars. On line rate the bars stand upright, and off it every
  // line starts later or earlier than the last, so they lean.
  {
    slug: 'bars',
    label: 'crushed bars',
    knobs: ['lean', 'darkness'],
    hint: 'Across leans the bars one way or the other, and up sets how dark they get.',
    patch: { ...VIVID, synthDriftPct: 2, synthJitterUs: 8, synthShape: 3 },
    across: { key: 'synthAHz', min: 15500, max: 16300 },
    up: { key: 'synthVca', min: 0.4, max: 1 },
    loop: true,
  },
  // A ramp at about field rate sweeps the delay line in A's cable, so each
  // line comes out a little later than the one above and the picture leans.
  // Where the ramp falls back the delay jumps, the line start tears, and the
  // set's colour lock loses its place, so the picture breaks into slanted panes
  // of different hue. Off field rate the ramp drifts against the raster, so
  // the tears roll up or down the picture.
  {
    slug: 'slant',
    label: 'slant',
    knobs: ['roll', 'lean'],
    hint: 'Across rolls the tears up or down the picture, and up sets how far the picture leans.',
    patch: {
      ...VIVID,
      chromaGain: 2.6,
      crtSat: 1.5,
      synthShape: 0,
      synthJitterUs: 4,
      synthDriftPct: 2,
    },
    across: { key: 'synthAHz', min: 50, max: 70 },
    up: { key: 'synthDelayUs', min: 9, max: 20 },
    loop: false,
  },
  // The picture's own brightness sweeps the delay line in A's cable, so the
  // bright parts arrive late. The colour subcarrier arrives late by a
  // different share of its cycle at each brightness and decodes as a
  // different hue, so the picture runs round the rainbow like oil on water.
  // The same brightness turns down a VCA after the delay line, so the
  // brightest parts come down from white and their colour shows. The patch
  // runs without the colour loop, which averages the hues toward grey.
  {
    slug: 'oilslick',
    label: 'oil slick',
    knobs: ['slide', 'fold'],
    hint: 'Across sets how far the bright parts slide and how often their colour runs round the rainbow, and up turns the bright parts down so their colour shows.',
    patch: {
      ...VIVID,
      ...FAILING_SET,
      hvSagUs: 32,
      chromaGain: 3.4,
      chromaNoiseIre: 2,
      noiseIre: 1.2,
      crtSat: 1.5,
      synthCvSrc: 1,
      synthJitterUs: 8,
      synthDriftPct: 3,
    },
    across: { key: 'synthDelayUs', min: 1, max: 8 },
    up: { key: 'synthVca', min: 0, max: 0.5 },
    loop: false,
  },
]

const along = ({ min, max, log, snap }: Axis, t: number) => {
  const value = log ? min * (max / min) ** t : min + (max - min) * t
  return snap === undefined ? value : Math.round(value / snap) * snap
}

// The stick's travel runs from -1 to 1 across the picture and down it, and
// up the picture turns its knob up.
const playAt = (p: SynthPatch, at: { x: number; y: number }) => ({
  [p.across.key]: along(p.across, (at.x + 1) / 2),
  [p.up.key]: along(p.up, (1 - at.y) / 2),
})

// Where along an axis a control's value sits, from 0 to 1.
const alongOf = ({ min, max, log }: Axis, value: number) => {
  const t = log
    ? Math.log(value / min) / Math.log(max / min)
    : (value - min) / (max - min)
  return Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0
}

// `playAt` read backwards: where the stick is when the board has these values.
const stickOn = (p: SynthPatch, board: Controls) => ({
  x: alongOf(p.across, board[p.across.key]) * 2 - 1,
  y: 1 - alongOf(p.up, board[p.up.key]) * 2,
})

// Every knob any patch puts on the stick, at rest. A look starts from these,
// so a knob the stick turned for one patch does not stay turned under the next.
const STICK_KEYS = Object.fromEntries(
  PATCHES.flatMap(p => [p.across.key, p.up.key]).map(k => [
    k,
    DEFAULT_CONTROLS[k],
  ]),
)

const lookOf = (p: SynthPatch, at: { x: number; y: number }) => ({
  patch: {
    ...STICK_KEYS,
    ...(p.loop ? LOOP : {}),
    ...p.patch,
    ...playAt(p, at),
  },
  mod: p.loop ? COLOUR_IN_THE_DARK.mod : [],
})

const HOME = { x: 0, y: 0 }
const KEY_STEP = 0.05

const clampUnit = (v: number) => Math.min(1, Math.max(-1, v))

const AT = pointCodec(numberCodec(-1, 1), numberCodec(-1, 1))
const PATCH = slugCodec(PATCHES.map(p => p.slug))
const BEAT = flagCodec

// A thrown stick keeps the hand's speed, in half picture widths a second, and
// bounces off the edges of its travel. It loses a little at each bounce and a
// little more every second, so a throw settles after a few seconds.
const THROW = {
  minSpeed: 0.6,
  maxSpeed: 6,
  stopSpeed: 0.08,
  bounce: 0.92,
  dragPerS: 0.35,
  sampleMs: 80,
}

// A kick throws the stick at this speed in a direction picked at random, on
// top of the speed it already has. The onset envelope has to rise past `on`
// to count as a kick and fall back under `off` before the next one counts.
const KICK = { speed: 2.4, on: 0.6, off: 0.3 }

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

// The stage holds the stick and the panel holds the patch, and each needs the
// other's to set the synth, so they share one record per engine.
interface Point {
  x: number
  y: number
}
interface Hand {
  down: (to: Point, t: number) => void
  move: (to: Point, t: number) => void
  up: (t: number) => void
  cancel: () => void
  nudge: (dx: number, dy: number) => void
  home: () => void
}
interface Stick {
  patch: number
  at: Point
  held: boolean
  flying: boolean
  loop: GestureLoop
  // Throws the stick by this velocity; the stage sets it while it is shown.
  push?: (vx: number, vy: number) => void
  // What a hand on the picture or on the panel's stick does; the stage sets it.
  hand?: Hand
  // Called with every move of the stick, so each place that draws it follows.
  follow: Set<(stick: Stick) => void>
}
const sticks = new WeakMap<Engine, Stick>()
const stickFor = (engine: Engine) => {
  const found = sticks.get(engine)
  if (found !== undefined) return found
  const made: Stick = {
    // The picture reads its stick before the panel has mounted.
    patch: readParamAs('patch', PATCH, 0),
    at: HOME,
    held: false,
    flying: false,
    loop: createGestureLoop(),
    follow: new Set(),
  }
  sticks.set(engine, made)
  return made
}

// Every write to a stick goes through one of these functions. React Compiler
// stops optimizing a component that assigns to a value its effects read, and a
// call to a function defined out here is allowed.
const tell = (stick: Stick) => {
  for (const f of stick.follow) f(stick)
}
const place = (stick: Stick, at: Point) => {
  stick.at = at
}
const hold = (stick: Stick, held: boolean) => {
  stick.held = held
}
const setFlying = (stick: Stick, flying: boolean) => {
  stick.flying = flying
  tell(stick)
}
const wire = (stick: Stick, push?: Stick['push'], hand?: Hand) => {
  stick.push = push
  stick.hand = hand
}
const choose = (stick: Stick, patch: number) => {
  stick.patch = patch
}

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

// Where a pointer is on a square, from -1 to 1 across it and down it.
const unit = (hand: PressAt, el: HTMLDivElement) => {
  const r = el.getBoundingClientRect()
  return {
    x: clampUnit(((hand.clientX - r.left) / r.width) * 2 - 1),
    y: clampUnit(((hand.clientY - r.top) / r.height) * 2 - 1),
  }
}

// A square a hand plays the stick on: the picture, or the stick in the panel.
// Both send the hand to the one stick, so a throw from either flies the same.
function StickSurface({
  stick,
  label,
  className,
  onGrab,
  children,
}: {
  stick: Stick
  label: string
  className: string | undefined
  // Called before a hand or an arrow key moves the stick from here.
  onGrab?: () => void
  children: (at: Point) => ReactNode
}) {
  const [held, setHeld] = useState(false)
  const { ref: el, handlers } = usePress<HTMLDivElement>({
    down: (hand, on) => {
      setHeld(true)
      onGrab?.()
      stick.hand?.down(unit(hand, on), hand.timeStamp)
    },
    move: (hand, on) => stick.hand?.move(unit(hand, on), hand.timeStamp),
    up: hand => {
      setHeld(false)
      stick.hand?.up(hand.timeStamp)
    },
    cancel: () => {
      setHeld(false)
      stick.hand?.cancel()
    },
  })
  const [at, setAt] = useState(stick.at)
  useEffect(() => {
    const follow = (s: Stick) => {
      setAt(s.at)
      el.current?.setAttribute('data-flying', String(s.flying))
    }
    stick.follow.add(follow)
    // The picture may have placed the stick before this one was listening.
    follow(stick)
    return () => {
      stick.follow.delete(follow)
    }
  }, [el, stick])

  return (
    <div
      ref={el}
      className={className}
      role="slider"
      aria-roledescription="joystick"
      aria-label={label}
      tabIndex={0}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={at.x}
      aria-valuetext={`across ${at.x.toFixed(2)}, up ${(-at.y).toFixed(2)}`}
      data-held={held}
      data-flying={stick.flying}
      {...handlers}
      onKeyDown={e => {
        const d = ARROWS[e.key]
        if (d === undefined) return
        e.preventDefault()
        onGrab?.()
        const by = e.shiftKey ? 4 : 1
        stick.hand?.nudge(d[0] * by, d[1] * by)
      }}
    >
      {children(at)}
    </div>
  )
}

// Whether the stick is out of the middle, in flight or playing a recorded move.
function useAway(stick: Stick) {
  const looping = useLoopState(stick.loop) !== 'idle'
  const [away, setAway] = useState(false)
  useEffect(() => {
    const follow = ({ at, flying }: Stick) =>
      setAway(flying || Math.hypot(at.x, at.y) > 0.01)
    stick.follow.add(follow)
    follow(stick)
    return () => {
      stick.follow.delete(follow)
    }
  }, [stick])
  return away || looping
}

// One patch's stick: a shaft from the middle of its gate to the ball, with the
// patch's two knobs named along the edges it turns them toward. The sticks of
// the patches that are not playing rest in the middle.
function PatchStick({
  stick,
  patch,
  lit,
  grab,
  onHome,
}: {
  stick: Stick
  patch: SynthPatch
  lit: boolean
  // Puts this patch on, before the hand's move reaches the stick.
  grab: () => void
  onHome: () => void
}) {
  const away = useAway(stick)
  return (
    <div className={styles.padCell}>
      <div className={styles.stickName}>
        <button
          type="button"
          className={styles.loopButton}
          aria-pressed={lit}
          data-state={lit ? 'playing' : 'idle'}
          onClick={grab}
        >
          {patch.label}
        </button>
        {lit ? (
          <ResetButton
            label="Reset"
            of={`${patch.label} stick`}
            disabled={!away}
            onClick={onHome}
          />
        ) : null}
      </div>
      <div className={`${styles.gate} ${styles.smallGate}`} data-lit={lit}>
        <span className={styles.gateName} data-edge="bottom">
          {patch.knobs[0]}
        </span>
        <span className={styles.gateName} data-edge="left">
          {patch.knobs[1]}
        </span>
        <StickSurface
          stick={stick}
          label={`${patch.label} stick`}
          className={styles.gateWell}
          onGrab={grab}
        >
          {at => {
            const { x, y } = lit ? at : HOME
            return (
              <svg className={styles.stickArt} viewBox="-1 -1 2 2" aria-hidden>
                <circle className={styles.stickBase} r={0.3} />
                <line
                  className={styles.stickShaft}
                  x1={0}
                  y1={0}
                  x2={x}
                  y2={y}
                />
                <circle className={styles.stickBall} cx={x} cy={y} r={0.17} />
                <circle
                  className={styles.grip}
                  data-grip
                  cx={x}
                  cy={y}
                  r={0.42}
                />
              </svg>
            )
          }}
        </StickSurface>
      </div>
    </div>
  )
}

// The joystick is the picture itself: wherever the hand is on the screen, the
// stick is there, and the patch's two knobs follow it.
export function JoystickStage({ engine }: StoryProps) {
  const stick = stickFor(engine)
  const [at, setAt] = useHashState('at', AT, HOME, () =>
    stickOn(PATCHES[stick.patch]!, engine.getControls()),
  )
  const { loop } = stick
  const trail = useRef<(Point & { t: number })[]>([])
  const fling = useRef(0)

  useEffect(() => {
    place(stick, at)
    engine.applyControls(playAt(PATCHES[stick.patch]!, at))
    tell(stick)
  }, [engine, stick, at])

  useEffect(() => {
    loop.drive(to => setAt({ x: to.x * 2 - 1, y: to.y * 2 - 1 }))
    return () => loop.stop()
  }, [loop, setAt])

  // The stick in flight, which a throw starts and a kick adds speed to.
  const flight = useRef<(Point & { vx: number; vy: number }) | null>(null)

  const land = () => {
    cancelAnimationFrame(fling.current)
    fling.current = 0
    flight.current = null
    setFlying(stick, false)
  }
  useEffect(() => () => cancelAnimationFrame(fling.current), [])

  const byHand = (to: Point) => {
    loop.hand({ x: (to.x + 1) / 2, y: (to.y + 1) / 2 })
    setAt(to)
  }

  // The flight goes through the recorder like the hand does, so a recorded
  // throw plays back, and a loop set playing takes the stick back from it.
  const launch = (from: Point, vx: number, vy: number) => {
    const going = flight.current
    if (going !== null) {
      going.vx += vx
      going.vy += vy
      return
    }
    const f = { ...from, vx, vy }
    flight.current = f
    let last = performance.now()
    setFlying(stick, true)
    fling.current = requestAnimationFrame(function fly(now) {
      if (loop.running) {
        land()
        return
      }
      const step = frameStep(now, last)
      last = now
      const drag = Math.exp(-THROW.dragPerS * step)
      const across = reflect(f.x + f.vx * drag * step, f.vx * drag)
      const down = reflect(f.y + f.vy * drag * step, f.vy * drag)
      f.x = across.p
      f.vx = across.v
      f.y = down.p
      f.vy = down.v
      byHand({ x: f.x, y: f.y })
      if (Math.hypot(f.vx, f.vy) < THROW.stopSpeed) land()
      else fling.current = requestAnimationFrame(fly)
    })
  }

  // Letting go mid-move throws the stick; a hand that stopped before letting
  // go leaves it where it is.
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
    const vx = (b.x - a.x) / dt
    const vy = (b.y - a.y) / dt
    const speed = Math.hypot(vx, vy)
    if (speed < THROW.minSpeed) return
    const k = Math.min(1, THROW.maxSpeed / speed)
    launch(b, vx * k, vy * k)
  }

  const point = (to: Point, t: number) => {
    trail.current.push({ ...to, t })
    if (trail.current.length > 12) trail.current.shift()
    byHand(to)
  }

  useEffect(() => {
    const push = (vx: number, vy: number) => {
      if (!stick.held && !loop.running) launch(stick.at, vx, vy)
    }
    wire(stick, push, {
      down: (to, t) => {
        land()
        trail.current = []
        hold(stick, true)
        point(to, t)
      },
      move: point,
      up: t => {
        hold(stick, false)
        throwFrom(t)
      },
      cancel: () => {
        trail.current = []
        hold(stick, false)
      },
      nudge: (dx, dy) => {
        land()
        byHand({
          x: clampUnit(stick.at.x + dx * KEY_STEP),
          y: clampUnit(stick.at.y + dy * KEY_STEP),
        })
      },
      home: () => {
        land()
        loop.stop()
        setAt(HOME)
      },
    })
    return () => wire(stick)
  })

  return (
    <StickSurface stick={stick} label="Joystick" className={styles.joystick}>
      {() => (
        <span
          className={styles.stickDot}
          data-grip
          style={{
            left: `${((at.x + 1) / 2) * 100}%`,
            top: `${((at.y + 1) / 2) * 100}%`,
          }}
        />
      )}
    </StickSurface>
  )
}

// Watches the sound's onset envelope while `on`, and calls `kicked` once on
// each kick.
function useKicks(drums: Drums, on: boolean, kicked: () => void) {
  const { wired, kick } = drums
  const heard = useRef(kicked)
  useEffect(() => {
    heard.current = kicked
  })
  useEffect(() => {
    if (!on || !wired) return undefined
    let frame = 0
    let armed = true
    const tick = () => {
      const level = kick()
      if (armed && level > KICK.on) {
        armed = false
        heard.current()
      } else if (level < KICK.off) armed = true
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [on, wired])
}

// The sticks the page opens with, beside the one that is playing.
const OUT_FRONT = ['slabs', 'bands', 'slant']

const JoystickBoothWithDrums = withDrums(function JoystickBooth(
  props: StoryProps & { drums: Drums },
) {
  const { engine, drums } = props
  const [chosen, setChosen] = useHashState('patch', PATCH, 0)
  // `beat=` in the address is the steps the reader wrote.
  const [beat, setBeat] = useHashState('thrown', BEAT, false)
  const more = useMore()
  const stick = stickFor(engine)
  const playing = PATCHES[chosen]!

  const axles = useMemo<Axles>(
    () => [
      { key: playing.across.key, at: t => along(playing.across, t) },
      { key: playing.up.key, at: t => along(playing.up, 1 - t) },
    ],
    [playing],
  )

  useKicks(drums, beat, () => {
    const a = Math.random() * 2 * Math.PI
    stick.push?.(KICK.speed * Math.cos(a), KICK.speed * Math.sin(a))
  })

  // Turning the beat on with the sound off starts the sound the page last
  // played, so one press sets the stick going.
  const toggleBeat = () => {
    if (!beat && drums.playing === null)
      drums.toggleTrack(
        drums.chosen === OWN && drums.ownName === '' ? 0 : drums.chosen,
      )
    setBeat(!beat)
  }

  // A whack knocks the stick, so the patch's two knobs jump and spring back.
  useJolt(
    props,
    () =>
      playAt(PATCHES[stick.patch]!, {
        x: clampUnit(stick.at.x + between(-0.5, 0.5)),
        y: clampUnit(stick.at.y + between(-0.5, 0.5)),
      }),
    20,
  )

  const reopened = useReopened()
  const [lost, setLost] = useState(
    () =>
      reopened &&
      !holds(engine.getControls(), lookOf(playing, HOME).patch, [
        playing.across.key,
        playing.up.key,
      ]),
  )
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    if (lost) engine.applyControls(STORE_AT_REST)
    setChosen(index)
    setLost(false)
    setTake(n => n + 1)
  }

  // Grabbing the stick of another patch puts that patch on.
  const grab = (index: number) => {
    if (index === chosen && !lost) return
    choose(stick, index)
    pick(index)
  }

  useEffect(() => {
    choose(stick, chosen)
    wear(engine, lookOf(PATCHES[chosen]!, stick.at))
  }, [engine, stick, chosen, take])

  return (
    <div className={styles.booth}>
      <Pads>
        {PATCHES.map((p, i) =>
          more || i === chosen || OUT_FRONT.includes(p.slug) ? (
            <PatchStick
              key={p.slug}
              stick={stick}
              patch={p}
              lit={!lost && i === chosen}
              grab={() => grab(i)}
              onHome={() => {
                setBeat(false)
                stick.hand?.home()
              }}
            />
          ) : null,
        )}
      </Pads>
      <p className={styles.stickHint}>{playing.hint}</p>
      <div className={styles.stickButtons}>
        <button
          type="button"
          className={styles.loopButton}
          aria-pressed={beat}
          data-state={beat ? 'playing' : 'idle'}
          onClick={toggleBeat}
        >
          Throw on the beat
        </button>
        <MoveButtons
          loop={stick.loop}
          of="joystick"
          from={() => ({ x: (stick.at.x + 1) / 2, y: (stick.at.y + 1) / 2 })}
          axles={axles}
        />
      </div>
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
    </div>
  )
})

export function JoystickPanel(props: StoryProps) {
  return <JoystickBoothWithDrums {...props} />
}
