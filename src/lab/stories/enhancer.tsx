import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { useBroadcast } from '../broadcast'
import { ChoiceGroup } from '../ChoiceGroup'
import { numberCodec, slugCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { useHashState } from '../useHashState'
import { CARTOONS } from './DrawingPanel'

import type { Controls } from '../../core/controls'
import type { StoryProps } from '../story'

const SET = { chromaGain: 1.4, noiseIre: 1.5 }

const toward = (stock: number, target: number, amount: number) =>
  stock + (target - stock) * amount

const BENDS = [
  {
    slug: 'ringing',
    name: 'Ringing bars',
    says: 'The detail resonator is fed back on itself, so every edge rings for longer. Past 0.75 the ring grows by itself, and the sync pulse at the start of each line sets off bars that build across the picture from the left.',
    bend: (a: number) => ({
      enhPeakMHz: toward(DEFAULT_CONTROLS.enhPeakMHz, 2.2, a),
      enhPeakQ: toward(DEFAULT_CONTROLS.enhPeakQ, 0.78, a),
      enhPeakBoost: toward(DEFAULT_CONTROLS.enhPeakBoost, 1, a),
      enhDroopUs: toward(DEFAULT_CONTROLS.enhDroopUs, 120, a),
    }),
  },
  {
    slug: 'sync',
    name: 'Sync from the picture',
    says: 'The stabilizer half of the box slices the signal for sync and stamps a fresh pulse wherever it finds one. With the slice level bent up into the picture, every dark shape counts as sync, so the box stamps black pulses through the picture and the dark shapes tear off to the right.',
    bend: (a: number) => ({
      enhSync: toward(DEFAULT_CONTROLS.enhSync, 1, a),
      enhSliceIre: toward(DEFAULT_CONTROLS.enhSliceIre, 40, a),
    }),
  },
  {
    slug: 'snapping',
    name: 'Snapping loop',
    says: 'The output is fed back to the input through two stages that each invert, so the feedback is positive. Near 1 the picture snaps to black or white wherever it crosses a threshold and holds until the coupling capacitor lets go.',
    bend: (a: number) => ({
      enhLoopGain: toward(DEFAULT_CONTROLS.enhLoopGain, 0.97, a),
      enhLoopUs: toward(DEFAULT_CONTROLS.enhLoopUs, 7, a),
      enhDroopUs: toward(DEFAULT_CONTROLS.enhDroopUs, 120, a),
    }),
  },
]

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
      ...bend.bend(amount),
    })
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [bend, amount])

  return (
    <div className={styles.booth}>
      <ChoiceGroup
        label="Bend"
        options={BENDS.map(b => b.name)}
        value={chosen}
        onChange={setChosen}
      />
      <p className={styles.padReading}>{bend.says}</p>
      <label className={styles.fader}>
        Fault
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={amount}
          onChange={e => setAmount(Number(e.currentTarget.value))}
        />
      </label>
    </div>
  )
}
