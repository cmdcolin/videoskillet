import { useEffect, useId, useRef, useState } from 'react'

import styles from './lab.module.css'

export function Help({ children }: { children: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onPointer = (e: PointerEvent) => {
      if (!(e.target instanceof Node && wrap.current?.contains(e.target)))
        setOpen(false)
    }
    if (open) {
      window.addEventListener('keydown', onKey)
      window.addEventListener('pointerdown', onPointer)
    }
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  return (
    <span ref={wrap} className={styles.help}>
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
