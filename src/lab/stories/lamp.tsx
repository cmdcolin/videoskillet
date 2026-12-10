import styles from '../lab.module.css'

export function Lamp({
  level,
  turn,
}: {
  level: number
  turn: (step: number) => void
}) {
  return (
    <div className={styles.lamp}>
      <span
        className={styles.bulb}
        style={{ opacity: 0.15 + 0.85 * level }}
        aria-hidden="true"
      />
      <span className={styles.deckBrand}>Lamp</span>
      <div className={styles.tracking}>
        <button
          type="button"
          aria-label="Dim the lamp"
          onClick={() => turn(-1)}
        >
          −
        </button>
        <span>dimmer</span>
        <button
          type="button"
          aria-label="Brighten the lamp"
          onClick={() => turn(1)}
        >
          +
        </button>
      </div>
    </div>
  )
}
