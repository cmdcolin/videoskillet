import styles from '../lab.module.css'

import type { Transport } from '../deck'

const KEYS: readonly { transport: Transport; label: string; glyph: string }[] =
  [
    { transport: 'rew', label: 'Rewind', glyph: '◀◀' },
    { transport: 'play', label: 'Play', glyph: '▶' },
    { transport: 'pause', label: 'Pause', glyph: 'II' },
    { transport: 'ff', label: 'Fast forward', glyph: '▶▶' },
  ]

export function Deck({
  transport,
  press,
  nudge,
}: {
  transport: Transport
  press: (next: Transport) => void
  nudge: (step: number) => void
}) {
  return (
    <div className={styles.deck}>
      <div className={styles.deckTop}>
        <span className={styles.deckBrand}>VCR</span>
        <span className={styles.slot} aria-hidden="true" />
        <span className={styles.deckChannel}>CH 3</span>
      </div>
      <div className={styles.deckKeys}>
        {KEYS.map(k => (
          <button
            key={k.transport}
            type="button"
            aria-label={k.label}
            aria-pressed={transport === k.transport}
            onClick={() => press(k.transport)}
          >
            {k.glyph}
          </button>
        ))}
        <div className={styles.tracking}>
          <button
            type="button"
            aria-label="Tracking down"
            onClick={() => nudge(-1)}
          >
            −
          </button>
          <span>tracking</span>
          <button
            type="button"
            aria-label="Tracking up"
            onClick={() => nudge(1)}
          >
            +
          </button>
        </div>
      </div>
    </div>
  )
}
