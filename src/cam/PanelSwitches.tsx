import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { LoopIcon, MixIcon, SlidersIcon } from './icons'
import { Switch } from './Switch'

export type Panel = 'tune' | 'mix'
export type PanelSwitch = Panel | 'loops'

// The switches that open a panel, low on the picture's right edge. Tune and
// feedback open the same sheet, on the look's knobs and on a loop's.
export function PanelSwitches(props: {
  open: PanelSwitch | null
  onToggle: (which: PanelSwitch) => void
}) {
  const { open, onToggle } = props
  return (
    <div className={cx(styles.switches, styles.right)}>
      <Switch
        on={open === 'tune'}
        label="tune"
        title="the look's own knobs"
        onClick={() => onToggle('tune')}
      >
        <SlidersIcon />
      </Switch>
      <Switch
        on={open === 'loops'}
        label="feedback"
        title="every knob on the camera loop and the mixer loop, and the colour key"
        onClick={() => onToggle('loops')}
      >
        <LoopIcon />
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
