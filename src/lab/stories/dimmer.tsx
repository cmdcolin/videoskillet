import { useState } from 'react'

import { DIMMER_LEVELS } from '../interference'
import styles from '../lab.module.css'
import { PhotoDevice } from '../PhotoDevice'
import handle from '../photos/dimmer-handle.webp?url'
import dimmer from '../photos/dimmer.webp?url'
import { DIMMER_HANDLE, DIMMER_PADDLE, DIMMER_SIZE } from '../photos/layouts'

import type { KeyboardEvent, PointerEvent } from 'react'

const HELP =
  'The dimmer for the lamp beside the set. Drag the slider or flip the paddle. A triac dimmer switches on part way through each half-cycle of the mains, so a half-dimmed lamp sprays dark interference over the off-air channels. At full brightness or switched off, the lamp makes none.'

const TRAVEL = DIMMER_HANDLE.topAtOff - DIMMER_HANDLE.topAtFull

const topFor = (level: number) =>
  DIMMER_HANDLE.topAtFull + (1 - level / DIMMER_LEVELS) * TRAVEL

const handleStyle = (level: number) => ({
  left: `${(DIMMER_HANDLE.left / DIMMER_SIZE.width) * 100}%`,
  top: `${(topFor(level) / DIMMER_SIZE.height) * 100}%`,
  width: `${(DIMMER_HANDLE.width / DIMMER_SIZE.width) * 100}%`,
})

const paddleStyle = {
  left: `${(DIMMER_PADDLE[0] / DIMMER_SIZE.width) * 100}%`,
  top: `${(DIMMER_PADDLE[1] / DIMMER_SIZE.height) * 100}%`,
  width: `${((DIMMER_PADDLE[2] - DIMMER_PADDLE[0]) / DIMMER_SIZE.width) * 100}%`,
  height: `${((DIMMER_PADDLE[3] - DIMMER_PADDLE[1]) / DIMMER_SIZE.height) * 100}%`,
}

export function Dimmer({
  level,
  lit,
  setLevel,
  toggle,
}: {
  level: number
  lit: boolean
  setLevel: (level: number) => void
  toggle: () => void
}) {
  const [held, setHeld] = useState(false)
  const [touched, setTouched] = useState(false)

  const levelAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.parentElement?.getBoundingClientRect()
    return r === undefined
      ? level
      : (1 -
          (((e.clientY - r.top) / r.height) * DIMMER_SIZE.height -
            DIMMER_HANDLE.height / 2 -
            DIMMER_HANDLE.topAtFull) /
            TRAVEL) *
          DIMMER_LEVELS
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowUp' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
          ? -1
          : 0
    if (step !== 0) {
      e.preventDefault()
      e.stopPropagation()
      setTouched(true)
      setLevel(level + step)
    }
  }

  return (
    <PhotoDevice
      src={dimmer}
      size={DIMMER_SIZE}
      hotspots={[]}
      className={styles.dimmerBox}
      help={HELP}
      helpLabel="What is the dimmer?"
    >
      <div
        className={styles.slide}
        data-held={held}
        data-touched={touched}
        style={handleStyle(level)}
        role="slider"
        tabIndex={0}
        aria-label="Lamp dimmer"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={DIMMER_LEVELS}
        aria-valuenow={level}
        onKeyDown={onKeyDown}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setHeld(true)
          setTouched(true)
          setLevel(levelAt(e))
        }}
        onPointerMove={e => {
          if (held) setLevel(levelAt(e))
        }}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
      >
        <img src={handle} alt="" draggable={false} />
      </div>
      <button
        type="button"
        className={styles.paddle}
        style={paddleStyle}
        aria-label="Lamp switch"
        aria-pressed={lit}
        title="Lamp switch"
        onClick={toggle}
      />
    </PhotoDevice>
  )
}
