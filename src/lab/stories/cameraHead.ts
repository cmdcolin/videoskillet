import { valueNoise } from '../../core/signal/noise'
import { between, either } from '../jolt'
import { TUBE_CAMERA, WEAK_SUPPLY, WORN_TAPE } from '../looks'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'

// A tube camera on a pan head, pointed at the monitor that shows its own
// picture, a few degrees off square. The camera's luma tube is an image
// orthicon, whose highlights drain the charge round them, and the loop grows
// that halo into stripes that crawl and curl as the head moves. The fader keeps
// enough of the live picture in the mix for the subject to stay on screen.
export const CAMERA_ON_MONITOR: Partial<Controls> = {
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

export const REST_TURN = CAMERA_ON_MONITOR.fbRotateDeg ?? 0

export const REST_ZOOM = CAMERA_ON_MONITOR.fbZoom ?? 1

// How far the head travels before it hits its stops: a pan in screen widths per
// lap either side of centre, and a turn in degrees per lap either side of
// square.
export const TRAVEL = { pan: 0.08, turn: 12 }

export const ZOOM = { min: 0.9, max: 1.12 }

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

export const HEADS = ['sprung', 'locked'] as const

export type HeadMode = (typeof HEADS)[number]

export type Triple = [number, number, number]

const each = (f: (i: number) => number): Triple => [f(0), f(1), f(2)]

export const clamp = (v: number, lo: number, hi: number) =>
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
