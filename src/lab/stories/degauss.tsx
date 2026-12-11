import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'

import type { StoryProps } from '../story'

const CARTOONS = 2
const STAIN = 3
const SETTLED = { crtPurity: 0, vSize: 1, bendUs: 0 }
const COIL_HZ = 4
const DECAY_PER_SECOND = 2.2
const GONE = 0.01

const stained = (x: number) => ({
  ...DEFAULT_CONTROLS,
  crtPurity: STAIN,
  crtPurityX: x,
  crtPurityY: 0.5,
  crtPuritySize: 1.1,
  bendShape: 1,
})

export function DegaussPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)
  const [x, setX] = useState(0.3)
  const [magnetised, setMagnetised] = useState(true)
  const frame = useRef(0)
  const stain = useRef(STAIN)

  useEffect(() => {
    engine.applyControls(stained(x))
    engine.setModSlots([])
    return () => cancelAnimationFrame(frame.current)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine])

  const degauss = () => {
    cancelAnimationFrame(frame.current)
    const start = performance.now()
    const from = stain.current
    const ring = (now: number) => {
      const t = (now - start) / 1000
      const envelope = Math.exp(-DECAY_PER_SECOND * t)
      if (envelope > GONE) {
        engine.applyControls({
          crtPurity: from * envelope * Math.cos(2 * Math.PI * COIL_HZ * t),
          vSize: 1 + 0.04 * envelope * Math.sin(2 * Math.PI * 7 * t),
          bendUs: 10 * envelope * Math.sin(2 * Math.PI * 9 * t),
        })
        stain.current = from * envelope
        frame.current = requestAnimationFrame(ring)
      } else {
        stain.current = 0
        engine.applyControls(SETTLED)
        setMagnetised(false)
      }
    }
    frame.current = requestAnimationFrame(ring)
  }

  const bringSpeaker = () => {
    cancelAnimationFrame(frame.current)
    stain.current = STAIN
    engine.applyControls({ ...stained(x), vSize: 1, bendUs: 0 })
    setMagnetised(true)
  }

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <button type="button" onClick={degauss}>
          ⚡ Degauss
        </button>
        <button type="button" onClick={bringSpeaker} disabled={magnetised}>
          Put the speaker back
        </button>
      </div>
      <label>
        Speaker position
        <input
          type="range"
          min="0.1"
          max="0.9"
          step="0.01"
          value={x}
          disabled={!magnetised}
          onChange={e => {
            const next = Number(e.currentTarget.value)
            setX(next)
            engine.applyControls({ crtPurityX: next })
          }}
        />
      </label>
    </div>
  )
}
