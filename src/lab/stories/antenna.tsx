import { useEffect, useState } from 'react'

import styles from '../lab.module.css'
import { wear } from '../looks'

import type { StoryProps } from '../story'
import type { PointerEvent } from 'react'

const SWEET = { x: 0.74, y: 0.22 }

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

function reception(x: number, y: number) {
  const dx = x - SWEET.x
  const dy = y - SWEET.y
  const off = Math.hypot(dx, dy)
  const bearing = Math.atan2(dy, dx)
  return {
    rfSnow: clamp(off * 1.3 - 0.04, 0, 0.92),
    ghostGain: clamp(off * 1.1, 0, 0.7) * Math.sign(Math.cos(bearing)),
    ghostDelayUs: 1 + 5 * Math.abs(Math.sin(bearing)),
    rfMistuneMHz: dx * 0.9,
  }
}

const ROD = 46

const tip = (angle: number) => ({
  x2: 50 + ROD * Math.sin(angle),
  y2: 100 - ROD * Math.cos(angle),
})

export function AntennaStage({ engine }: StoryProps) {
  const [aim, setAim] = useState({ x: 0.5, y: 0.45 })
  const [held, setHeld] = useState(false)

  useEffect(() => {
    wear(engine, { patch: { impulseRate: 0.6, chromaGain: 1.2 } })
  }, [engine])

  useEffect(() => {
    engine.applyControls(reception(aim.x, aim.y))
  }, [engine, aim])

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setAim({
      x: clamp((e.clientX - r.left) / r.width, 0, 1),
      y: clamp((e.clientY - r.top) / r.height, 0, 1),
    })
  }

  const lean = Math.atan2(aim.x - 0.5, 1.05 - aim.y)
  const spread = 0.18 + aim.y * 0.25

  return (
    <div
      className={styles.touch}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setHeld(true)
        point(e)
      }}
      onPointerMove={e => {
        if (held) point(e)
      }}
      onPointerUp={() => setHeld(false)}
    >
      <svg
        className={styles.ears}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <line x1={50} y1={100} {...tip(lean - spread)} />
        <line x1={50} y1={100} {...tip(lean + spread)} />
      </svg>
      <p className={styles.hint}>Drag to aim the rabbit ears</p>
    </div>
  )
}
