import styles from './lab.module.css'

import type { Laps } from './laps'

// The laps of a picture on a tape loop, oldest first. Pressing one puts it back
// on the tape.
export function Reel({
  laps: { count, kept },
  onPick,
}: {
  laps: Laps
  onPick: (image: ImageData) => void
}) {
  if (count === 0) return null
  return (
    <div className={styles.reel}>
      <p>Lap {count}</p>
      <div>
        {kept.map(({ lap, image }) => (
          <button
            key={lap}
            type="button"
            aria-label={`Go back to lap ${lap}`}
            onClick={() => onPick(image)}
          >
            <canvas
              width={image.width}
              height={image.height}
              ref={canvas => {
                canvas?.getContext('2d')?.putImageData(image, 0, 0)
              }}
            />
            {lap}
          </button>
        ))}
      </div>
    </div>
  )
}
