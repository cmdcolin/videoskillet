import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { useBroadcast } from '../broadcast'
import { ChoiceGroup } from '../ChoiceGroup'
import { readParam, writeParam } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import {
  BLINKING_ZEBRA,
  COLOUR_IN_THE_DARK,
  HELD_GHOSTS,
  WARM_TORN_SHADOWS,
  wear,
  wobble,
} from '../looks'
import { XYPad } from '../XYPad'

import type { Controls, ModSlot } from '../../core/controls'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { PadAxis } from '../XYPad'

const CARTOONS = 2

const SHADOW_KEY = { key: 'cfbKeyLevel', step: 1 } as const

interface Hit {
  name: string
  slot: ModSlot
}

const LINES = [-240, 240] as const

const knockTheDelay = (rateHz: number, depth: number): Hit => ({
  name: 'Knock the delay',
  slot: wobble(5, 'cfbLines', 'trig', rateHz, depth, LINES),
})

const PATCHES: readonly {
  slug: string
  name: string
  look: Look
  says: string
  x: PadAxis
  y: PadAxis
  hits: readonly Hit[]
}[] = [
  {
    slug: 'colour',
    name: 'Colour wire',
    look: COLOUR_IN_THE_DARK,
    says: 'Only the colour wire goes round the loop, over the live brightness, so colour piles up lap after lap across a picture that stays sharp. Drag the pad to turn the loop gain up and to send the colour up or down the screen.',
    x: {
      key: 'cfbLines',
      low: 'colour falls',
      high: 'colour climbs',
      min: -6,
      max: 6,
      step: 1,
    },
    y: {
      key: 'cfbGain',
      low: 'unity gain',
      high: 'more gain',
      min: 1,
      max: 1.4,
      step: 0.01,
    },
    hits: [
      knockTheDelay(1.5, 0.04),
      {
        name: 'Slam the gain',
        slot: wobble(6, 'cfbGain', 'trig', 1.5, 0.1, [-3, 3]),
      },
    ],
  },
  {
    slug: 'scrambler',
    name: 'Scrambler',
    look: BLINKING_ZEBRA,
    says: 'The loop runs over a scrambled channel. Each time the scrambler turns a line negative, the loop returns it a few lines further on, so the shadows fill with stripes. Drag the pad to send the stripes up or down and to scramble harder.',
    x: {
      key: 'cfbLines',
      low: 'stripes fall',
      high: 'stripes climb',
      min: -8,
      max: 8,
      step: 1,
    },
    y: {
      key: 'scramble',
      low: 'light scrambling',
      high: 'heavy scrambling',
      min: 0.3,
      max: 0.9,
      step: 0.01,
    },
    hits: [
      knockTheDelay(2.5, 0.02),
      {
        name: 'Smack the set',
        slot: wobble(6, 'hvSagUs', 'trig', 1.5, 0.15, [-100, 100]),
      },
    ],
  },
  {
    slug: 'two-loops',
    name: 'Two loops',
    look: WARM_TORN_SHADOWS,
    says: 'A camera filming the monitor sits over a mixer loop that multiplies the shadows by an oscillator, so the shadows tear sideways in rainbow fringes. Drag the pad to tune the oscillator and to let the loop into more of the picture.',
    x: {
      key: 'cfbCarrierKHz',
      low: 'oscillator flat',
      high: 'oscillator sharp',
      min: -60,
      max: 60,
      step: 1,
    },
    y: {
      ...SHADOW_KEY,
      low: 'deep shadows',
      high: 'into the midtones',
      min: 15,
      max: 45,
    },
    hits: [
      {
        name: 'Bump the camera',
        slot: wobble(5, 'fbRotateDeg', 'ring', 2, 0.02, [-180, 180]),
      },
      {
        name: 'Shove it sideways',
        slot: wobble(6, 'fbShiftX', 'ring', 2, 0.04, [-1, 1]),
      },
    ],
  },
  {
    slug: 'held',
    name: 'Held frame',
    look: HELD_GHOSTS,
    says: 'The frame store grabs a frame and holds it, and the loop lets it back only where the live picture is dark, so anything that moves leaves a ghost. Drag the pad to hold each frame longer and to let the ghosts into brighter parts.',
    x: {
      key: 'cfbHold',
      low: 'short hold',
      high: 'long hold',
      min: 3,
      max: 60,
      step: 1,
    },
    y: {
      ...SHADOW_KEY,
      low: 'shadows only',
      high: 'whole picture',
      min: 30,
      max: 80,
    },
    hits: [
      knockTheDelay(1.5, 0.06),
      {
        name: 'Slip the clock',
        slot: wobble(6, 'cfbClockPct', 'ring', 2, 0.15, [-2, 2]),
      },
    ],
  },
]

