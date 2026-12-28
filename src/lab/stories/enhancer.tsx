import { useEffect } from 'react'

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../../core/controls'
import { clamp, clamp01 } from '../../core/math'
import { numberCodec, pointCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { Extra } from '../more'
import { Range } from '../Range'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { Pads, XYPad } from '../XYPad'

import type { Controls } from '../../core/controls'
import type { Codec } from '../hashParams'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const SET = { chromaGain: 1.4, noiseIre: 1.5 }

// Fault 0 is the stock box. Above 0 each fault that is in has its wiring in
// place, and the fader sweeps only the values in `from`, up to the full bend.
// Each fault has a pad of its own, steering two controls the fader leaves alone.
// The three stages are in series in the box, so they run together.
interface Bend {
  slug: string
  name: string
  patch: Partial<Controls>
  from: Partial<Controls>
  x: PadAxis
  y: PadAxis
}

// The ring sits close to the colour subcarrier, so the set decodes it as colour
// whose hue turns across the line. The shorted coil wanders the tuning, so the
// bands widen and close. The sync regenerator's slice level sits up in the
// picture, so the picture mints sync pulses and the set's horizontal hold chases
// them into waves. The loop jumper makes the pair of stages snap between rails.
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
      chromaGain: 2.6,
      crtSat: 1.5,
      enhPeakMHz: 3.45,
      enhPeakQ: 0.8,
      enhPeakBoost: 1,
      enhScrapeMHz: 0.3,
    },
    from: { enhPeakQ: 0.74 },
    x: {
      key: 'enhPeakMHz',
      low: 'broad',
      high: 'fine',
      min: 3.4,
      max: 3.62,
      step: 0.01,
    },
    y: {
      key: 'enhPeakBoost',
      low: 'soft',
      high: 'hard',
      min: 0.8,
      max: 1.6,
      step: 0.01,
    },
  },
  {
    slug: 'sync',
    name: 'sync from picture',
    patch: {
      enhSync: 1,
      enhSliceIre: 40,
      hHold: 0.35,
      syncSlicer: 2,
      hvSagUs: 10,
      hvRing: 0.6,
      abl: 0.6,
      killThresh: 0,
      accLagLines: 30,
      afpcLagLines: 40,
      chromaGain: 2.2,
      crtSat: 1.4,
    },
    from: { enhSync: 0.3 },
    x: {
      key: 'enhSliceIre',
      low: 'slice low',
      high: 'slice high',
      min: 32,
      max: 50,
      step: 0.5,
    },
    y: {
      key: 'hHold',
      low: 'slow',
      high: 'fast',
      min: 0.2,
      max: 0.8,
      step: 0.01,
    },
  },
  {
    slug: 'snapping',
    name: 'snapping',
    patch: {
      chromaGain: 2.5,
      enhLoopGain: 1.02,
      enhLoopUs: 5,
      enhDroopUs: 120,
    },
    from: { enhLoopGain: 0.6 },
    x: {
      key: 'enhLoopUs',
      low: 'fine',
      high: 'broad',
      min: 1,
      max: 9,
      step: 0.1,
    },
    y: {
      key: 'enhDroopUs',
      low: 'short tails',
      high: 'long tails',
      min: 20,
      max: 300,
      step: 1,
    },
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

const rest = ({ patch, x, y }: Bend) => ({
  x: patch[x.key] ?? DEFAULT_CONTROLS[x.key],
  y: patch[y.key] ?? DEFAULT_CONTROLS[y.key],
})

const onAxis = (board: Controls, { key, min, max }: PadAxis) =>
  clamp(board[key], min, max)

// The faults that are in, as `ringing.sync` in the link. `none` is a box with
// all three taken out.
const inCodec: Codec<readonly string[]> = {
  read: text => {
    if (text === 'none') return []
    const asked = text.split('.')
    return asked.every(slug => BENDS.some(b => b.slug === slug))
      ? BENDS.map(b => b.slug).filter(slug => asked.includes(slug))
      : null
  },
  write: slugs => slugs.join('.') || 'none',
}

// How far the fader is up, read off a control it sweeps.
const faultOn = (board: Controls, { patch, from }: Bend) => {
  const swept = CONTROL_KEYS.find(key => from[key] !== undefined)!
  if (board[swept] === DEFAULT_CONTROLS[swept]) return 0
  const start = from[swept]!
  const amount = clamp01((board[swept] - start) / (patch[swept]! - start))
  return Number(amount.toFixed(4))
}

const faultText = (amount: number) =>
  amount === 0 ? 'stock' : `bent ${Math.round(amount * 100)}%`

// One fault's pad position, kept in the link under the fault's name.
function useBendPad(bend: Bend, live: boolean, engine: StoryProps['engine']) {
  const home = rest(bend)
  const [at, setAt] = useHashState(
    bend.slug,
    pointCodec(spanCodec(bend.x), spanCodec(bend.y)),
    home,
    () =>
      live
        ? {
            x: onAxis(engine.getControls(), bend.x),
            y: onAxis(engine.getControls(), bend.y),
          }
        : home,
  )
  return { bend, home, at, setAt }
}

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
    enhPeakQ: 0.8,
    enhPeakBoost: 0.7,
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
  const [on, setOn] = useHashState('bend', inCodec, ['ringing'])
  const first = BENDS.find(b => on.includes(b.slug))
  const [amount, setAmount] = useHashState('fault', numberCodec(0, 1), 1, () =>
    first === undefined ? 1 : faultOn(engine.getControls(), first),
  )
  const live = (b: Bend) => amount > 0 && on.includes(b.slug)
  const [ringing, sync, snapping] = BENDS
  const pads = [
    useBendPad(ringing!, live(ringing!), engine),
    useBendPad(sync!, live(sync!), engine),
    useBendPad(snapping!, live(snapping!), engine),
  ]
  useEffect(() => {
    const board = { ...DEFAULT_CONTROLS, ...SET }
    for (const { bend, at } of pads)
      if (live(bend))
        Object.assign(board, bent(bend, amount), {
          [bend.x.key]: at.x,
          [bend.y.key]: at.y,
        })
    engine.applyControls(board)
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [on, amount, ...pads.map(p => p.at)])

  // Touching a fault's pad puts that fault in, so a grab always shows.
  // With the fader at stock every fault is out, so the one touched comes in
  // alone.
  const putIn = (slug: string) => {
    setOn(now => {
      if (amount === 0) return [slug]
      return now.includes(slug)
        ? now
        : BENDS.map(b => b.slug).filter(s => s === slug || now.includes(s))
    })
    if (amount === 0) setAmount(1)
  }
  const toggle = (slug: string) => {
    if (on.includes(slug) && amount > 0)
      setOn(now => now.filter(s => s !== slug))
    else putIn(slug)
  }

  const shown = on.length === 0 ? 0 : amount
  const turnFault = (to: number) => {
    if (on.length === 0 && to > 0) setOn(['ringing'])
    setAmount(to)
  }

  return (
    <div className={styles.booth}>
      <Pads>
        {pads.map(({ bend, home, at, setAt }, i) => (
          <XYPad
            key={bend.slug}
            title={bend.name}
            leads={i === 0}
            label={`${bend.name} bend`}
            x={bend.x}
            y={bend.y}
            at={at}
            home={home}
            onMove={to => {
              putIn(bend.slug)
              setAt(to)
            }}
            onHome={() => setAt(home)}
          />
        ))}
      </Pads>
      <Throws engine={engine} throws={[SHORT]} label="Short the jumper" />
      <Extra>
        <div className={styles.row} role="group" aria-label="Faults in the box">
          {BENDS.map(b => (
            <button
              key={b.slug}
              type="button"
              className={styles.loopButton}
              aria-pressed={live(b)}
              data-state={live(b) ? 'playing' : 'idle'}
              onClick={() => toggle(b.slug)}
            >
              {b.name}
            </button>
          ))}
        </div>
        <label className={`${styles.fader} ${styles.faultFader}`}>
          Fault
          <Range
            min={0}
            max={1}
            step={0.01}
            value={shown}
            aria-valuetext={faultText(shown)}
            onTurn={turnFault}
          />
          <output className={styles.faultReading}>{faultText(shown)}</output>
        </label>
      </Extra>
    </div>
  )
}
