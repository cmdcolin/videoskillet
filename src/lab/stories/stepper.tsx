import styles from '../lab.module.css'

import type { ReactNode } from 'react'

export function Stepper({
  down,
  up,
  onStep,
  children,
}: {
  down: string
  up: string
  onStep: (step: number) => void
  children: ReactNode
}) {
  return (
    <div className={styles.stepper}>
      {children}
      <button type="button" aria-label={down} onClick={() => onStep(-1)}>
        −
      </button>
      <button type="button" aria-label={up} onClick={() => onStep(1)}>
        +
      </button>
    </div>
  )
}
