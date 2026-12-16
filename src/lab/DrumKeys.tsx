import { useEffect, useRef } from 'react'

import { ToggleButtonGroup } from '../ui/LabDiagram'
import { TRACKS } from './drumMachine'
import styles from './lab.module.css'

import type { useDrumMachine } from './drumMachine'

// Lights the Bass hit key with the audio's onset envelope, so every kick shows
// on the page even with the sound muted.
function useKickLamp(drums: ReturnType<typeof useDrumMachine>) {
  const key = useRef<HTMLButtonElement>(null)
  const { wired, kick } = drums
  useEffect(() => {
    if (!wired) return undefined
    let frame = 0
    let shown = -1
    const tick = () => {
      const level = Math.round(kick() * 100) / 100
      if (level !== shown) {
        key.current?.style.setProperty('--kick', `${level}`)
        shown = level
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [wired])
  return key
}

const LOOPS = ['Off', ...TRACKS.map(t => t.name)]

export function DrumKeys({
  drums,
}: {
  drums: ReturnType<typeof useDrumMachine>
}) {
  const lamp = useKickLamp(drums)
  const { playing } = drums
  return (
    <div
      className={`${styles.drumKeys} ${drums.started ? '' : styles.calling}`}
    >
      <ToggleButtonGroup
        label="Drum loop"
        options={LOOPS}
        value={playing === null ? 0 : playing + 1}
        onChange={i => {
          if (i === 0) {
            if (playing !== null) drums.toggleTrack(playing)
          } else if (playing !== i - 1) drums.toggleTrack(i - 1)
        }}
      />
      <button
        ref={lamp}
        type="button"
        className={styles.kickLamp}
        onClick={drums.thump}
      >
        Bass hit
      </button>
    </div>
  )
}
