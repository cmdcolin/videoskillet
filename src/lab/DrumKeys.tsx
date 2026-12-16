import { useEffect, useRef } from 'react'

import { ToggleButtonGroup } from '../ui/LabDiagram'
import { OWN, TRACKS } from './drumMachine'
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

const SOUNDS = ['Off', ...TRACKS.map(t => t.name), 'Your file', 'Microphone']
const OFF = 0
const FILE_KEY = OWN + 1

export function DrumKeys({
  drums,
}: {
  drums: ReturnType<typeof useDrumMachine>
}) {
  const lamp = useKickLamp(drums)
  const picker = useRef<HTMLInputElement>(null)
  const { playing } = drums
  const pick = () => picker.current?.click()
  return (
    <div
      className={`${styles.drumKeys} ${drums.started ? '' : styles.calling}`}
      data-calls={drums.chosen + 2}
    >
      <span className={styles.lineLabel} aria-hidden="true">
        Sound
      </span>
      <ToggleButtonGroup
        label="Sound"
        options={SOUNDS}
        value={playing === null ? OFF : playing + 1}
        focusOnly={drums.ownName === '' ? [FILE_KEY] : []}
        onChange={i => {
          if (i === OFF) {
            if (playing !== null) drums.toggleTrack(playing)
          } else if (i === FILE_KEY && drums.ownName === '') pick()
          else if (playing !== i - 1) drums.toggleTrack(i - 1)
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
      {drums.ownName === '' ? null : (
        <button
          type="button"
          className={styles.trackName}
          title="Pick another file"
          onClick={pick}
        >
          {drums.ownName}
        </button>
      )}
      <input
        ref={picker}
        type="file"
        accept="audio/*,video/*"
        hidden
        onChange={e => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file !== undefined) drums.openOwn(file)
        }}
      />
    </div>
  )
}
