import { useEffect, useRef, useState } from 'react'

import { valueNoise } from '../../core/signal/noise'
import { Button, ToggleButtonGroup, useMediaQuery } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, either } from '../jolt'
import styles from '../lab.module.css'
import { TUBE_CAMERA, WEAK_SUPPLY, WORN_TAPE, wear } from '../looks'
import { Extra } from '../more'
import { holds, useReopened } from '../reopened'
import { useHashState } from '../useHashState'
import { usePress } from '../usePress'
import { Pads, XYPad } from '../XYPad'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { StoryProps } from '../story'
import type { PressAt } from '../usePress'
import type { PadAxis } from '../XYPad'
import type { KeyboardEvent } from 'react'

// A tube camera on a pan head, pointed at the monitor that shows its own
// picture, a few degrees off square. The camera's luma tube is an image
// orthicon, whose highlights drain the charge round them, and the loop grows
// that halo into stripes that crawl and curl as the head moves. The fader keeps
// enough of the live picture in the mix for the subject to stay on screen.
const CAMERA_ON_MONITOR: Partial<Controls> = {
  ...WORN_TAPE,
  ...WEAK_SUPPLY,
  ...TUBE_CAMERA,
  hvSagUs: 6,
  chromaNoiseIre: 3,
  fbMix: 0.66,
  fbGain: 1.3,
  fbZoom: 1.01,
  fbRotateDeg: 4,
  fbFocus: 0.3,
  fbBlack: 0.05,
  fbKnee: 0.6,
  fbVign: 0.4,
  fbHalo: 1.6,
  fbHaloPx: 18,
  chromaGain: 1.5,
  crtSat: 1.3,
}

const REST_TURN = CAMERA_ON_MONITOR.fbRotateDeg ?? 0
const REST_ZOOM = CAMERA_ON_MONITOR.fbZoom ?? 1
const REST_STRIPES = {
  x: CAMERA_ON_MONITOR.fbHaloPx ?? 0,
  y: CAMERA_ON_MONITOR.fbHalo ?? 0,
}

// How far the head travels before it hits its stops: a pan in screen widths per
// lap either side of centre, and a turn in degrees per lap either side of
// square.
export const TRAVEL = { pan: 0.08, turn: 12 }
const ZOOM = { min: 0.9, max: 1.12 }

// A drag across the whole picture pans the head end to end, and a twist across
// it turns the head end to end.
const PAN_PER_WIDTH = 2 * TRAVEL.pan
const TURN_PER_WIDTH = 2 * TRAVEL.turn
const KEY_PAN = 0.006
const KEY_TURN = 0.6
const KEY_ZOOM = 0.005

const AIM_X: PadAxis = {
  key: 'fbShiftX',
  low: 'left',
  high: 'right',
  min: -TRAVEL.pan,
  max: TRAVEL.pan,
  step: 0.002,
}
const AIM_Y: PadAxis = {
  key: 'fbShiftY',
  low: 'down',
  high: 'up',
  min: TRAVEL.pan,
  max: -TRAVEL.pan,
  step: 0.002,
}
const TURN: PadAxis = {
  key: 'fbRotateDeg',
  low: 'turn left',
  high: 'turn right',
  min: -TRAVEL.turn,
  max: TRAVEL.turn,
  step: 0.1,
}
const ZOOMED: PadAxis = {
  key: 'fbZoom',
  low: 'zoom out',
  high: 'zoom in',
  min: ZOOM.min,
  max: ZOOM.max,
  step: 0.002,
}
// A halo under the low end stops striping, and a pale picture floods with one
// colour.
const STRIPE_WIDTH: PadAxis = {
  key: 'fbHaloPx',
  low: 'fine',
  high: 'broad',
  min: 12,
  max: 40,
  step: 0.5,
}
const STRIPE_DEPTH: PadAxis = {
  key: 'fbHalo',
  low: 'soft',
  high: 'hard',
  min: 1.5,
  max: 3.5,
  step: 0.05,
}

