import styles from '../lab.module.css'
import { Stepper } from './stepper'

export function Lamp({
  level,
  turn,
}: {
  level: number
  turn: (step: number) => void
}) {
  return (
    <div className={styles.device}>
      <div className={styles.deviceHead}>
        <h2>Lamp</h2>
        <span>{Math.round(level * 100)}%</span>
      </div>
      <Stepper
        name="Dimmer"
        down="Dim the lamp"
        up="Brighten the lamp"
        onStep={turn}
      />
    </div>
  )
}
