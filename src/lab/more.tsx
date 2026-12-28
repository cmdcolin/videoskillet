import { createContext, use } from 'react'

import { Button } from '../ui/LabDiagram'
import styles from './lab.module.css'

import type { ReactNode } from 'react'

// Whether the page shows every control it has. It opens on the presets, up to
// three joysticks and the first few buttons to hold, and one button at the foot
// of the panel brings out the rest. A panel on its own shows everything.
export const MoreContext = createContext(true)

export const useMore = () => use(MoreContext)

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
