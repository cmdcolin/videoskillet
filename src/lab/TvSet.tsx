import { useState } from 'react'

import { EAR_LIMIT } from './aerial'
import styles from './lab.module.css'

import type { Ears } from './aerial'
import type { PointerEvent, ReactNode } from 'react'

const ROD = 94
const BASE = { x: 100, y: 96 }

const tip = (angle: number) => ({
  x: BASE.x + ROD * Math.sin(angle),
  y: BASE.y - ROD * Math.cos(angle),
})

function Rod({ angle }: { angle: number }) {
  const end = tip(angle)
  return (
    <>
      <line x1={BASE.x} y1={BASE.y} x2={end.x} y2={end.y} />
      <circle cx={end.x} cy={end.y} r={3.2} />
    </>
  )
}

const angleAt = (e: PointerEvent<SVGSVGElement>) => {
  const r = e.currentTarget.getBoundingClientRect()
  const x = ((e.clientX - r.left) / r.width) * 200
  const y = ((e.clientY - r.top) / r.height) * 100
  return Math.min(
    EAR_LIMIT,
    Math.max(-EAR_LIMIT, Math.atan2(x - BASE.x, BASE.y - y)),
  )
}

interface TvSetProps {
  ears: Ears
  lit: boolean
  onEars?: (ears: Ears) => void
  onPower?: () => void
  children: ReactNode
}

export function TvSet({ ears, lit, onEars, onPower, children }: TvSetProps) {
  const [held, setHeld] = useState<keyof Ears | null>(null)

  const turn = (e: PointerEvent<SVGSVGElement>, rod: keyof Ears) =>
    onEars?.({ ...ears, [rod]: angleAt(e) })

  return (
    <div className={styles.set}>
      <svg
        className={styles.ears}
        data-live={onEars !== undefined}
        viewBox="0 0 200 100"
        role={onEars === undefined ? undefined : 'img'}
        aria-label={
          onEars === undefined ? undefined : 'Rabbit-ear antenna: drag a rod'
        }
        aria-hidden={onEars === undefined}
        onPointerDown={e => {
          if (onEars !== undefined) {
            const a = angleAt(e)
            const rod =
              Math.abs(a - ears.left) < Math.abs(a - ears.right)
                ? 'left'
                : 'right'
            e.currentTarget.setPointerCapture(e.pointerId)
            setHeld(rod)
            turn(e, rod)
          }
        }}
        onPointerMove={e => {
          if (held !== null) turn(e, held)
        }}
        onPointerUp={() => setHeld(null)}
        onPointerCancel={() => setHeld(null)}
      >
        <Rod angle={ears.left} />
        <Rod angle={ears.right} />
        <path
          className={styles.earsBase}
          d="M78 100 Q78 85 100 85 Q122 85 122 100 Z"
        />
      </svg>
      <div className={styles.cabinet}>
        <div className={styles.bezel}>{children}</div>
        <div className={styles.fascia}>
          <span className={styles.grille} />
          {onPower === undefined ? null : (
            <>
              <span className={styles.lamp} data-lit={lit} />
              <button
                type="button"
                className={styles.setPower}
                aria-label="Power"
                aria-pressed={lit}
                onClick={onPower}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
