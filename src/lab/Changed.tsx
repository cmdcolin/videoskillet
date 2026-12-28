import { Button } from '../ui/LabDiagram'
import styles from './lab.module.css'

// Shown on a panel that opens over a board its preset is no longer on, as after a
// script changed it.
export function Changed({ onPutBack }: { onPutBack: () => void }) {
  return (
    <p className={styles.stickHint} role="status">
      The set is not as this preset has it.{' '}
      <Button type="button" onClick={onPutBack}>
        Put it back
      </Button>
    </p>
  )
}
