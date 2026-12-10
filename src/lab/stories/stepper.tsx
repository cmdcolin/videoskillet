import styles from '../lab.module.css'

export function Stepper({
  name,
  down,
  up,
  onStep,
}: {
  name: string
  down: string
  up: string
  onStep: (step: number) => void
}) {
  return (
    <div className={styles.stepper}>
      <span>{name}</span>
      <button type="button" aria-label={down} onClick={() => onStep(-1)}>
        −
      </button>
      <button type="button" aria-label={up} onClick={() => onStep(1)}>
        +
      </button>
    </div>
  )
}
