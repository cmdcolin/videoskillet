import { useEffect, useState } from 'react'

import { clamp } from '../../core/math'
import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { wear } from '../looks'
import { CyclePresets } from '../LoopButton'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { usePresetCycle } from '../usePresetCycle'
import { XYPad } from '../XYPad'

import type { Controls } from '../../core/controls'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis, PadPoint } from '../XYPad'

// The deck patches a dropout by playing the last good line, and here its
// detector fires on bright picture. The lower the level, the more of the
// picture it takes for a fault, so the axis runs from the high level down. Below
// about 36 IRE it takes the subject too, and the picture goes to grey.
const PATCHER: PadAxis = {
  key: 'misfireLevelIre',
  low: 'tears a little',
  high: 'tears the most',
  min: 100,
  max: 36,
  step: 1,
}

// The timebase corrector takes the subject's edge for sync, so every line
// slides over to start from the outline.
const CORRECTOR: PadAxis = {
  key: 'relockPull',
  low: 'lines hold',
  high: 'lines slide to the outline',
  min: 0,
  max: 1,
  step: 0.01,
}

// The app's own presets of the same names (src/ui/presets.ts). `home` is where
// the pad starts.
const TEARS: readonly {
  slug: string
  name: string
  home: PadPoint
  patch: Partial<Controls>
}[] = [
  {
    slug: 'outline',
    name: 'torn to the outline',
    home: { x: 60, y: 0.5 },
    patch: {
      misfireMode: 1,
      misfireNoiseIre: 20,
      noiseIre: 4,
      chromaGain: 1.6,
      crtSat: 1.3,
    },
  },
  {
    slug: 'grain',
    name: 'flowing grain',
    home: { x: 46, y: 0.4 },
    patch: { misfireMode: 1, noiseIre: 3, chromaGain: 1.8, crtSat: 1.3 },
  },
  {
    // The deck sits inside a mixer loop that comes back inverted and 24 lines
    // lower on every lap.
    slug: 'paper',
    name: 'torn paper',
    home: { x: 46, y: 0.3 },
    patch: {
      misfireMode: 1,
      cfbMix: 0.9,
      cfbGain: -1.2,
      cfbLines: 24,
      cfbKey: 0.8,
      cfbKeyLevel: 36,
      cfbDelayUs: 0.279,
      cfbGenlock: 1,
      noiseIre: 2,
      agc: 1,
      chromaGain: 1.8,
      crtSat: 1.4,
    },
  },
]

const THROWS: readonly Throw[] = [
  {
    name: 'Tear it all',
    key: 'a',
    peak: { misfireLevelIre: 42, relockPull: 1, misfireWanderUs: 9 },
    frames: 12,
  },
  {
    // The line oscillator runs free, so the picture shreds into slanting bars.
    name: 'Pull the line hold',
    key: 's',
    peak: { hDetuneHz: 600, hHold: 0.02 },
    frames: 16,
  },
  {
    name: 'Roll it',
    key: 'd',
    peak: { vFreqHz: 55, vHold: 0, misfireWanderUs: 8 },
    frames: 16,
  },
  {
    // The deck drops into a mixer loop that comes back inverted and lower.
    name: 'Feed it back',
    key: 'g',
    peak: {
      cfbMix: 0.92,
      cfbGain: -1.1,
      cfbLines: 37,
      cfbDelayUs: 6,
      cfbKey: 0.8,
      cfbKeyLevel: 36,
      cfbGenlock: 1,
    },
    frames: 16,
  },
]

const AT = pointCodec(
  numberCodec(PATCHER.max, PATCHER.min),
  numberCodec(CORRECTOR.min, CORRECTOR.max),
)

const steered = ({ x, y }: PadPoint) => ({ misfireLevelIre: x, relockPull: y })

const onPad = ({ misfireLevelIre, relockPull }: Controls) => ({
  x: clamp(misfireLevelIre, PATCHER.max, PATCHER.min),
  y: clamp(relockPull, CORRECTOR.min, CORRECTOR.max),
})

// A knock shakes the tape against the delay line, so the held lines swing wide.
const knocked = () => ({
  misfireWanderUs: between(8, 12),
  relockPull: between(0.6, 1),
})

export function TornPanel({ engine, onWhack }: StoryProps) {
  useJolt({ engine, onWhack }, knocked)
  const [chosen, setChosen] = useHashState(
    'tear',
    slugCodec(TEARS.map(t => t.slug)),
    0,
  )
  const { patch, home } = TEARS[chosen]!
  const [at, setAt] = useHashState('pad', AT, home, () =>
    onPad(engine.getControls()),
  )
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () => reopened && !holds(engine.getControls(), patch),
  )
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    setChosen(index)
    setAt(TEARS[index]!.home)
    if (lost) engine.applyControls(STORE_AT_REST)
    setLost(false)
    setTake(n => n + 1)
  }
  const cycle = usePresetCycle(() => pick((chosen + 1) % TEARS.length))

  useEffect(() => {
    wear(engine, { patch: { ...patch, ...steered(at) } })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, patch, take])

  useEffect(() => {
    engine.applyControls(steered(at))
  }, [engine, at])

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <ToggleButtonGroup
          label="Preset"
          options={TEARS.map(t => t.name)}
          value={lost ? -1 : chosen}
          onChange={index => {
            cycle.stop()
            pick(index)
          }}
        />
        <CyclePresets cycle={cycle} />
      </div>
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      <XYPad
        label="Tear"
        x={PATCHER}
        y={CORRECTOR}
        at={at}
        home={home}
        onMove={setAt}
      />
      <Throws engine={engine} throws={THROWS} label="Tear" />
    </div>
  )
}
