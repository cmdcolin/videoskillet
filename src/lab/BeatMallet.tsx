import { use, useEffect, useEffectEvent } from 'react'

import { DrumsContext, soundToPlay } from './drumMachine'
import styles from './lab.module.css'
import { Extra } from './more'
import { nextKickMs } from './nextKick'
import { useKicked } from './useKicked'

// The button that has the mallet hit the set on every kick of the sound. `live`
// is false while the set or the effect is off.
export function BeatMallet({
  beat,
  live,
  onBeat,
  land,
  rest,
}: {
  beat: boolean
  live: boolean
  onBeat: (beat: boolean) => void
  land: (nextMs: number | null) => void
  rest: () => void
}) {
  const drums = use(DrumsContext)
  const swings = beat && live
  useKicked(swings, () => {
    const place = drums?.place() ?? null
    land(place === null ? null : nextKickMs(place.score, place.bars))
  })
  // A swing under way stops with the sound it was timed to.
  const settle = useEffectEvent(rest)
  const playing = drums?.playing ?? null
  useEffect(() => (swings ? () => settle() : undefined), [swings, playing])

  const button = (
    <button
      type="button"
      className={styles.loopButton}
      aria-pressed={beat}
      data-state={beat ? 'playing' : 'idle'}
      onClick={() => {
        if (!beat && drums?.playing === null)
          drums.toggleTrack(soundToPlay(drums))
        onBeat(!beat)
      }}
    >
      Hit the TV on the beat
    </button>
  )
  // It stays in view while it is on, so the reader can stop it.
  const row = <div>{button}</div>
  return beat ? row : <Extra>{row}</Extra>
}