const loopFromHash = () => {
  const found = PATCHES.findIndex(p => p.slug === readParam('loop'))
  return found < 0 ? 0 : found
}

const fed = ({ patch }: Look, amount: number) => ({
  cfbMix: (patch.cfbMix ?? 0) * amount,
  fbMix: (patch.fbMix ?? 0) * amount,
})

const rest = ({ look, x, y }: (typeof PATCHES)[number]) => ({
  x: look.patch[x.key] ?? DEFAULT_CONTROLS[x.key],
  y: look.patch[y.key] ?? DEFAULT_CONTROLS[y.key],
})

const withHits = ({ look, hits }: (typeof PATCHES)[number]): Look => ({
  patch: look.patch,
  mod: [...(look.mod ?? []), ...hits.map(hit => hit.slot)],
})

const loopKnockedOpen = ({ fbRotateDeg }: Controls) => ({
  cfbMix: 0,
  fbShiftX: either() * between(0.015, 0.04),
  fbShiftY: between(0.01, 0.03),
  fbRotateDeg: fbRotateDeg + either() * between(1, 2.5),
})

const colourSurge = () => ({
  cfbGain: 1.4,
  cfbLines: either() * between(3, 6),
})

export function FeedbackPanel({
  engine,
  showPicture,
  showPortrait,
  onWhack,
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)
  const [chosen, setChosen] = useState(loopFromHash)
  const [amount, setAmount] = useState(1)
  const patch = PATCHES[chosen]!
  const [at, setAt] = useState(() => rest(patch))
  const home = rest(patch)
  useJolt(
    { engine, onWhack },
    patch.slug === 'colour' ? colourSurge : loopKnockedOpen,
  )

  useEffect(() => {
    wear(engine, withHits(patch))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch])

  useEffect(() => {
    engine.applyControls({
      ...fed(patch.look, amount),
      [patch.x.key]: at.x,
      [patch.y.key]: at.y,
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, amount, at])

  return (
    <div className={styles.booth}>
      <ChoiceGroup
        label="Loop"
        options={PATCHES.map(p => p.name)}
        value={chosen}
        onChange={index => {
          writeParam('loop', PATCHES[index]!.slug)
          setChosen(index)
          setAt(rest(PATCHES[index]!))
        }}
      />
      <p className={styles.padReading}>{patch.says}</p>
      <XYPad
        label={`${patch.name} loop`}
        x={patch.x}
        y={patch.y}
        at={at}
        onMove={setAt}
      />
      <div className={styles.row}>
        <button
          type="button"
          disabled={at.x === home.x && at.y === home.y}
          onClick={() => setAt(home)}
        >
          Reset pad
        </button>
      </div>
      <div className={styles.row} role="group" aria-label="Hit the loop">
        {patch.hits.map(hit => (
          <button
            key={hit.name}
            type="button"
            onClick={() => engine.fireMod(hit.slot.id)}
          >
            {hit.name}
          </button>
        ))}
      </div>
      <label className={styles.fader}>
        Feedback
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
