import { useState } from 'react'

import styles from './lab.module.css'

import type { ControlKey } from '../core/controls'
import type { PointerEvent } from 'react'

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

export function XYPad({
  label,
  x,
  y,
  at,
  onMove,
}: {
  label: string
  x: PadAxis
  y: PadAxis
  at: PadPoint
  onMove: (at: PadPoint) => void
}) {
  const [held, setHeld] = useState(false)
  const [touched, setTouched] = useState(false)

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onMove({
      x: valueAt(x, (e.clientX - r.left) / r.width),
      y: valueAt(y, 1 - (e.clientY - r.top) / r.height),
    })
  }

  return (
    <div
      className={styles.pad}
      role="group"
      aria-label={label}
      data-touched={touched}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setHeld(true)
        setTouched(true)
        point(e)
      }}
      onPointerMove={e => {
        if (held) point(e)
      }}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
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
      <span
        className={styles.puck}
        style={{
          left: `${along(x, at.x) * 100}%`,
          top: `${(1 - along(y, at.y)) * 100}%`,
        }}
      />
    </div>
  )
}
