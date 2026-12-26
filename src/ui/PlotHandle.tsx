import { useLayoutEffect, useRef, useState } from 'react'

import styles from './PlotHandle.module.css'
import { pointerIn } from './svgPointer'

import type { KeyboardEvent, PointerEvent } from 'react'

export type HandleAxis = 'x' | 'y' | 'xy' | 'turn'

const REACH = 13
const ARROW_AT = 11.5
const DRAG_PX = 3
const READOUT_GAP = 15
const READOUT_DROP = 22

interface Frame {
  left: number
  top: number
  width: number
}

// Where a handle's readout sits: above the knob unless that runs off the top,
// and anchored so it stays inside the drawing's left and right edges.
const readoutAt = (x: number, y: number, frame: Frame) => {
  const anchor: 'start' | 'middle' | 'end' =
    x < frame.left + frame.width / 4
      ? 'start'
      : x > frame.left + (frame.width * 3) / 4
        ? 'end'
        : 'middle'
  return {
    x: anchor === 'start' ? x - 6 : anchor === 'end' ? x + 6 : x,
    y: y - READOUT_GAP < frame.top + 8 ? y + READOUT_DROP : y - READOUT_GAP,
    anchor,
  }
}

const chevron = (x: number, y: number, angle: number) => (
  <path
    key={angle}
    d="M -1.6 -2.6 L 1.4 0 L -1.6 2.6"
    transform={`translate(${x} ${y}) rotate(${angle}) translate(${ARROW_AT} 0)`}
    className={styles.arrow}
  />
)

const ANGLES = { x: [0, 180], y: [90, 270], xy: [0, 90, 180, 270], turn: [] }

// Where two handles' touch areas overlap, the press goes to the nearer knob and
// not to the one drawn last.
const nearestTo = (e: PointerEvent<SVGCircleElement>) => {
  const away = (el: Element) => {
    const r = el.getBoundingClientRect()
    return Math.hypot(
      e.clientX - r.left - r.width / 2,
      e.clientY - r.top - r.height / 2,
    )
  }
  const own = e.currentTarget
  const all = own.ownerSVGElement?.querySelectorAll('[data-knob]') ?? []
  return [...all].reduce<Element>(
    (best, el) => (away(el) < away(best) ? el : best),
    own,
  )
}

// A point on a plot that the pointer drags. A press alone changes nothing,
// because a handle pinned at a plot's edge stands for a value beyond it.
// `onMove` gets the pointer in the drawing's own units. The arrow keys call
// `onNudge` with the direction, and on a one-axis handle every arrow moves it
// along its axis, Up and Right as more. The end of a drag calls `onDrop`.
// `value` and `range` are the control the handle moves across the plot, which a
// screen reader announces. `axis` says which ways it moves, and chevrons beside
// the knob show those ways.
export function PlotHandle({
  x,
  y,
  label,
  reading,
  value,
  range,
  axis = 'xy',
  onGrab,
  onMove,
  onNudge,
  onDrop,
  readout = true,
}: {
  x: number
  y: number
  label: string
  reading: string
  value: number
  range: { min: number; max: number }
  axis?: HandleAxis
  onGrab: () => void
  onMove: (at: { x: number; y: number }) => void
  onNudge: (dx: number, dy: number) => void
  onDrop?: () => void
  /** False where the drawing prints the reading itself. */
  readout?: boolean
}) {
  const press = useRef({ fromX: 0, fromY: 0, dragging: false })
  const group = useRef<SVGGElement>(null)
  const [frame, setFrame] = useState<Frame>({ left: 0, top: 0, width: 0 })
  useLayoutEffect(() => {
    const box = group.current?.ownerSVGElement?.viewBox.baseVal
    if (box) setFrame({ left: box.x, top: box.y, width: box.width })
  }, [])
  const at = readoutAt(x, y, frame)
  const key = (e: KeyboardEvent<SVGCircleElement>) => {
    const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
    if (dx === 0 && dy === 0) return
    e.preventDefault()
    onGrab()
    onNudge(
      axis === 'y' ? 0 : axis === 'x' ? dx + dy : dx,
      axis === 'x' ? 0 : axis === 'y' ? dx + dy : dy,
    )
  }
  return (
    <g ref={group} className={styles.handle} data-axis={axis}>
      <circle cx={x} cy={y} r={8} className={styles.ping} />
      <circle cx={x} cy={y} r={7} className={styles.halo} />
      {ANGLES[axis].map(angle => chevron(x, y, angle))}
      <circle cx={x} cy={y} r={4.2} className={styles.knob} />
      <circle
        cx={x}
        cy={y}
        r={REACH}
        className={styles.hit}
        data-knob
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuetext={reading}
        aria-valuenow={value}
        aria-valuemin={range.min}
        aria-valuemax={range.max}
        onPointerDown={e => {
          const nearest = nearestTo(e)
          if (nearest !== e.currentTarget) {
            nearest.dispatchEvent(
              new window.PointerEvent('pointerdown', e.nativeEvent),
            )
            return
          }
          e.currentTarget.setPointerCapture(e.pointerId)
          press.current = {
            fromX: e.clientX,
            fromY: e.clientY,
            dragging: false,
          }
          onGrab()
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            const { fromX, fromY, dragging } = press.current
            if (
              dragging ||
              Math.hypot(e.clientX - fromX, e.clientY - fromY) >= DRAG_PX
            ) {
              press.current.dragging = true
              onMove(pointerIn(e))
            }
          }
        }}
        onLostPointerCapture={onDrop}
        onKeyDown={key}
      >
        <title>{`${label}: drag, or use the arrow keys`}</title>
      </circle>
      {readout && (
        <text
          x={at.x}
          y={at.y}
          textAnchor={at.anchor}
          className={styles.readout}
          aria-hidden
        >
          {reading}
        </text>
      )}
    </g>
  )
}
