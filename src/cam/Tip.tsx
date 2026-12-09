import styles from './cam.module.css'
import { BulbIcon } from './icons'

import type { ReactNode } from 'react'

// One line of advice over the picture, which a tap puts away for good.
export function Tip(props: { children: ReactNode; onDismiss: () => void }) {
  return (
    <button
      className={styles.tip}
      title="tap to hide this tip"
      onClick={() => props.onDismiss()}
    >
      <BulbIcon />
      <span>{props.children}</span>
    </button>
  )
}
