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

const REST = { x: 0.5, y: 0.55 }

const camera = (x: number, y: number) => ({
  fbRotateDeg: (x * 2 - 1) * TURN_DEG,
  fbZoom: ZOOM_OUT + (ZOOM_IN - ZOOM_OUT) * y,
})

const LAPS = 28
const FADE = 0.9
const SCREEN = { w: 56, h: 42 }
const SUBJECT = { x: 13, y: -7 }

const lap = (zoom: number, deg: number, k: number) => {
  const scale = zoom ** k
  const turn = (-deg * k * Math.PI) / 180
  return (x: number, y: number) => ({
    x: 50 + scale * (x * Math.cos(turn) - y * Math.sin(turn)),
    y: 50 + scale * (x * Math.sin(turn) + y * Math.cos(turn)),
  })
}

const frame = (place: (x: number, y: number) => { x: number; y: number }) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
    .map(([sx, sy]) => place((sx! * SCREEN.w) / 2, (sy! * SCREEN.h) / 2))
    .map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ')

const amount = (v: number) => Math.abs(v).toFixed(1)

function describe(zoom: number, deg: number) {
  const pct = (zoom - 1) * 100
  const turn =
    Math.abs(deg) < 0.05
      ? 'held straight'
      : `turned ${amount(deg)}° ${deg > 0 ? 'right' : 'left'}`
  const scale =
    Math.abs(pct) < 0.1
      ? 'at the screen’s own size'
      : pct > 0
        ? `zoomed in ${amount(pct)}%, so the trails stream outward`
        : `zoomed out ${amount(pct)}%, so the trails fall into a tunnel`
  return `Camera ${turn}, ${scale}.`
}

function LapView({ zoom, deg }: { zoom: number; deg: number }) {
  const laps = Array.from({ length: LAPS }, (_, k) => {
    const place = lap(zoom, deg, k)
    return { k, place, opacity: FADE ** k }
  })
  return (
    <svg className={styles.laps} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id="loop-screen">
          <polygon points={frame(lap(1, 0, 0))} />
        </clipPath>
      </defs>
      <g clipPath="url(#loop-screen)">
        {laps.toReversed().map(({ k, place, opacity }) => {
          const subject = place(SUBJECT.x, SUBJECT.y)
          return (
            <g key={k} opacity={opacity}>
              {k === 0 ? null : (
                <polygon points={frame(place)} className={styles.lapFrame} />
              )}
              <circle
                cx={subject.x}
                cy={subject.y}
                r={3.2 * zoom ** k}
                className={k === 0 ? styles.subject : styles.subjectCopy}
              />
            </g>
          )
        })}
      </g>
      <polygon points={frame(lap(1, 0, 0))} className={styles.screen} />
    </svg>
  )
}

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

  const view = camera(at.x, at.y)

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
      <p className={styles.padLede}>
        The camera films its own screen. Each lap it sees the last frame turned
        and zoomed by the same amount, drawn here for the last {LAPS} laps.
      </p>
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
        <LapView zoom={view.fbZoom} deg={view.fbRotateDeg} />
        <span className={styles.axis} data-edge="top">
          zoom in
        </span>
        <span className={styles.axis} data-edge="bottom">
          zoom out
        </span>
        <span className={styles.axis} data-edge="left">
          turn left
        </span>
        <span className={styles.axis} data-edge="right">
          turn right
        </span>
        <span
          className={styles.puck}
          style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
        />
      </div>
      <p className={styles.padReading}>
        {describe(view.fbZoom, view.fbRotateDeg)}
      </p>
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
