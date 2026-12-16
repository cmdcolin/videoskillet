import { useEffect, useRef } from 'react'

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

export function DrumKeys({
  drums,
}: {
  drums: ReturnType<typeof useDrumMachine>
}) {
  const lamp = useKickLamp(drums)
  return (
    <div className={styles.row}>
      {TRACKS.map(({ name }, i) => (
        <button
          key={name}
          type="button"
          aria-pressed={drums.playing === i}
          className={
            drums.started ? undefined : i === 0 ? styles.calling : undefined
          }
          onClick={() => drums.toggleTrack(i)}
        >
          {drums.playing === i ? `⏸ ${name}` : `▶ ${name}`}
        </button>
      ))}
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
