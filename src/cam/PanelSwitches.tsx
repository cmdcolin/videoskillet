import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { MixIcon, SlidersIcon } from './icons'
import { Switch } from './Switch'

export type Panel = 'tune' | 'mix'

// The switches that open a panel, low on the picture's right edge.
export function PanelSwitches(props: {
  open: Panel | null
  onToggle: (which: Panel) => void
}) {
  const { open, onToggle } = props
  return (
    <div className={cx(styles.switches, styles.right)}>
      <Switch
        on={open === 'tune'}
        label="tune"
        title="the preset's own knobs, the two feedback loops and the colour key"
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
