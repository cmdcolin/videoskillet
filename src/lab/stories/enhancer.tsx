import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import { numberCodec, slugCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { useHashState } from '../useHashState'
import { CARTOONS } from './DrawingPanel'

import type { Controls } from '../../core/controls'
import type { StoryProps } from '../story'

const SET = { chromaGain: 1.4, noiseIre: 1.5 }

// Fault 0 is the stock box. Above 0 the jumper's tuning is in place and the
// fader sweeps only the values in `from`, from there up to the full bend.
interface Bend {
  slug: string
  name: string
  says: string
  patch: Partial<Controls>
  from: Partial<Controls>
}

const BENDS: readonly Bend[] = [
  {
    slug: 'ringing',
    name: 'Ringing',
    says: 'A jumper feeds the detail resonator back on itself, so every edge rings.',
    patch: {
      enhPeakMHz: 2.2,
      enhPeakQ: 0.78,
      enhPeakBoost: 1,
      enhDroopUs: 120,
    },
    from: { enhPeakQ: 0.74, enhPeakBoost: 0.4 },
  },
  {
    slug: 'sync',
    name: 'Sync from picture',
    says: 'The sync slicer is bent up into the picture, so every dark shape counts as sync.',
    patch: { enhSync: 1, enhSliceIre: 45 },
    from: { enhSliceIre: 10 },
  },
  {
    slug: 'snapping',
    name: 'Snapping',
    says: 'Positive feedback from the output snaps the picture to black or white.',
    patch: { enhLoopGain: 1.02, enhLoopUs: 7, enhDroopUs: 120 },
    from: { enhLoopGain: 0.85 },
  },
]

const bent = ({ patch, from }: Bend, amount: number): Partial<Controls> => {
  if (amount === 0) return {}
  const starts = new Map(Object.entries(from))
  return Object.fromEntries(
    Object.entries(patch).map(([key, end]) => {
      const start = starts.get(key) ?? end
      return [key, start + (end - start) * amount]
    }),
  )
}

const faultText = (amount: number) =>
  amount === 0 ? 'stock' : `bent ${Math.round(amount * 100)}%`

const howling = ({ enhPeakQ, enhPeakBoost }: Controls) => ({
  enhPeakMHz: between(0.8, 1.6),
  enhPeakQ: Math.min(enhPeakQ, 0.74),
  enhPeakBoost: Math.max(enhPeakBoost, 1),
})

export function EnhancerPanel({ engine, showPicture, onWhack }: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture)
  useJolt({ engine, onWhack }, howling)
  const [chosen, setChosen] = useHashState(
    'bend',
    slugCodec(BENDS.map(b => b.slug)),
    0,
  )
  const [amount, setAmount] = useHashState('fault', numberCodec(0, 1), 1)
  const bend = BENDS[chosen]!

  useEffect(() => {
    engine.applyControls({
      ...DEFAULT_CONTROLS,
      ...SET,
      ...bent(bend, amount),
    })
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [bend, amount])

  return (
    <div className={styles.booth}>
      <ToggleButtonGroup
        label="Bend"
        options={BENDS.map(b => b.name)}
        value={chosen}
        onChange={setChosen}
      />
      <p className={`${styles.padReading} ${styles.bendReading}`}>
        {bend.says}
      </p>
      <label className={`${styles.fader} ${styles.faultFader}`}>
        Fault
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={amount}
          aria-valuetext={faultText(amount)}
          onChange={e => setAmount(Number(e.currentTarget.value))}
        />
        <output className={styles.faultReading}>{faultText(amount)}</output>
      </label>
    </div>
  )
}
