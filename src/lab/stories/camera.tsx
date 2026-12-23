import { useEffect, useRef, useState } from 'react'

import { valueNoise } from '../../core/signal/noise'
import { Button, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, slugCodec } from '../hashParams'
import { between, either } from '../jolt'
import styles from '../lab.module.css'
import { TUBE_CAMERA, WEAK_SUPPLY, WORN_TAPE, wear } from '../looks'
import { holds, useReopened } from '../reopened'
import { useHashState } from '../useHashState'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { StoryProps } from '../story'
import type { KeyboardEvent, PointerEvent } from 'react'

// A tube camera on a pan head, pointed at the monitor that shows its own
// picture. The fader keeps most of the live picture in the mix, so the loop
// leaves ghosts behind what moves and the subject stays on screen. The
// monitor's tint knob is a little off, so each older ghost is a little warmer,
// and the tube's lag smears what moves. The monitor's supply sags under bright
// picture and the camera films the sag, so the ghosts streak off sideways.
const CAMERA_ON_MONITOR: Partial<Controls> = {
  ...WORN_TAPE,
  ...WEAK_SUPPLY,
  ...TUBE_CAMERA,
  hvSagUs: 6,
  fbMix: 0.66,
  fbGain: 1.12,
  fbZoom: 1.015,
  fbComet: 0.8,
  chromaNoiseIre: 3,
  fbRotateDeg: 0.3,
  fbFocus: 0.95,
  fbKnee: 0.45,
  fbBlack: 0.03,
  tintDeg: -24,
  chromaGain: 1.5,
  crtSat: 1.15,
}

const REST_TURN = CAMERA_ON_MONITOR.fbRotateDeg ?? 0
const REST_ZOOM = CAMERA_ON_MONITOR.fbZoom ?? 1

// How far the head travels from square to the monitor before it hits its
// stops: a pan in screen widths per lap, a turn in degrees per lap.
export const TRAVEL = { pan: 0.03, turn: 3 }
const ZOOM = { min: 0.97, max: 1.04 }

// A drag across the whole picture pans the head end to end, and a twist across
// it turns the head end to end.
const PAN_PER_WIDTH = 2 * TRAVEL.pan
const TURN_PER_WIDTH = 2 * TRAVEL.turn
const KEY_PAN = 0.004
const KEY_TURN = 0.4
const KEY_ZOOM = 0.004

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
  pos: Triple = [0, 0, 0]
  vel: Triple = [0, 0, 0]
  aim: Triple = [0, 0, 0]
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
      fbRotateDeg: REST_TURN + this.pos[2],
      fbZoom: this.zoom,
    }
  }

  apply() {
    this.engine.applyControls(this.controls())
  }

  private rest(): Triple {
    return this.mode === 'sprung' ? [0, 0, 0] : this.aim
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
    const to = [fbShiftX, fbShiftY, fbRotateDeg - REST_TURN]
    this.pos = each(i => clamp(to[i]!, -limits[i]!, limits[i]!))
    this.vel = [0, 0, 0]
    this.aim = [...this.pos]
    this.zoom = clamp(fbZoom, ZOOM.min, ZOOM.max)
  }

  // The story opens with the camera square to the monitor.
  square() {
    this.stop()
    this.pos = [0, 0, 0]
    this.vel = [0, 0, 0]
    this.aim = [0, 0, 0]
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
  const ref = useRef<HTMLDivElement>(null)
  const touches = useRef(new Map<number, Touch>())
  const moved = useRef({ at: 0 })

  useEffect(() => {
    head.setZoom(zoom)
  }, [head, zoom])

  useEffect(() => () => head.stop(), [head])

  useEffect(() => {
    const el = ref.current
    if (el === null) return undefined
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      setZoom(z => clamp(z * Math.exp(-e.deltaY * 0.0002), ZOOM.min, ZOOM.max))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [setZoom])

  // Each move carries the head by the hand's step since the last one, so a
  // Shift pressed or a finger added mid-drag picks up from where the head is.
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const was = touches.current.get(e.pointerId)
    if (was === undefined) return
    const before = [...touches.current.values()]
    const to = { x: e.clientX, y: e.clientY }
    touches.current.set(e.pointerId, to)
    const after = [...touches.current.values()]
    const r = e.currentTarget.getBoundingClientRect()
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
      setZoom(z => clamp(z * ratio ** 0.05, ZOOM.min, ZOOM.max))
      return
    }
    const dx = (to.x - was.x) / width
    const dy = (to.y - was.y) / width
    head.moveTo(
      e.shiftKey
        ? [head.pos[0], head.pos[1], head.pos[2] + dx * TURN_PER_WIDTH]
        : [
            head.pos[0] - dx * PAN_PER_WIDTH,
            head.pos[1] - dy * PAN_PER_WIDTH,
            head.pos[2],
          ],
      dt,
    )
  }

  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (!touches.current.delete(e.pointerId)) return
    if (touches.current.size > 0) return
    setHeld(false)
    head.letGo(performance.now() - moved.current.at)
  }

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
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (!held) head.hold()
        setHeld(true)
        moved.current.at = performance.now()
      }}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={nudge}
    />
  )
}

