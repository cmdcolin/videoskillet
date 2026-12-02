import { cx } from '../ui/cx'
import styles from './cam.module.css'

import type { ReactNode } from 'react'

// A round switch on the picture with its name under it. A loading switch
// turns a ring round its icon until what it switched on arrives.
export function Switch(props: {
  on: boolean
  loading?: boolean
  label: string
  title: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      className={styles.switch}
      aria-pressed={props.on}
      title={props.title}
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      <span
        className={cx(
          styles.switchDot,
          props.on && styles.on,
          props.loading === true && styles.loading,
        )}
      >
        {props.children}
      </span>
      <span className={styles.switchLabel}>{props.label}</span>
    </button>
  )
}

// A switch's look for a link off the page.
export function SwitchLink(props: {
  href: string
  label: string
  title: string
  children: ReactNode
}) {
  return (
    <a className={styles.switch} href={props.href} title={props.title}>
      <span className={styles.switchDot}>{props.children}</span>
      <span className={styles.switchLabel}>{props.label}</span>
    </a>
  )
}