// Each axis of the head rings at its own rate, so a swing traces a loop
// rather than a line. The damping is a worn friction pad: it grips and slips
// as the swing goes on, so the ring dies down unevenly.
const AXES = [
  { hz: 1.15, seed: 11 },
  { hz: 1.6, seed: 23 },
  { hz: 0.85, seed: 37 },
] as const
const DAMPING = 0.09
const SETTLED = 1e-3

const HEADS = ['sprung', 'locked'] as const
type HeadMode = (typeof HEADS)[number]

type Triple = [number, number, number]

const each = (f: (i: number) => number): Triple => [f(0), f(1), f(2)]

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

const limits: Triple = [TRAVEL.pan, TRAVEL.pan, TRAVEL.turn]

// One step of the sprung head: each axis is a spring toward its rest with
// irregular damping, and a stop at each end of its travel that bounces it back.
export function swing(
  pos: Triple,
  vel: Triple,
  rest: Triple,
  dt: number,
  t: number,
) {
  for (let i = 0; i < 3; i++) {
    const { hz, seed } = AXES[i]!
    const w = 2 * Math.PI * hz * (1 + 0.12 * valueNoise(t * 0.9, seed))
    const grip = 1.1 + 0.7 * valueNoise(t * 1.7, seed + 1)
    const a = -w * w * (pos[i]! - rest[i]!) - 2 * DAMPING * grip * w * vel[i]!
    vel[i] = vel[i]! + a * dt
    pos[i] = pos[i]! + vel[i]! * dt
    if (Math.abs(pos[i]!) > limits[i]!) {
      pos[i] = Math.sign(pos[i]!) * limits[i]!
      vel[i] = -0.5 * vel[i]!
    }
  }
}

const settled = (pos: Triple, vel: Triple, rest: Triple) =>
  pos.every(
    (p, i) =>
      Math.abs(p - rest[i]!) < SETTLED * limits[i]! &&
      Math.abs(vel[i]!) < 10 * SETTLED * limits[i]!,
  )

// The head's state, shared by the picture the hand grabs and the panel's
// buttons. Panning the camera right moves the picture it films left, so a
// drag to the right pans the head left.
class Head {
  pos: Triple = [0, 0, REST_TURN]
  vel: Triple = [0, 0, 0]
  aim: Triple = [0, 0, REST_TURN]
  // Called on every move, so the pads follow the head.
  follow = new Set<() => void>()
  zoom = REST_ZOOM
  mode: HeadMode = 'sprung'
  held = false
  private frame = 0
  private last = 0
  private clock = Math.random() * 100

  constructor(private engine: Engine) {}

  controls() {
    return {
      fbShiftX: this.pos[0],
      fbShiftY: this.pos[1],
      fbRotateDeg: this.pos[2],
      fbZoom: this.zoom,
    }
  }

  apply() {
    this.engine.applyControls(this.controls())
    for (const f of this.follow) f()
  }

  private rest(): Triple {
    return this.mode === 'sprung' ? [0, 0, REST_TURN] : this.aim
  }

  hold() {
    this.held = true
    this.vel = [0, 0, 0]
    this.stop()
  }

  moveTo(next: Triple, dt: number) {
    const to = each(i => clamp(next[i]!, -limits[i]!, limits[i]!))
    if (dt > 0)
      this.vel = each(
        i => 0.5 * this.vel[i]! + (0.5 * (to[i]! - this.pos[i]!)) / dt,
      )
    this.pos = to
    this.apply()
  }

  // A pad sets the head down where it is put, sprung or locked.
  place(to: Triple) {
    this.stop()
    this.held = false
    this.vel = [0, 0, 0]
    this.pos = each(i => clamp(to[i]!, -limits[i]!, limits[i]!))
    this.aim = [...this.pos]
    this.apply()
  }

  // Letting go of a moving camera throws it. On a sprung head it swings past
  // centre and rings down; a locked head stays where it was let go.
  letGo(stillMs: number) {
    this.held = false
    if (stillMs > 80) this.vel = [0, 0, 0]
    if (this.mode === 'locked') {
      this.aim = [...this.pos]
      this.vel = [0, 0, 0]
      return
    }
    this.run()
  }

