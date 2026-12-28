import { useEffect, useMemo, useState } from 'react'

import { ResetButton } from '../ui/LabDiagram'
import { useGestureLoop, useLoopState } from './gestureLoop'
import styles from './lab.module.css'
import { MoveButtons } from './LoopButton'
import { usePress } from './usePress'

import type { ControlKey } from '../core/controls'
import type { Axles, Circle } from './cycle'
import type { PressAt } from './usePress'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'

// `min` is the left or bottom edge. It is the larger number on an axis whose
// control runs the other way to the picture.
export interface PadAxis {
  key: ControlKey
  low: string
  high: string
  min: number
  max: number
  step: number
}

export interface PadPoint {
  x: number
  y: number
}

const along = ({ min, max }: PadAxis, value: number) =>
  (value - min) / (max - min)

const valueAt = ({ min, max, step }: PadAxis, t: number) =>
  min + Math.round(((max - min) * Math.min(1, Math.max(0, t))) / step) * step

const placeOf = (
  left: string,
  top: string,
): CSSProperties & Record<'--x' | '--y', string> => ({
  '--x': left,
  '--y': top,
})

const reading = (axis: PadAxis, value: number) =>
  `${value.toFixed(axis.step < 0.01 ? 3 : axis.step < 1 ? 2 : 0)} (${axis.low} to ${axis.high})`

// Within half a step on both axes, so a value a link has rounded still counts.
const isAt = (x: PadAxis, y: PadAxis, at: PadPoint, to: PadPoint) =>
  Math.abs(at.x - to.x) < x.step / 2 && Math.abs(at.y - to.y) < y.step / 2

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowDown: [0, -1],
  ArrowUp: [0, 1],
}

// A square that writes two controls at once, one per axis. The arrow keys step
// each axis by its `step`, and ten steps with Shift held.
export function XYPad({
  label,
  x,
  y,
  at,
  home,
  title,
  lit,
  circle,
  leads,
  folded = false,
  onMove,
  onHome,
}: {
  label: string
  x: PadAxis
  y: PadAxis
  at: PadPoint
  // Where Reset puts the puck, and where the pad draws a ring while the puck is
  // away from it.
  home: PadPoint
  // A name shown over the pad, for one that stands beside others in `Pads`.
  title?: string
  // For pads of which one plays at a time: whether this is the one. A pad that
  // is put out stops its recorded move, so the move cannot take the turn back.
  lit?: boolean
  // The circle Cycle takes, for a pad that shows little round its middle.
  circle?: Circle
  // Whether Cycle shows before More controls is pressed. One pad on a page of
  // several has it.
  leads?: boolean
  // Kept back until More controls is pressed. One that is moving by itself shows
  // all the same, with the button that stops it.
  folded?: boolean
  onMove: (at: PadPoint) => void
  // What Reset does, for a pad whose first move also switches something on.
  // Left off, Reset moves the puck home.
  onHome?: () => void
}) {
  const [held, setHeld] = useState(false)
  const [touched, setTouched] = useState(false)
  const loop = useGestureLoop(h =>
    onMove({ x: valueAt(x, h.x), y: valueAt(y, h.y) }),
  )
  const looping = useLoopState(loop) !== 'idle'
  useEffect(() => {
    if (lit === false) loop.stop()
  }, [lit, loop])

  // Every move of the hand goes to the recorder as well, as a share of each
  // axis, so a recorded move plays back on whatever this pad steers next.
  const byHand = (to: PadPoint) => {
    loop.hand({ x: along(x, to.x), y: along(y, to.y) })
    onMove(to)
  }

  const point = (hand: PressAt, el: HTMLDivElement) => {
    const r = el.getBoundingClientRect()
    byHand({
      x: valueAt(x, (hand.clientX - r.left) / r.width),
      y: valueAt(y, 1 - (hand.clientY - r.top) / r.height),
    })
  }
  const { ref, handlers } = usePress<HTMLDivElement>({
    down: (hand, el) => {
      setHeld(true)
      setTouched(true)
      point(hand, el)
    },
    move: point,
    up: () => setHeld(false),
    cancel: () => setHeld(false),
  })

  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    const arrow = ARROWS[e.key]
    if (arrow === undefined) return
    e.preventDefault()
    setTouched(true)
    const by = e.shiftKey ? 10 : 1
    const step = (axis: PadAxis, value: number, d: number) =>
      valueAt(
        axis,
        along(
          axis,
          value + d * by * axis.step * Math.sign(axis.max - axis.min),
        ),
      )
    byHand({ x: step(x, at.x, arrow[0]), y: step(y, at.y, arrow[1]) })
  }

  const atHome = isAt(x, y, at, home)
  // The two axes of a pad that bends a sound name one stand-in control.
  const axles = useMemo<Axles | undefined>(
    () =>
      x.key === y.key
        ? undefined
        : [
            { key: x.key, at: t => valueAt(x, t) },
            { key: y.key, at: t => valueAt(y, t) },
          ],
    [x, y],
  )
  const placeAt = (to: PadPoint) =>
    placeOf(`${along(x, to.x) * 100}%`, `${(1 - along(y, to.y)) * 100}%`)

  // On the line of the pad's name where it has one, so a pad with nothing else
  // to press needs no row under it.
  const reset = (
    <ResetButton
      label="Reset"
      of={label}
      disabled={!looping && atHome}
      onClick={() => {
        loop.stop()
        if (onHome === undefined) onMove(home)
        else onHome()
      }}
    />
  )

  const pad = (
    <>
      <div
        ref={ref}
        className={styles.pad}
        role="slider"
        aria-roledescription="pad"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={Math.min(x.min, x.max)}
        aria-valuemax={Math.max(x.min, x.max)}
        aria-valuenow={at.x}
        aria-valuetext={`across ${reading(x, at.x)}, up ${reading(y, at.y)}`}
        data-held={held}
        data-touched={touched}
        data-lit={lit}
        style={placeAt(at)}
        {...handlers}
        onKeyDown={nudge}
      >
        <span className={styles.axis} data-edge="top">
          {y.high}
        </span>
        <span className={styles.axis} data-edge="bottom">
          {y.low}
        </span>
        <span className={styles.axis} data-edge="left">
          {x.low}
        </span>
        <span className={styles.axis} data-edge="right">
          {x.high}
        </span>
        {atHome ? null : <span className={styles.home} style={placeAt(home)} />}
        <span className={styles.puck} data-grip />
      </div>
      <MoveButtons
        loop={loop}
        of={label}
        from={() => ({ x: along(x, at.x), y: along(y, at.y) })}
        circle={circle}
        axles={axles}
        leads={leads ?? title === undefined}
      >
        {title === undefined ? reset : null}
      </MoveButtons>
    </>
  )

  const away = folded && !looping
  if (title === undefined)
    return folded ? (
      <div className={styles.padAlone} hidden={away}>
        {pad}
      </div>
    ) : (
      pad
    )
  return (
    <div className={styles.padCell} hidden={away}>
      <div className={styles.padHead}>
        <p className={styles.padTitle}>{title}</p>
        {reset}
      </div>
      {pad}
    </div>
  )
}

// Joysticks side by side. Each keeps the same job whatever preset is on, so a
// preset only moves the pucks.
export function Pads({ children }: { children: ReactNode }) {
  return <div className={styles.pads}>{children}</div>
}
