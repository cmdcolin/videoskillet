import { useEffect, useId, useState } from 'react'

import styles from './lab.module.css'

export function Help({ children }: { children: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <span className={styles.help}>
      <button
        type="button"
        className={styles.helpButton}
        aria-label="What is this?"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(o => !o)}
      >
        ?
      </button>
      {open ? (
        <span id={id} role="note" className={styles.helpTip}>
          {children}
        </span>
      ) : null}
    </span>
  )
}
