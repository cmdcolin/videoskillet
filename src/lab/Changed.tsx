import { Button } from '../ui/LabDiagram'
import styles from './lab.module.css'

// Shown on a panel whose preset another experiment has changed on the board.
export function Changed({ onPutBack }: { onPutBack: () => void }) {
  return (
    <p className={styles.stickHint} role="status">
      The set has changed since you left.{' '}
      <Button type="button" onClick={onPutBack}>
        Put it back
      </Button>
    </p>
  )
}
