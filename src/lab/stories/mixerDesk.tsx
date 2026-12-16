import { useState } from 'react'

import styles from '../lab.module.css'
import { PhotoDevice } from '../PhotoDevice'
import {
  MIXER_GAIN_DOT,
  MIXER_GAIN_KNOB,
  MIXER_SIZE,
  MIXER_TBAR,
} from '../photos/layouts'
import arm from '../photos/mixer-arm.webp?url'
import dot from '../photos/mixer-dot.webp?url'
import handle from '../photos/mixer-handle.webp?url'
import mixer from '../photos/mixer.webp?url'

import type { KeyboardEvent, PointerEvent } from 'react'

const HELP =
  'The vision mixer the loop is patched through. The T-bar sets how much of the last frame goes back in, and the GAIN knob sets the level of the return. Slamming the gain swings the knob over and lets it fall back.'

const UNITY_GAIN = 1
const DEGREES_PER_GAIN = 150
const MOST_DEGREES = 150

const pct = (value: number, whole: number) => `${(value / whole) * 100}%`

const dropFor = (amount: number) => (1 - amount) * MIXER_TBAR.travel

const handleStyle = (drop: number) => ({
  left: pct(MIXER_TBAR.handle.left, MIXER_SIZE.width),
  top: pct(MIXER_TBAR.handle.top + drop, MIXER_SIZE.height),
  width: pct(MIXER_TBAR.handle.width, MIXER_SIZE.width),
  height: pct(MIXER_TBAR.handle.height, MIXER_SIZE.height),
})

const armStyle = (drop: number) => ({
  left: pct(MIXER_TBAR.arm.left, MIXER_SIZE.width),
  top: pct(MIXER_TBAR.arm.top + drop, MIXER_SIZE.height),
  width: pct(MIXER_TBAR.arm.width, MIXER_SIZE.width),
  height: pct(
    MIXER_TBAR.arm.foot - MIXER_TBAR.arm.top - drop,
    MIXER_SIZE.height,
  ),
})

const dotStyle = (gain: number) => {
  const turn =
    (Math.min(
      Math.max((gain - UNITY_GAIN) * DEGREES_PER_GAIN, -MOST_DEGREES),
      MOST_DEGREES,
    ) *
      Math.PI) /
    180
  const { centre, radius, squash, size } = MIXER_GAIN_DOT
  const x = centre.x + radius * Math.sin(turn) - size / 2
  const y = centre.y - radius * squash * Math.cos(turn) - size / 2
  return {
    left: pct(x, MIXER_SIZE.width),
    top: pct(y, MIXER_SIZE.height),
    width: pct(size, MIXER_SIZE.width),
    height: pct(size, MIXER_SIZE.height),
  }
}

const KEY_STEP = 0.05

export function MixerDesk({
  amount,
  setAmount,
  gain,
  onSlam,
}: {
  amount: number
  setAmount: (amount: number) => void
  gain: number
  onSlam: (() => void) | undefined
}) {
  const [held, setHeld] = useState(false)
  const [slammed, setSlammed] = useState(false)
  const drop = dropFor(amount)
  const settle = (next: number) =>
    setAmount(Math.round(Math.min(Math.max(next, 0), 1) * 100) / 100)

  const amountAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.parentElement?.getBoundingClientRect()
    return r === undefined
      ? amount
      : 1 -
          (((e.clientY - r.top) / r.height) * MIXER_SIZE.height -
            MIXER_TBAR.handle.top -
            MIXER_TBAR.handle.height / 2) /
            MIXER_TBAR.travel
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowUp' || e.key === 'ArrowRight'
        ? KEY_STEP
        : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
          ? -KEY_STEP
          : 0
    if (step !== 0) {
      e.preventDefault()
      e.stopPropagation()
      settle(amount + step)
    }
  }

  return (
    <PhotoDevice
      src={mixer}
      size={MIXER_SIZE}
      hotspots={
        onSlam === undefined
          ? []
          : [
              {
                label: 'Slam the GAIN knob',
                box: MIXER_GAIN_KNOB,
                touched: slammed,
                onPress: () => {
                  setSlammed(true)
                  onSlam()
                },
              },
            ]
      }
      className={styles.mixerBox}
      help={HELP}
      helpLabel="What is the vision mixer?"
    >
      <img
        className={styles.mixerPart}
        style={dotStyle(gain)}
        src={dot}
        alt=""
        draggable={false}
      />
      <img
        className={styles.mixerPart}
        style={armStyle(drop)}
        src={arm}
        alt=""
        draggable={false}
      />
      <div
        className={styles.tBar}
        data-held={held}
        style={handleStyle(drop)}
        role="slider"
        tabIndex={0}
        aria-label="Feedback"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={amount}
        onKeyDown={onKeyDown}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setHeld(true)
          settle(amountAt(e))
        }}
        onPointerMove={e => {
          if (held) settle(amountAt(e))
        }}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
      >
        <img src={handle} alt="" draggable={false} />
      </div>
    </PhotoDevice>
  )
}
