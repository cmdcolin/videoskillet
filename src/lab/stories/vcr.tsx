import styles from '../lab.module.css'
import { Stepper } from './stepper'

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
  live,
}: {
  transport: Transport
  press: (next: Transport) => void
  nudge: (step: number) => void
  live: boolean
}) {
  return (
    <div className={styles.device} data-live={live}>
      <div className={styles.deviceHead}>
        <h2>VCR</h2>
        <span>channel 3</span>
      </div>
      <div className={styles.keys}>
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
      </div>
      <Stepper
        name="Tracking"
        down="Tracking down"
        up="Tracking up"
        onStep={nudge}
      />
    </div>
  )
}
