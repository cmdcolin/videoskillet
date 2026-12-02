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

// The switches low on the picture's right edge: the person key, and the two
// that open a panel.
export function PanelSwitches(props: {
  open: Panel | null
  ghosts: Ghosts
  onToggle: (which: Panel) => void
}) {
  const { open, onToggle, ghosts } = props
  return (
    <div className={cx(styles.switches, styles.right)}>
      <Switch
        on={ghosts.on}
        loading={ghosts.loading}
        label={ghosts.loading ? 'loading' : 'ghosts'}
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
