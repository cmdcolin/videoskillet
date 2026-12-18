import { ToggleButtonGroup } from '../ui/LabDiagram'
import styles from './lab.module.css'
import { clipNames, SHOWS } from './shows'

import type { OwnPicture, PictureFrom } from './ownPicture'
import type { PictureKeys } from './pictureKeys'
import type { Story } from './story'

const OWN: readonly { from: PictureFrom; label: string }[] = [
  { from: 'file', label: 'Your file' },
  { from: 'camera', label: 'Camera' },
]

const STATIONS = SHOWS.map(s => s.name)

// What is on the set: a station or the story's own backdrop, the reader's file,
// or their camera. On a story with a second transmitter the file and the camera
// go to that one, so it gets a row of its own.
export function PictureChoice({
  story,
  own,
  keys,
  station,
  clip,
  loading,
  onStation,
  onClip,
}: {
  story: Story
  own: OwnPicture
  keys: PictureKeys
  station: number
  clip: number
  loading: boolean
  onStation: (station: number) => void
  onClip: (clip: number) => void
}) {
  const { backdrop } = story
  const second = story.ownOnB === true
  const before =
    backdrop !== undefined ? [backdrop] : second ? ['Film'] : STATIONS
  const names = clipNames(SHOWS[station]?.channel ?? SHOWS[0].channel)
  const at = clip % Math.max(names.length, 1)
  const ownAt = OWN.findIndex(o => o.from === own.from)
  const onAir = backdrop === undefined && (second || ownAt < 0)
  return (
    <div className={styles.pictureChoice}>
      {second ? (
        <div className={styles.pictureLine}>
          <span className={styles.lineLabel} aria-hidden="true">
            Station
          </span>
          <ToggleButtonGroup
            label="Station"
            options={STATIONS}
            value={station}
            onChange={onStation}
          />
        </div>
      ) : null}
      <div className={styles.pictureLine}>
        {second ? (
          <span className={styles.lineLabel} aria-hidden="true">
            Pirate
          </span>
        ) : null}
        <ToggleButtonGroup
          label={second ? 'Pirate' : 'Picture'}
          options={[...before, ...OWN.map(o => o.label)]}
          value={
            ownAt >= 0
              ? before.length + ownAt
              : before === STATIONS
                ? station
                : 0
          }
          focusOnly={OWN.map((_, i) => before.length + i)}
          onChange={i => {
            const mine = OWN[i - before.length]
            if (mine !== undefined) keys.press(mine.from)
            else {
              own.station()
              if (before === STATIONS) onStation(i)
            }
          }}
        />
      </div>
      {onAir ? (
        <div className={styles.pictureLine}>
          <span className={styles.lineLabel} aria-hidden="true">
            Clip
          </span>
          <ToggleButtonGroup
            label="Clip"
            options={names.map((n, i) => (loading && i === at ? `${n}…` : n))}
            value={at}
            onChange={onClip}
          />
        </div>
      ) : null}
      {keys.fileInput}
    </div>
  )
}
