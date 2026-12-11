import styles from './Diagram.module.css'

import type { KeyboardEvent, ReactNode } from 'react'

export function Press({
  label,
  pressed,
  onPress,
  children,
}: {
  label: string
  pressed: boolean
  onPress: () => void
  children: ReactNode
}) {
  return (
    <g
      className={styles.pick}
      role="button"
      tabIndex={0}
      aria-pressed={pressed}
      aria-label={label}
      onClick={onPress}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (!e.repeat) onPress()
        }
      }}
    >
      {children}
    </g>
  )
}
