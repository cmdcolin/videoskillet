import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { numberCodec, slugCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'

import type { Controls } from '../../core/controls'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'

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
    says: 'A jumper feeds the detail resonator back on itself, and its coil is tuned up near the colour subcarrier, so every edge rings in colour.',
    patch: {
      enhPeakMHz: 3.2,
      enhPeakQ: 0.8,
      enhPeakBoost: 1.3,
      enhDroopUs: 120,
    },
    from: { enhPeakQ: 0.775, enhPeakBoost: 1 },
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
    from: { enhLoopGain: 0.6 },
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

// A screwdriver across the regeneration jumper drives the resonator just past
// unity, so the howl grows along each line without reaching the rails. Its tip
// scrapes across the detail coil's turns and shorts more of them and then
// fewer, so the tuning wanders either side of the colour subcarrier and the
// howl's colour bands change width and turn through the hues while it is held.
const SHORT: Throw = {
  name: 'Short the regeneration',
  key: 'a',
  peak: {
    enhPeakMHz: 3.7,
    enhPeakQ: 0.78,
    enhPeakBoost: 1.3,
    enhScrapeMHz: 0.6,
  },
  frames: 40,
}

const howling = ({ enhPeakQ, enhPeakBoost }: Controls) => ({
  enhPeakMHz: between(0.8, 1.6),
  enhPeakQ: Math.min(enhPeakQ, 0.74),
  enhPeakBoost: Math.max(enhPeakBoost, 1),
})

export function EnhancerPanel({ engine, onWhack }: StoryProps) {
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
      <Throws engine={engine} throws={[SHORT]} label="Short the jumper" />
    </div>
  )
}