  // A tap on the camera, from the keyboard: the locked head moves by the step,
  // and the sprung one takes it as a push and swings.
  tap(by: Triple) {
    if (this.mode === 'locked') {
      this.aim = each(i =>
        clamp(this.aim[i]! + by[i]!, -limits[i]!, limits[i]!),
      )
      this.pos = [...this.aim]
      this.apply()
      return
    }
    this.vel = each(i => this.vel[i]! + by[i]! * 2 * Math.PI * AXES[i]!.hz)
    this.run()
  }

  // A knock rings the tripod's legs, so even a locked head shakes about its aim.
  knock() {
    this.vel = each(i => this.vel[i]! + either() * between(1.5, 3) * limits[i]!)
    if (!this.held) this.run()
  }

  setMode(mode: HeadMode) {
    if (mode === this.mode) return
    this.mode = mode
    if (mode === 'locked') {
      this.aim = [...this.pos]
      this.vel = [0, 0, 0]
      this.stop()
    } else if (!this.held) this.run()
  }

  // Takes the head to where the board has it, for a story that opens again
  // over a camera another one moved.
  adopt({ fbShiftX, fbShiftY, fbRotateDeg, fbZoom }: Controls) {
    this.stop()
    const to = [fbShiftX, fbShiftY, fbRotateDeg]
    this.pos = each(i => clamp(to[i]!, -limits[i]!, limits[i]!))
    this.vel = [0, 0, 0]
    this.aim = [...this.pos]
    this.zoom = clamp(fbZoom, ZOOM.min, ZOOM.max)
  }

  // The story opens with the camera square to the monitor.
  square() {
    this.stop()
    this.pos = [0, 0, REST_TURN]
    this.vel = [0, 0, 0]
    this.aim = [0, 0, REST_TURN]
  }

  setZoom(zoom: number) {
    this.zoom = clamp(zoom, ZOOM.min, ZOOM.max)
    this.apply()
  }

  private run() {
    if (this.frame !== 0) return
    this.last = performance.now()
    const tick = (now: number) => {
      const dt = clamp((now - this.last) / 1000, 0, 1 / 30)
      this.last = now
      this.clock += dt
      const rest = this.rest()
      // Two half steps keep the stiffer axes steady at a slow frame rate.
      swing(this.pos, this.vel, rest, dt / 2, this.clock)
      swing(this.pos, this.vel, rest, dt / 2, this.clock)
      if (settled(this.pos, this.vel, rest)) {
        this.pos = [...rest]
        this.vel = [0, 0, 0]
        this.frame = 0
      } else this.frame = requestAnimationFrame(tick)
      this.apply()
    }
    this.frame = requestAnimationFrame(tick)
  }

  stop() {
    if (this.frame !== 0) cancelAnimationFrame(this.frame)
    this.frame = 0
  }
}

const heads = new WeakMap<Engine, Head>()

export const headOn = (engine: Engine) => {
  let head = heads.get(engine)
  if (head === undefined) {
    head = new Head(engine)
    heads.set(engine, head)
  }
  return head
}

const ZOOM_CODEC = numberCodec(ZOOM.min, ZOOM.max)
const STRIPES_CODEC = pointCodec(
  numberCodec(STRIPE_WIDTH.min, STRIPE_WIDTH.max),
  numberCodec(STRIPE_DEPTH.min, STRIPE_DEPTH.max),
)

interface Touch {
  x: number
  y: number
}

