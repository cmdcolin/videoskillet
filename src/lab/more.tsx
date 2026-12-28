import { Button } from '../ui/LabDiagram'
import styles from './lab.module.css'
import { useMore } from './moreContext'

import type { ReactNode } from 'react'

// Controls the page keeps back. They stay mounted while folded, so what they set
// up holds.
export function Extra({ children }: { children: ReactNode }) {
  return (
    <div className={styles.extra} hidden={!useMore()}>
      {children}
    </div>
  )
}

export function MoreButton({
  more,
  onChange,
}: {
  more: boolean
  onChange: (more: boolean) => void
}) {
  return (
    <Button
      type="button"
      aria-expanded={more}
      // Showing more changes no setting, so an effect that is off stays off.
      data-effect-off
      onClick={() => onChange(!more)}
    >
      {more ? 'Fewer controls' : 'More controls'}
    </Button>
  )
}