// The pan head seen from above: the box is its travel between the stops, the
// dot is where the pan sits, and the needle is the turn. It follows the
// controls the engine is running, so a swing shows ringing down.
function HeadDrawing({ engine }: { engine: Engine }) {
  const dot = useRef<SVGCircleElement>(null)
  const needle = useRef<SVGLineElement>(null)
  useEffect(() => {
    let frame = requestAnimationFrame(function read() {
      const c = engine.getControls()
      const x = 50 + 40 * clamp(c.fbShiftX / TRAVEL.pan, -1, 1)
      const y = 50 + 40 * clamp(c.fbShiftY / TRAVEL.pan, -1, 1)
      const a =
        ((clamp(c.fbRotateDeg / TRAVEL.turn, -1, 1) * 60 - 90) * Math.PI) / 180
      dot.current?.setAttribute('cx', `${x}`)
      dot.current?.setAttribute('cy', `${y}`)
      needle.current?.setAttribute('x1', `${x}`)
      needle.current?.setAttribute('y1', `${y}`)
      needle.current?.setAttribute('x2', `${x + 14 * Math.cos(a)}`)
      needle.current?.setAttribute('y2', `${y + 14 * Math.sin(a)}`)
      frame = requestAnimationFrame(read)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine])
  return (
    <svg
      className={styles.headDrawing}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Pan head between its stops"
    >
      <rect x="10" y="10" width="80" height="80" className={styles.headStops} />
      <line x1="50" y1="10" x2="50" y2="90" className={styles.headSquare} />
      <line x1="10" y1="50" x2="90" y2="50" className={styles.headSquare} />
      <text x="50" y="99" textAnchor="middle">
        pan head
      </text>
      <line ref={needle} className={styles.headNeedle} />
      <circle ref={dot} r="4" className={styles.headDot} />
    </svg>
  )
}

export function CameraPanel({ engine, onWhack }: StoryProps) {
  const head = headOn(engine)
  const [mode, setMode] = useHashState('head', slugCodec(HEADS), 0)

  const reopened = useReopened()
  const [lost, setLost] = useState(
    () =>
      reopened &&
      !holds(engine.getControls(), CAMERA_ON_MONITOR, [
        'fbZoom',
        'fbRotateDeg',
      ]),
  )
  const putOn = () =>
    wear(engine, { patch: { ...CAMERA_ON_MONITOR, ...head.controls() } })

  useEffect(() => {
    if (reopened) head.adopt(engine.getControls())
    else head.square()
    putOn()
    return () => head.stop()
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, head])

  useEffect(() => {
    head.setMode(HEADS[mode]!)
  }, [head, mode])

  useEffect(() => onWhack(() => head.knock()))

  return (
    <div className={styles.booth}>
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
      {lost ? (
        <Changed
          onPutBack={() => {
            head.square()
            putOn()
            setLost(false)
          }}
        />
      ) : null}
      <p className={styles.stickHint}>
        Drag the picture to aim the camera. Pinch or scroll to zoom.
      </p>
      <HeadDrawing engine={engine} />
    </div>
  )
}