const spread = (a: Touch, b: Touch) => Math.hypot(b.x - a.x, b.y - a.y)
const bearing = (a: Touch, b: Touch) =>
  (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

// A twist of the fingers turns the head a quarter as far, so a small twist
// stays inside its travel.
const TWIST = 0.25
const turned = (from: number, to: number) =>
  TWIST * (((((to - from + 540) % 360) + 360) % 360) - 180)

// The camera is the picture itself: grab it and drag to pan the head, twist
// it with Shift or two fingers to turn it, and scroll or pinch to zoom.
export function CameraStage({ engine }: StoryProps) {
  const head = headOn(engine)
  const [zoom, setZoom] = useHashState('zoom', ZOOM_CODEC, REST_ZOOM, () =>
    clamp(engine.getControls().fbZoom, ZOOM.min, ZOOM.max),
  )
  const [held, setHeld] = useState(false)
  const touches = useRef(new Map<number, Touch>())
  const moved = useRef({ at: 0 })

  useEffect(() => {
    head.setZoom(zoom)
  }, [head, zoom])

  // The zoom pad moves the head's zoom, which this stage keeps in the link.
  useEffect(() => {
    const follow = () => setZoom(head.zoom)
    head.follow.add(follow)
    return () => {
      head.follow.delete(follow)
    }
  }, [head, setZoom])

  useEffect(() => () => head.stop(), [head])

  // Each move carries the head by the hand's step since the last one, so a
  // Shift pressed or a finger added mid-drag picks up from where the head is.
  const follow = (hand: PressAt, el: HTMLDivElement) => {
    const was = touches.current.get(hand.id)
    if (was === undefined) return
    const before = [...touches.current.values()]
    const to = { x: hand.clientX, y: hand.clientY }
    touches.current.set(hand.id, to)
    const after = [...touches.current.values()]
    const r = el.getBoundingClientRect()
    const width = r.width > 0 ? r.width : 1
    const now = performance.now()
    const dt = (now - moved.current.at) / 1000
    moved.current.at = now
    const [a0, b0] = before
    const [a1, b1] = after
    if (a0 && b0 && a1 && b1) {
      const step = {
        x: (a1.x + b1.x - a0.x - b0.x) / 2 / width,
        y: (a1.y + b1.y - a0.y - b0.y) / 2 / width,
      }
      head.moveTo(
        [
          head.pos[0] - step.x * PAN_PER_WIDTH,
          head.pos[1] - step.y * PAN_PER_WIDTH,
          head.pos[2] + turned(bearing(a0, b0), bearing(a1, b1)),
        ],
        dt,
      )
      const ratio = spread(a1, b1) / Math.max(1, spread(a0, b0))
      setZoom(z => clamp(z * ratio ** 0.1, ZOOM.min, ZOOM.max))
      return
    }
    const dx = (to.x - was.x) / width
    const dy = (to.y - was.y) / width
    head.moveTo(
      hand.shiftKey
        ? [head.pos[0], head.pos[1], head.pos[2] + dx * TURN_PER_WIDTH]
        : [
            head.pos[0] - dx * PAN_PER_WIDTH,
            head.pos[1] - dy * PAN_PER_WIDTH,
            head.pos[2],
          ],
      dt,
    )
  }

  const release = (hand: PressAt) => {
    if (!touches.current.delete(hand.id)) return
    if (touches.current.size > 0) return
    setHeld(false)
    head.letGo(performance.now() - moved.current.at)
  }

  const { ref, handlers } = usePress<HTMLDivElement>({
    many: true,
    down: hand => {
      if (touches.current.size === 0) head.hold()
      touches.current.set(hand.id, { x: hand.clientX, y: hand.clientY })
      setHeld(true)
      moved.current.at = performance.now()
    },
    move: follow,
    up: release,
    cancel: release,
  })

  useEffect(() => {
    const el = ref.current
    if (el === null) return undefined
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      setZoom(z => clamp(z * Math.exp(-e.deltaY * 0.0004), ZOOM.min, ZOOM.max))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [ref, setZoom])

  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault()
      const by = e.key === '-' ? -KEY_ZOOM : KEY_ZOOM
      setZoom(z => clamp(z + by, ZOOM.min, ZOOM.max))
      return
    }
    const d = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key]
    if (d === undefined) return
    e.preventDefault()
    head.tap(
      e.shiftKey
        ? [0, 0, d[0]! * KEY_TURN]
        : [-d[0]! * KEY_PAN, -d[1]! * KEY_PAN, 0],
    )
  }

  return (
    <div
      ref={ref}
      className={styles.cameraHead}
      role="application"
      aria-roledescription="camera"
      aria-label="Camera on the monitor"
      tabIndex={0}
      data-held={held}
      {...handlers}
      onKeyDown={nudge}
    />
  )
}

