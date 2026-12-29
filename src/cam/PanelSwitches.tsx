import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { GhostsIcon, MixIcon, SlidersIcon } from './icons'
import { Switch } from './Switch'

export type Panel = 'tune' | 'mix'

// A switch for the person key, which cuts whoever the camera sees out of a
// frozen room so they leave copies as they move.
export interface Ghosts {
  on: boolean
  loading: boolean
  disabled: boolean
  onToggle: () => void
}

// The person key and the two switches that open a panel. They sit low on the
// picture's right edge, or in a row over the shutter where the controls have a
// column with room.
export function PanelSwitches(props: {
  open: Panel | null
  inColumn: boolean
  ghosts: Ghosts
  onToggle: (which: Panel) => void
}) {
  const { open, onToggle, ghosts } = props
  return (
    <div
      className={
        props.inColumn
          ? styles.columnSwitches
          : cx(styles.switches, styles.right)
      }
    >
      <Switch
        on={ghosts.on}
        loading={ghosts.loading}
        label={ghosts.loading ? 'loading' : 'copies'}
        title="cut yourself out of a frozen room, leaving copies as you move"
        disabled={ghosts.disabled}
        onClick={ghosts.onToggle}
      >
        <GhostsIcon />
      </Switch>
      <Switch
        on={open === 'tune'}
        label="tune"
        title="the preset's own knobs, the two feedback loops and the key"
        onClick={() => onToggle('tune')}
      >
        <SlidersIcon />
      </Switch>
      <Switch
        on={open === 'mix'}
        label="sources"
        title="what is on A and B, and how the two mix"
        onClick={() => onToggle('mix')}
      >
        <MixIcon />
      </Switch>
    </div>
  )
}
