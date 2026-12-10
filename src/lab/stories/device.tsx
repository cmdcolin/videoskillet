import styles from '../lab.module.css'

import type { ReactNode } from 'react'

export function Device({
  title,
  channel,
  live,
  onTune,
  children,
}: {
  title: string
  channel: number
  live: boolean
  onTune: () => void
  children: ReactNode
}) {
  return (
    <div className={styles.device} data-live={live}>
      <div className={styles.deviceHead}>
        <h2>{title}</h2>
        <button type="button" aria-pressed={live} onClick={onTune}>
          Ch {channel}
        </button>
      </div>
      {children}
    </div>
  )
}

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
