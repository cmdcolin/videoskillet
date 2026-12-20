import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { OWN, withDrums } from '../drumMachine'
import { createGestureLoop } from '../gestureLoop'
import { flagCodec, numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { COLOUR_IN_THE_DARK, wear } from '../looks'
import { LoopButton } from '../LoopButton'
import { useHashState } from '../useHashState'

import type { ControlKey, Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { Drums } from '../drumMachine'
import type { GestureLoop } from '../gestureLoop'
import type { StoryProps } from '../story'
import type { PointerEvent, ReactNode } from 'react'

// One of the stick's two travels: the control it turns and the range it
// turns it through. A frequency moves on a log scale, so equal travel is an
// equal musical step.
interface Axis {
  key: ControlKey
  min: number
  max: number
  log?: boolean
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

// Every patch is the whole picture: the stick plays two knobs of one synth
// patch, and nothing on the screen is a shape the stick moves around.
const PATCHES: readonly SynthPatch[] = [
  // An oscillator at a few times field rate sweeps a delay line in A's cable,
  // so the picture sways down the frame and its hue turns with the sway.
  {
    slug: 'sway',
    label: 'sway',
    knobs: ['bends', 'swing'],
    hint: 'Across sets how many bends run down the picture, and up sets how far they swing.',
    patch: { ...VIVID, synthDriftPct: 3, synthJitterUs: 8 },
    across: { key: 'synthAHz', min: 30, max: 240, log: true },
    up: { key: 'synthDelayUs', min: 2, max: 12 },
    loop: true,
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
    up: { key: 'synthDelayUs', min: 0.8, max: 3 },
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
    patch: { ...VIVID, synthShape: 2, synthJitterUs: 20, synthDriftPct: 3 },
    across: { key: 'synthAHz', min: 120, max: 600, log: true },
    up: { key: 'synthSyncIre', min: 22, max: 36 },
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
  // The picture's own brightness sweeps the delay line in A's cable, so the
  // bright parts arrive late. The colour subcarrier arrives late by a
  // different share of its cycle at each brightness and decodes as a
  // different hue, so the picture runs round the rainbow like oil on water.
  {
    slug: 'oilslick',
    label: 'oil slick',
    knobs: ['slide', 'feedback'],
    hint: 'Across sets how far the bright parts slide and how often their colour runs round the rainbow, and up feeds the colour back on itself.',
    patch: { ...VIVID, synthCvSrc: 1, synthJitterUs: 8, synthDriftPct: 3 },
    across: { key: 'synthDelayUs', min: 1.5, max: 5 },
    up: { key: 'cfbGain', min: 1.12, max: 1.22 },
    loop: true,
  },
  // The picture's brightness drives the oscillator's frequency, so equal
  // brightness falls into step and the picture draws itself as contour lines.
  {
    slug: 'contours',
    label: 'contours',
    knobs: ['spacing', 'hue'],
    hint: 'Across sets how close the contour lines run, and up turns their colours round the wheel.',
    patch: {
      ...VIVID,
      synthOver: 0.6,
      synthShape: 1,
      synthAHz: 32000,
      synthColor: 0.75,
      synthLevel: 1.4,
      lumaPeak: 1.1,
    },
    across: { key: 'synthFm', min: 50000, max: 160000, log: true },
    up: { key: 'synthHueDeg', min: 0, max: 360 },
    loop: false,
  },
  // Both oscillators run down the frame at a few cycles, and their product is
  // a slow beat that the colorizer turns into a few huge fields of hue.
  {
    slug: 'fields',
    label: 'colour fields',
    knobs: ['first tone', 'second tone'],
    hint: 'Across and up tune the two oscillators whose beat makes the colour fields.',
    patch: {
      synthOver: 0.8,
      synthMix: 2,
      synthShape: 1,
      synthColor: 1,
      synthLevel: 1.8,
      synthHueDeg: 180,
      demodMHz: 0.4,
      chromaGain: 4,
      crtSat: 1.6,
    },
    across: { key: 'synthAHz', min: 8, max: 120, log: true },
    up: { key: 'synthBHz', min: 8, max: 120, log: true },
    loop: false,
  },
  // The colorizer reads the picture instead of an oscillator, so every area
  // of equal brightness comes back the same hue.
  {
    slug: 'heatmap',
    label: 'heat map',
    knobs: ['palette', 'softness'],
    hint: 'Across turns the palette, and up softens the picture the colours are read from.',
    patch: {
      synthOver: 0.9,
      synthColor: 1,
      synthColorSrc: 1,
      demodMHz: 0.4,
      chromaGain: 3,
      crtSat: 1.6,
    },
    across: { key: 'synthHueDeg', min: 0, max: 360 },
    up: { key: 'synthColorSoftPx', min: 0, max: 30 },
    loop: false,
  },
]

const along = ({ min, max, log }: Axis, t: number) =>
  log ? min * (max / min) ** t : min + (max - min) * t

// The stick's travel runs from -1 to 1 across the picture and down it, and
// up the picture turns its knob up.
const playAt = (p: SynthPatch, at: { x: number; y: number }) => ({
  [p.across.key]: along(p.across, (at.x + 1) / 2),
  [p.up.key]: along(p.up, (1 - at.y) / 2),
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
    patch: 0,
    at: HOME,
    held: false,
    flying: false,
    loop: createGestureLoop(),
    follow: new Set(),
  }
  sticks.set(engine, made)
  return made
}

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

// Where a pointer is on a square, from -1 to 1 across it and down it.
const unit = (e: PointerEvent<HTMLDivElement>) => {
  const r = e.currentTarget.getBoundingClientRect()
  return {
    x: clampUnit(((e.clientX - r.left) / r.width) * 2 - 1),
    y: clampUnit(((e.clientY - r.top) / r.height) * 2 - 1),
  }
}

// A square a hand plays the stick on: the picture, or the stick in the panel.
// Both send the hand to the one stick, so a throw from either flies the same.
function StickSurface({
  stick,
  label,
  className,
  children,
}: {
  stick: Stick
  label: string
  className: string | undefined
  children: (at: Point) => ReactNode
}) {
  const [held, setHeld] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(stick.at)
  useEffect(() => {
    const follow = (s: Stick) => {
      setAt(s.at)
      el.current?.setAttribute('data-flying', String(s.flying))
    }
    stick.follow.add(follow)
    return () => {
      stick.follow.delete(follow)
    }
  }, [stick])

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
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setHeld(true)
        stick.hand?.down(unit(e), e.timeStamp)
      }}
      onPointerMove={e => {
        if (held) stick.hand?.move(unit(e), e.timeStamp)
      }}
      onPointerUp={e => {
        setHeld(false)
        stick.hand?.up(e.timeStamp)
      }}
      onPointerCancel={() => {
        setHeld(false)
        stick.hand?.cancel()
      }}
      onKeyDown={e => {
        const d = ARROWS[e.key]
        if (d === undefined) return
        e.preventDefault()
        const by = e.shiftKey ? 4 : 1
        stick.hand?.nudge(d[0] * by, d[1] * by)
      }}
    >
      {children(at)}
    </div>
  )
}

// The stick drawn in the panel: a shaft from the middle of its gate to the
// ball, with the patch's two knobs named along the edges it turns them toward.
function PanelStick({
  stick,
  knobs,
}: {
  stick: Stick
  knobs: SynthPatch['knobs']
}) {
  return (
    <div className={styles.gate}>
      <span className={styles.gateName} data-edge="bottom">
        {knobs[0]}
      </span>
      <span className={styles.gateName} data-edge="left">
        {knobs[1]}
      </span>
      <StickSurface stick={stick} label="Stick" className={styles.gateWell}>
        {at => (
          <svg className={styles.stickArt} viewBox="-1 -1 2 2" aria-hidden>
            <circle className={styles.stickBase} r={0.3} />
            <line
              className={styles.stickShaft}
              x1={0}
              y1={0}
              x2={at.x}
              y2={at.y}
            />
            <circle className={styles.stickBall} cx={at.x} cy={at.y} r={0.17} />
          </svg>
        )}
      </StickSurface>
    </div>
  )
}

// The joystick is the picture itself: wherever the hand is on the screen, the
// stick is there, and the patch's two knobs follow it.
export function JoystickStage({ engine }: StoryProps) {
  const [at, setAt] = useHashState('at', AT, HOME)
  const stick = stickFor(engine)
  const { loop } = stick
  const trail = useRef<(Point & { t: number })[]>([])
  const fling = useRef(0)

  useEffect(() => {
    stick.at = at
    engine.applyControls(playAt(PATCHES[stick.patch]!, at))
    for (const f of stick.follow) f(stick)
  }, [engine, stick, at])

  useEffect(() => {
    loop.drive(to => setAt({ x: to.x * 2 - 1, y: to.y * 2 - 1 }))
    return () => loop.stop()
  }, [loop, setAt])

  // The stick in flight, which a throw starts and a kick adds speed to.
  const flight = useRef<(Point & { vx: number; vy: number }) | null>(null)

  const setFlying = (on: boolean) => {
    stick.flying = on
    for (const f of stick.follow) f(stick)
  }

  const land = () => {
    cancelAnimationFrame(fling.current)
    fling.current = 0
    flight.current = null
    setFlying(false)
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
    setFlying(true)
    fling.current = requestAnimationFrame(function fly(now) {
      if (loop.state === 'playing') {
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
    stick.push = (vx, vy) => {
      if (!stick.held && loop.state !== 'playing') launch(stick.at, vx, vy)
    }
    stick.hand = {
      down: (to, t) => {
        land()
        trail.current = []
        stick.held = true
        point(to, t)
      },
      move: point,
      up: t => {
        stick.held = false
        throwFrom(t)
      },
      cancel: () => {
        trail.current = []
        stick.held = false
      },
      nudge: (dx, dy) => {
        land()
        byHand({
          x: clampUnit(stick.at.x + dx * KEY_STEP),
          y: clampUnit(stick.at.y + dy * KEY_STEP),
        })
      },
    }
    return () => {
      stick.push = undefined
      stick.hand = undefined
    }
  })

  return (
    <StickSurface stick={stick} label="Joystick" className={styles.joystick}>
      {() => (
        <span
          className={styles.stickDot}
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

export const JoystickPanel = withDrums(function JoystickBooth(
  props: StoryProps & { drums: Drums },
) {
  const { engine, drums } = props
  const [chosen, setChosen] = useHashState('patch', PATCH, 0)
  const [beat, setBeat] = useHashState('beat', BEAT, false)
  const stick = stickFor(engine)
  const playing = PATCHES[chosen]!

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

  useEffect(() => {
    stick.patch = chosen
    wear(engine, lookOf(PATCHES[chosen]!, stick.at))
  }, [engine, stick, chosen])

  return (
    <div className={styles.booth}>
      <ToggleButtonGroup
        label="Patch"
        options={PATCHES.map(p => p.label)}
        value={chosen}
        onChange={i => setChosen(i)}
      />
      <div className={styles.stickRow}>
        <PanelStick stick={stick} knobs={playing.knobs} />
        <div className={styles.stickSide}>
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
            <LoopButton loop={stick.loop} of="joystick" />
          </div>
        </div>
      </div>
    </div>
  )
})
