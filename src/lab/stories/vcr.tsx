import styles from '../lab.module.css'
import { Device, Stepper } from './device'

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
  onTune,
}: {
  transport: Transport
  press: (next: Transport) => void
  nudge: (step: number) => void
  live: boolean
  onTune: () => void
}) {
  return (
    <Device title="VCR" channel={3} live={live} onTune={onTune}>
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
      <Stepper down="Tracking down" up="Tracking up" onStep={nudge}>
        <span>Tracking</span>
      </Stepper>
    </Device>
  )
}
