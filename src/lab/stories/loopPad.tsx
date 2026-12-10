import { useEffect, useState } from 'react'

import { ResetButton } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'
import { COLOUR_WALKS, wear } from '../looks'

import type { StoryProps } from '../story'
import type { PointerEvent } from 'react'

const STATION = 2
const TURN_DEG = 1.2
const ZOOM_IN = 0.985
const ZOOM_OUT = 1.025

const LABELS = [
  'turn left, push out',
  'turn right, push out',
  'turn left, pull in',
  'turn right, pull in',
] as const

const REST = { x: 0.5, y: 0.55 }

const camera = (x: number, y: number) => ({
  fbRotateDeg: (x * 2 - 1) * TURN_DEG,
  fbZoom: ZOOM_OUT + (ZOOM_IN - ZOOM_OUT) * y,
})

export function LoopPadPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  useBroadcast(engine, STATION, showPicture, showPortrait)
  const [at, setAt] = useState(REST)
  const [held, setHeld] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    wear(engine, COLOUR_WALKS)
  }, [engine])

  useEffect(() => {
    engine.applyControls(camera(at.x, at.y))
  }, [engine, at])

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setAt({
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    })
  }

  return (
    <>
      <div
        className={styles.pad}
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
      >
        {LABELS.map((label, i) => (
          <span key={label} className={styles.corner} data-corner={i}>
            {label}
          </span>
        ))}
        <span
          className={styles.puck}
          style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
        />
      </div>
      <div className={styles.padTools}>
        <ResetButton
          label="camera"
          disabled={at.x === REST.x && at.y === REST.y}
          onClick={() => setAt(REST)}
        />
      </div>
    </>
  )
}
