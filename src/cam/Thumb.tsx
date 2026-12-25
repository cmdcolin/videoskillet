import { deliver } from '../ui/deliver'
import styles from './cam.module.css'
import { ShareIcon } from './icons'

import type { Shot } from '../ui/deliver'

// The last photo or video, which opens the share sheet. A dot marks a shot
// that has not been saved yet.
export function Thumb(props: { shot: Shot; onSaved: () => void }) {
  const { shot, onSaved } = props
  return (
    <button
      className={styles.thumb}
      title={`save or share ${shot.name}`}
      aria-label={shot.saved ? `share ${shot.name}` : `save ${shot.name}`}
      onClick={() =>
        void deliver(shot).then(sent => {
          if (sent) onSaved()
        })
      }
    >
      {!shot.saved && <span className={styles.thumbUnsaved} />}
      {shot.video ? (
        <video src={`${shot.url}#t=0.1`} muted playsInline preload="metadata" />
      ) : (
        <img src={shot.url} alt="" />
      )}
      <span className={styles.thumbShare}>
        <ShareIcon />
      </span>
    </button>
  )
}
