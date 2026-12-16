import { useRef, useState } from 'react'

import { SKEW_LIMIT_US, SKEW_STEP_US } from '../cablebox'
import styles from '../lab.module.css'
import { PhotoDevice } from '../PhotoDevice'
import knob from '../photos/decoder-knob.webp?url'
import decoder from '../photos/decoder.webp?url'
import { DECODER_KNOB, DECODER_SIZE } from '../photos/layouts'

import type { KeyboardEvent, PointerEvent } from 'react'

const HELP =
  'A decoder for the carrier-gate scrambler on channel 13 only. Channels 14 to 16 use other scrambling systems that this box cannot undo. Click the knob to switch it on, or drag it. Turning it further trims the gate timing.'

const WAKE_KEYS: ReadonlySet<string> = new Set([
  'Enter',
  ' ',
  'ArrowRight',
  'ArrowUp',
])

const OFF_POINTER = -65
const ON_POINTER = 58
const OFF_ZONE = -55
const ON_FLOOR = -45
const DRAG_PX = 4

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

const pointerFromTrim = (trimUs: number) =>
  ON_FLOOR +
  ((trimUs + SKEW_LIMIT_US) / (2 * SKEW_LIMIT_US)) * (ON_POINTER - ON_FLOOR)

const trimFromPointer = (degrees: number) =>
  ((degrees - ON_FLOOR) / (ON_POINTER - ON_FLOOR)) * 2 * SKEW_LIMIT_US -
  SKEW_LIMIT_US

const knobStyle = {
  left: `${((DECODER_KNOB.centre.x - DECODER_KNOB.diameter / 2) / DECODER_SIZE.width) * 100}%`,
  top: `${((DECODER_KNOB.centre.y - DECODER_KNOB.diameter / 2) / DECODER_SIZE.height) * 100}%`,
  width: `${(DECODER_KNOB.diameter / DECODER_SIZE.width) * 100}%`,
}

export function CableBox({
  powered,
  trimUs,
  setPowered,
  setTrim,
  toggle,
  idle,
  onWake,
}: {
  powered: boolean
  trimUs: number
  setPowered: (powered: boolean) => void
  setTrim: (us: number) => void
  toggle: () => void
  idle: boolean
  onWake: () => void
}) {
  const grab = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [turning, setTurning] = useState(false)
  const [touched, setTouched] = useState(false)
  const pointer = powered ? pointerFromTrim(trimUs) : OFF_POINTER

  const pointerAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2)
    const dy = e.clientY - (r.top + r.height / 2)
    return clamp((Math.atan2(dx, -dy) * 180) / Math.PI, OFF_POINTER, ON_POINTER)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (idle) {
      if (WAKE_KEYS.has(e.key)) {
        e.preventDefault()
        e.stopPropagation()
        setTouched(true)
        onWake()
      }
      return
    }
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? SKEW_STEP_US
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? -SKEW_STEP_US
          : 0
    if (step !== 0) {
      e.preventDefault()
      e.stopPropagation()
      if (powered) setTrim(trimUs + step)
      else if (step > 0) setPowered(true)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      toggle()
    }
    if (step !== 0 || e.key === 'Enter' || e.key === ' ') setTouched(true)
  }

  return (
    <figure className={styles.decoderFigure} data-idle={idle}>
      <PhotoDevice
        src={decoder}
        size={DECODER_SIZE}
        hotspots={[]}
        className={styles.decoderBox}
        help={HELP}
        helpLabel="What is the decoder?"
      >
        <div
          className={styles.knob}
          data-turning={turning}
          data-touched={touched}
          style={{
            ...knobStyle,
            transform: `rotate(${pointer - DECODER_KNOB.restDegrees}deg)`,
          }}
          role="slider"
          tabIndex={0}
          aria-label="Decoder"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={powered ? 1 : 0}
          aria-valuetext={
            powered ? `On, gate ${trimUs.toFixed(1)} microseconds` : 'Off'
          }
          onKeyDown={onKeyDown}
          onPointerDown={e => {
            setTouched(true)
            if (idle) {
              onWake()
              return
            }
            e.currentTarget.setPointerCapture(e.pointerId)
            grab.current = { x: e.clientX, y: e.clientY, moved: false }
            setTurning(true)
          }}
          onPointerMove={e => {
            const g = grab.current
            if (g !== null) {
              if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > DRAG_PX)
                g.moved = true
              if (g.moved) {
                const p = pointerAt(e)
                if (p < OFF_ZONE) setPowered(false)
                else {
                  setPowered(true)
                  setTrim(trimFromPointer(p))
                }
              }
            }
          }}
          onPointerUp={() => {
            if (grab.current?.moved === false) toggle()
            grab.current = null
            setTurning(false)
          }}
          onPointerCancel={() => {
            grab.current = null
            setTurning(false)
          }}
        >
          <img src={knob} alt="" draggable={false} />
        </div>
      </PhotoDevice>
      <figcaption className={styles.decoderLabel}>
        <b>CH 13 ONLY</b>
        <i>it is trying its best</i>
      </figcaption>
    </figure>
  )
}