export function CameraPanel({ engine, onWhack }: StoryProps) {
  const head = headOn(engine)
  const coarse = useMediaQuery('(pointer: coarse)')
  const [mode, setMode] = useHashState('head', slugCodec(HEADS), 0)

  const reopened = useReopened()
  const [stripes, setStripes] = useHashState(
    'stripes',
    STRIPES_CODEC,
    REST_STRIPES,
    () => {
      const { fbHaloPx, fbHalo } = engine.getControls()
      return {
        x: clamp(fbHaloPx, STRIPE_WIDTH.min, STRIPE_WIDTH.max),
        y: clamp(fbHalo, STRIPE_DEPTH.min, STRIPE_DEPTH.max),
      }
    },
  )
  const [view, setView] = useState(() => head.controls())
  const [lost, setLost] = useState(
    () =>
      reopened &&
      !holds(engine.getControls(), CAMERA_ON_MONITOR, [
        'fbZoom',
        'fbRotateDeg',
        'fbHalo',
        'fbHaloPx',
      ]),
  )
  const putOn = () =>
    wear(engine, {
      patch: {
        ...CAMERA_ON_MONITOR,
        ...head.controls(),
        fbHaloPx: stripes.x,
        fbHalo: stripes.y,
      },
    })

  useEffect(() => {
    const follow = () => setView(head.controls())
    head.follow.add(follow)
    return () => {
      head.follow.delete(follow)
    }
  }, [head])

  useEffect(() => {
    if (reopened) head.adopt(engine.getControls())
    else head.square()
    putOn()
    // Tells the pads where the head stands.
    head.apply()
    return () => head.stop()
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, head])

  useEffect(() => {
    head.setMode(HEADS[mode]!)
  }, [head, mode])

  useEffect(() => onWhack(() => head.knock()))

  useEffect(() => {
    engine.applyControls({ fbHaloPx: stripes.x, fbHalo: stripes.y })
  }, [engine, stripes])

  return (
    <div className={styles.booth}>
      <p className={styles.stickHint}>
        {coarse
          ? 'Drag the picture to aim the camera. Pinch it to zoom, and twist two fingers to turn.'
          : 'Drag the picture to aim the camera. Pinch or scroll to zoom.'}
      </p>
      <Pads>
        <XYPad
          title="Aim"
          label="Aim of the camera"
          x={AIM_X}
          y={AIM_Y}
          at={{ x: view.fbShiftX, y: view.fbShiftY }}
          home={{ x: 0, y: 0 }}
          onMove={to => head.place([to.x, to.y, head.pos[2]])}
        />
        <XYPad
          title="Turn and zoom"
          leads
          label="Turn and zoom of the camera"
          x={TURN}
          y={ZOOMED}
          at={{ x: view.fbRotateDeg, y: view.fbZoom }}
          home={{ x: REST_TURN, y: REST_ZOOM }}
          onMove={to => {
            head.setZoom(to.y)
            head.place([head.pos[0], head.pos[1], to.x])
          }}
        />
        <XYPad
          title="Stripes"
          label="Stripes on the monitor"
          x={STRIPE_WIDTH}
          y={STRIPE_DEPTH}
          at={stripes}
          home={REST_STRIPES}
          onMove={setStripes}
        />
      </Pads>
      {lost ? (
        <Changed
          onPutBack={() => {
            head.square()
            putOn()
            setLost(false)
          }}
        />
      ) : null}
      <Extra>
        <div className={styles.row}>
          <ToggleButtonGroup
            label="Head"
            options={[...HEADS]}
            value={mode}
            onChange={i => setMode(i)}
          />
          <Button type="button" onClick={() => head.knock()}>
            Knock the tripod
          </Button>
        </div>
      </Extra>
    </div>
  )
}
