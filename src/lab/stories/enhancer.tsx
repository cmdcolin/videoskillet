import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { XYPad } from '../XYPad'

import type { Controls } from '../../core/controls'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const SET = { chromaGain: 1.4, noiseIre: 1.5 }

// Fault 0 is the stock box. Above 0 the jumper's tuning is in place and the
// fader sweeps only the values in `from`, from there up to the full bend. The
// pad steers two more of the box's controls, ones the fader leaves alone, and
// starts from the values in `patch`.
interface Bend {
  slug: string
  name: string
  patch: Partial<Controls>
  from: Partial<Controls>
  x: PadAxis
  y: PadAxis
}

// The coupling capacitor between the gates. A short time constant sags each
// line back toward blanking, so bright content drags a dark streak behind it.
const DROOP: PadAxis = {
  key: 'enhDroopUs',
  low: 'steady level',
  high: 'dark streaks',
  min: 1000,
  max: 30,
  step: 1,
}

const BENDS: readonly Bend[] = [
  {
    slug: 'ringing',
    name: 'ringing',
    patch: {
      enhPeakMHz: 3.2,
      enhPeakQ: 0.8,
      enhPeakBoost: 1.3,
      enhDroopUs: 120,
    },
    from: { enhPeakQ: 0.775, enhPeakBoost: 1 },
    x: {
      key: 'enhPeakMHz',
      low: 'broad bars',
      high: 'colour fringes',
      min: 1,
      max: 3.6,
      step: 0.05,
    },
    y: DROOP,
  },
  {
    slug: 'sync',
    name: 'sync from picture',
    patch: { enhSync: 1, enhSliceIre: 45 },
    from: { enhSliceIre: 10 },
    x: {
      key: 'enhClampUs',
      low: 'steady black',
      high: 'bouncing black',
      min: 0,
      max: 40,
      step: 0.5,
    },
    y: {
      key: 'enhSync',
      low: 'faint pulses',
      high: 'strong pulses',
      min: 0.2,
      max: 1,
      step: 0.01,
    },
  },
  {
    slug: 'snapping',
    name: 'snapping',
    patch: { enhLoopGain: 1.02, enhLoopUs: 7, enhDroopUs: 120 },
    from: { enhLoopGain: 0.6 },
    x: {
      key: 'enhLoopUs',
      low: 'fine slabs',
      high: 'broad slabs',
      min: 1,
      max: 25,
      step: 0.1,
    },
    y: DROOP,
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

const spanCodec = ({ min, max }: PadAxis) =>
  numberCodec(Math.min(min, max), Math.max(min, max))

const padCodec = ({ x, y }: Bend) => pointCodec(spanCodec(x), spanCodec(y))

const rest = ({ patch, x, y }: Bend) => ({
  x: patch[x.key] ?? DEFAULT_CONTROLS[x.key],
  y: patch[y.key] ?? DEFAULT_CONTROLS[y.key],
})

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
  const home = rest(bend)
  const [at, setAt] = useHashState('pad', padCodec(bend), home)

  useEffect(() => {
    engine.applyControls({
      ...DEFAULT_CONTROLS,
      ...SET,
      ...bent(bend, amount),
      ...(amount === 0 ? {} : { [bend.x.key]: at.x, [bend.y.key]: at.y }),
    })
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [bend, amount, at])

  return (
    <div className={styles.booth}>
      <ToggleButtonGroup
        label="Bend"
        options={BENDS.map(b => b.name)}
        value={chosen}
        onChange={index => {
          setChosen(index)
          setAt(rest(BENDS[index]!))
        }}
      />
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
      <XYPad
        label={`${bend.name} bend`}
        x={bend.x}
        y={bend.y}
        at={at}
        home={home}
        onMove={setAt}
      />
      <Throws engine={engine} throws={[SHORT]} label="Short the jumper" />
    </div>
  )
}
