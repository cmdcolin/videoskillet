import styles from '../lab.module.css'

export function CableBox({
  powered,
  toggle,
  trim,
}: {
  powered: boolean
  toggle: () => void
  trim: (step: number) => void
}) {
  return (
    <div className={styles.cableBox}>
      <span className={styles.deckBrand}>Decoder</span>
      <span className={styles.boxLamp} data-on={powered} aria-hidden="true" />
      <button type="button" aria-pressed={powered} onClick={toggle}>
        {powered ? 'on' : 'off'}
      </button>
      <div className={styles.tracking}>
        <button
          type="button"
          aria-label="Gate earlier"
          onClick={() => trim(-1)}
        >
          −
        </button>
        <span>gate timing</span>
        <button type="button" aria-label="Gate later" onClick={() => trim(1)}>
          +
        </button>
      </div>
    </div>
  )
}
