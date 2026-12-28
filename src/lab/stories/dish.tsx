import { useEffect, useState } from 'react'

import { clamp } from '../../core/math'
import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { FILMED, wear, wobble } from '../looks'
import { CyclePresets } from '../LoopButton'
import { holds, useReopened } from '../reopened'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { usePresetCycle } from '../usePresetCycle'
import { XYPad } from '../XYPad'

import type { Controls } from '../../core/controls'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis, PadPoint } from '../XYPad'

const TUNING: PadAxis = {
  key: 'dishOffMHz',
  low: 'eats shadows',
  high: 'eats highlights',
  min: -4.5,
  max: 4.5,
  step: 0.05,
}

const NOISE: PadAxis = {
  key: 'dishSnow',
  low: 'strong satellite',
  high: 'weak satellite',
  min: 0,
  max: 0.9,
  step: 0.01,
}

// While sound is playing, a kick knocks the receiver further off the satellite,
// so more of the bright picture tears out and comes back before the next one.
const KICKED = wobble(1, 'dishOffMHz', 'hit', 1, 0.14, [-4.5, 4.5])

// The set's supply sags under the torn highlights and drags the lines sideways.
const SAGGING_SET = {
  hHold: 0.25,
  hvRing: 0.6,
  hvSagUs: 5,
  abl: 0.6,
  agc: 0.6,
}

// The app's own presets of the same names (src/ui/presets.ts), with the kick on
// each. `home` is where the pad starts.
const LINKS: readonly {
  slug: string
  name: string
  home: PadPoint
  look: Look
}[] = [
  {
    slug: 'mistuned',
    name: 'mistuned dish',
    home: { x: 3.8, y: 0.3 },
    look: { patch: { dishOn: 1, ...SAGGING_SET }, mod: [KICKED] },
  },
  {
    slug: 'drifting',
    name: 'drifting satellite',
    home: { x: -3, y: 0.3 },
    look: {
      patch: { dishOn: 1, ...SAGGING_SET },
      mod: [KICKED, wobble(2, 'dishOffMHz', 'lorenz', 1.2, 0.5, [-4.5, 4.5])],
    },
  },
  {
    // A camera films the set and feeds the satellite, so the holes go round
    // again and fill with colour.
    slug: 'loop',
    name: 'dish in the loop',
    home: { x: 3.8, y: 0.3 },
    look: {
      patch: {
        dishOn: 1,
        ...SAGGING_SET,
        fbMix: 0.75,
        fbGain: 1.05,
        fbZoom: 1.02,
        fbRotateDeg: 3,
      },
      mod: [KICKED],
    },
  },
]

const THROWS: readonly Throw[] = [
  {
    name: 'Knock the dish',
    key: 'a',
    peak: { dishOffMHz: 4.2, dishSnow: 0.15, hvSagUs: 45 },
    frames: 16,
  },
  {
    name: 'Lose the sync',
    key: 's',
    peak: { dishOffMHz: -4.2 },
    frames: 16,
  },
  {
    name: 'Cloud it over',
    key: 'd',
    peak: { dishSnow: 0.9 },
    frames: 16,
  },
  {
    // The receiver is off to the dark side, which leaves the camera enough light
    // to grow stripes from.
    name: 'Film the set',
    key: 'g',
    peak: { ...FILMED, dishOffMHz: -2.4, dishSnow: 0.15 },
    frames: 30,
  },
]

const AT = pointCodec(
  numberCodec(TUNING.min, TUNING.max),
  numberCodec(NOISE.min, NOISE.max),
)

const steered = ({ x, y }: PadPoint) => ({ dishOffMHz: x, dishSnow: y })

const onPad = ({ dishOffMHz, dishSnow }: Controls) => ({
  x: clamp(dishOffMHz, TUNING.min, TUNING.max),
  y: clamp(dishSnow, NOISE.min, NOISE.max),
})

const knocked = () => ({
  dishOffMHz: either() * between(3.6, 4.5),
  dishSnow: 0.8,
})

// At the pace of a beat the full knock flashes too much.
const kicked = () => ({
  dishOffMHz: either() * between(2.2, 2.5),
  dishSnow: 0.4,
})

export function DishPanel({ engine, onWhack }: StoryProps) {
  useJolt({ engine, onWhack }, knocked, undefined, kicked)
  const [chosen, setChosen] = useHashState(
    'dish',
    slugCodec(LINKS.map(l => l.slug)),
    0,
  )
  const { look, home } = LINKS[chosen]!
  const [at, setAt] = useHashState('pad', AT, home, () =>
    onPad(engine.getControls()),
  )
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () => reopened && !holds(engine.getControls(), look.patch),
  )
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    setChosen(index)
    setAt(LINKS[index]!.home)
    setLost(false)
    setTake(n => n + 1)
  }
  const cycle = usePresetCycle(() => pick((chosen + 1) % LINKS.length))

  useEffect(() => {
    wear(engine, { ...look, patch: { ...look.patch, ...steered(at) } })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, look, take])

  useEffect(() => {
    engine.applyControls(steered(at))
  }, [engine, at])

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <ToggleButtonGroup
          label="Preset"
          options={LINKS.map(l => l.name)}
          value={lost ? -1 : chosen}
          onChange={index => {
            cycle.stop()
            pick(index)
          }}
        />
        <CyclePresets cycle={cycle} />
      </div>
      <XYPad
        label="Receiver"
        x={TUNING}
        y={NOISE}
        at={at}
        home={home}
        onMove={setAt}
      />
      <Throws engine={engine} throws={THROWS} label="Dish" />
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
    </div>
  )
}
