import styles from '../lab.module.css'
import { Stepper } from './stepper'

export function CableBox({
  powered,
  toggle,
  trim,
  live,
}: {
  powered: boolean
  toggle: () => void
  trim: (step: number) => void
  live: boolean
}) {
  return (
    <div className={styles.device} data-live={live}>
      <div className={styles.deviceHead}>
        <h2>Decoder box</h2>
        <span>channel 13</span>
      </div>
      <button type="button" aria-pressed={powered} onClick={toggle}>
        {powered ? 'On' : 'Off'}
      </button>
      <Stepper
        name="Gate timing"
        down="Gate earlier"
        up="Gate later"
        onStep={trim}
      />
    </div>
  )
}
