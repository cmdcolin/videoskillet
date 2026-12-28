import { useEffect, useState } from 'react'

import { Button, clockOf } from '../ui/LabDiagram'
import styles from './lab.module.css'

import type { Clip } from './useClip'

function Seconds({ since }: { since: number }) {
  const [now, setNow] = useState(since)
  useEffect(() => {
    const tick = () => setNow(performance.now())
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [since])
  return clockOf(Math.max(0, Math.floor((now - since) / 1000)))
}

export function ClipButton({
  clip,
  disabled,
}: {
  clip: Clip
  disabled: boolean
}) {
  const { filming, finishing } = clip
  return (
    <button
      type="button"
      className={styles.clipButton}
      data-filming={filming}
      disabled={(disabled && !filming) || finishing}
      onClick={clip.press}
    >
      {filming ? (
        <>
          Stop <Seconds since={clip.since} />
        </>
      ) : finishing ? (
        'Saving…'
      ) : (
        'Save a clip'
      )}
    </button>
  )
}

// The finished clip over the picture, playing round, until it is shared or
// thrown away.
export function ClipCard({ clip }: { clip: Clip }) {
  if (clip.shot === null) return null
  return (
    <div className={styles.clipCard} role="group" aria-label="Your clip">
      <video src={clip.shot.url} autoPlay loop muted playsInline />
      <div className={styles.row}>
        <button type="button" className={styles.clipShare} onClick={clip.share}>
          Share or save
        </button>
        <Button type="button" onClick={clip.discard}>
          Discard
        </Button>
      </div>
    </div>
  )
}
