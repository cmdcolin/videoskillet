import { cx } from '../ui/cx'
import styles from './cam.module.css'

import type { ReactNode } from 'react'

// A switch on the picture: one box holding an icon over its name. A loading
// switch turns a ring in place of the icon until what it switched on arrives.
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
      className={cx(styles.switch, props.on && styles.on)}
      aria-pressed={props.on}
      title={props.title}
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      {props.loading === true ? (
        <span className={styles.loading} />
      ) : (
        props.children
      )}
      {props.label}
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
      {props.children}
      {props.label}
    </a>
  )
}
