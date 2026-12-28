import styles from './lab.module.css'

import type { SyntheticEvent } from 'react'

// The address is worked out as the link is used, so it carries the board as it
// stands then.
export function ToApp({ appHref }: { appHref: () => string | null }) {
  const follow = (e: SyntheticEvent<HTMLAnchorElement>) => {
    const href = appHref()
    if (href !== null) e.currentTarget.href = href
  }
  return (
    <a
      className={styles.menuLink}
      href="../app/"
      target="_blank"
      rel="noreferrer"
      onPointerDown={follow}
      onFocus={follow}
      onContextMenu={follow}
      onClick={follow}
    >
      <span className={styles.menuWords}>
        <span className={styles.menuGap} />
        Open this in the app
      </span>
    </a>
  )
}
