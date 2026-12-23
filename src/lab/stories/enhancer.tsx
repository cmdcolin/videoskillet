import { useEffect } from 'react'

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../../core/controls'
import { clamp, clamp01 } from '../../core/math'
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

// The clamp gate slid off the back porch into the picture, so the black level
// it restores bounces line to line with whatever the gate lands on.
const CLAMP: PadAxis = {
  key: 'enhClampUs',
  low: 'steady black',
  high: 'bouncing black',
  min: 0,
  max: 8,
  step: 0.1,
}

// The ring sits a little under the colour subcarrier, so the set decodes it as
// colour whose hue turns across the line, and the shorted coil wanders the
// tuning so the bands widen and close. Further below the subcarrier the ring is
// fine grey bars, and they cover whatever was built under them. The set's sync
// circuit stays as the reader left it, since a rolling picture built under the
// enhancer goes black on a set whose sync hunts.
const BENDS: readonly Bend[] = [
  {
    slug: 'ringing',
    name: 'ringing',
    patch: {
      noiseIre: 2.5,
      hvSagUs: 9,
      abl: 0.6,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 2,
      crtSat: 1.4,
      enhPeakMHz: 3.5,
      enhPeakQ: 0.77,
      enhPeakBoost: 0.7,
      enhScrapeMHz: 0.3,
    },
    from: { enhPeakQ: 0.74, enhPeakBoost: 0.2 },
    x: {
      key: 'enhPeakMHz',
      low: 'narrow bands',
      high: 'broad bands',
      min: 3.3,
      max: 3.6,
      step: 0.01,
    },
    y: {
      key: 'enhScrapeMHz',
      low: 'still colour',
      high: 'wandering colour',
      min: 0,
      max: 0.6,
      step: 0.01,
    },
  },
  {
    slug: 'sync',
    name: 'sync from picture',
    patch: { enhSync: 1, enhSliceIre: 45 },
    from: { enhSliceIre: 10 },
    x: CLAMP,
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
    patch: { chromaGain: 4, enhLoopGain: 1.02, enhLoopUs: 7, enhDroopUs: 120 },
    from: { enhLoopGain: 0.6 },
    x: {
      key: 'enhLoopUs',
      low: 'fine slabs',
      high: 'broad slabs',
      min: 1,
      max: 25,
      step: 0.1,
    },
    y: CLAMP,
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

const onAxis = (board: Controls, { key, min, max }: PadAxis) =>
  clamp(board[key], min, max)

// How far the fader is up, read off a control it sweeps and the pad does not.
const faultOn = (board: Controls, { patch, from, x, y }: Bend) => {
  const swept = CONTROL_KEYS.find(
    key =>
      key !== x.key &&
      key !== y.key &&
      from[key] !== undefined &&
      from[key] !== patch[key],
  )!
  if (board[swept] === DEFAULT_CONTROLS[swept]) return 0
  const start = from[swept]!
  const amount = clamp01((board[swept] - start) / (patch[swept]! - start))
  return Number(amount.toFixed(4))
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
  const bend = BENDS[chosen]!
  const home = rest(bend)
  const [amount, setAmount] = useHashState('fault', numberCodec(0, 1), 1, () =>
    faultOn(engine.getControls(), bend),
  )
  const [at, setAt] = useHashState('pad', padCodec(bend), home, () =>
    amount === 0
      ? home
      : {
          x: onAxis(engine.getControls(), bend.x),
          y: onAxis(engine.getControls(), bend.y),
        },
  )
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
