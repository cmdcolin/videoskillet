import { useEffect, useState } from 'react'

import { useBroadcast } from '../broadcast'
import { ChoiceGroup } from '../ChoiceGroup'
import { readParam, writeParam } from '../hashParams'
import styles from '../lab.module.css'
import {
  BLINKING_ZEBRA,
  COLOUR_IN_THE_DARK,
  HELD_GHOSTS,
  WARM_TORN_SHADOWS,
  wear,
} from '../looks'

import type { Look } from '../looks'
import type { StoryProps } from '../story'

const CARTOONS = 2

const PATCHES = [
  {
    slug: 'scrambler',
    name: 'Scrambler',
    look: BLINKING_ZEBRA,
    says: 'The loop runs over a scrambled channel. Each time the scrambler turns a line negative, the loop carries it four lines up, so the shadows fill with climbing stripes.',
  },
  {
    slug: 'colour',
    name: 'Colour wire',
    look: COLOUR_IN_THE_DARK,
    says: 'Only the colour wire goes round the loop, over the live brightness, so colour piles up lap after lap and drifts across a picture that stays sharp.',
  },
  {
    slug: 'two-loops',
    name: 'Two loops',
    look: WARM_TORN_SHADOWS,
    says: 'A camera filming the monitor sits over a mixer loop that multiplies the shadows by an oscillator, so the shadows tear sideways in rainbow fringes while the lit parts hold still.',
  },
  {
    slug: 'held',
    name: 'Held frame',
    look: HELD_GHOSTS,
    says: 'The frame store grabs a frame every half second and holds it, and the loop lets it back only where the live picture is dark, so anything that moves leaves a ghost.',
  },
]

export const loopFromHash = () => {
  const found = PATCHES.findIndex(p => p.slug === readParam('loop'))
  return found < 0 ? 0 : found
}

const fed = ({ patch }: Look, amount: number) => ({
  cfbMix: (patch.cfbMix ?? 0) * amount,
  fbMix: (patch.fbMix ?? 0) * amount,
})

export function FeedbackPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)
  const [chosen, setChosen] = useState(loopFromHash)
  const [amount, setAmount] = useState(1)
  const patch = PATCHES[chosen]!

  useEffect(() => {
    wear(engine, patch.look)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch])

  useEffect(() => {
    engine.applyControls(fed(patch.look, amount))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, amount])

  return (
    <div className={styles.booth}>
      <ChoiceGroup
        label="Loop"
        options={PATCHES.map(p => p.name)}
        value={chosen}
        onChange={index => {
          writeParam('loop', PATCHES[index]!.slug)
          setChosen(index)
        }}
      />
      <p className={styles.padReading}>{patch.says}</p>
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
