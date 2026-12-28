import { useEffect, useRef, useState } from 'react'

import { Button, ToggleButtonGroup, useMediaQuery } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import styles from '../lab.module.css'
import { wear } from '../looks'
import { Extra } from '../more'
import { holds, useReopened } from '../reopened'
import { useHashState } from '../useHashState'
import { usePress } from '../usePress'
import { Pads, XYPad } from '../XYPad'
import {
  CAMERA_ON_MONITOR,
  REST_TURN,
  REST_ZOOM,
  TRAVEL,
  ZOOM,
  HEADS,
  headOn,
  clamp,
} from './cameraHead'

import type { StoryProps } from '../story'
import type { PressAt } from '../usePress'
import type { PadAxis } from '../XYPad'
import type { KeyboardEvent } from 'react'

const REST_STRIPES = {
  x: CAMERA_ON_MONITOR.fbHaloPx ?? 0,
  y: CAMERA_ON_MONITOR.fbHalo ?? 0,
}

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
