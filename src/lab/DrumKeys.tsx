import { TRACKS } from './drumMachine'
import styles from './lab.module.css'

import type { useDrumMachine } from './drumMachine'

export function DrumKeys({
  drums,
  cue,
}: {
  drums: ReturnType<typeof useDrumMachine>
  cue: string
}) {
  return (
    <>
      {drums.started ? null : <p className={styles.cue}>{cue}</p>}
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
        <button type="button" onClick={drums.thump}>
          Bass hit
        </button>
      </div>
    </>
  )
}
