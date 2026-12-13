import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { useBroadcast } from '../broadcast'
import { ChoiceGroup } from '../ChoiceGroup'
import { DrumKeys } from '../DrumKeys'
import { useDrumMachine } from '../drumMachine'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'

import type { StoryProps } from '../story'

const CARTOONS = 2

const BRIGHT_SAG_US = 7

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  hvRing: 0.6,
  hvSagUs: BRIGHT_SAG_US,
}

const drawn = (volume: number, regulated: boolean) => {
  const pull = regulated ? 0 : volume
  return {
    hvSagUs: regulated ? 0 : BRIGHT_SAG_US,
    audioSagUs: 10 * pull,
    audioLoad: 1.9 * pull,
    audioBendUs: 10 * pull,
  }
}

export function WarblePanel({
  engine,
  showPicture,
  showPortrait,
  on,
  setSound,
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)
  const [volume, setVolume] = useState(0.8)
  const [regulated, setRegulated] = useState(false)
  const drums = useDrumMachine(engine, on ? 1.5 * volume ** 2 : 0, setSound)

  useEffect(() => {
    engine.applyControls({ ...START, ...drawn(0.8, false) })
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  useEffect(() => {
    engine.applyControls(drawn(volume, regulated))
  }, [engine, volume, regulated])

  return (
    <div className={styles.booth}>
      <DrumKeys
        drums={drums}
        cue="Press ▶ Techno with the sound on. Every kick drum bends the picture."
      />
      <ChoiceGroup
        label="Power supply"
        options={['Shared supply', 'Regulated supply']}
        value={regulated ? 1 : 0}
        onChange={v => setRegulated(v === 1)}
      />
      <label>
        Volume
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={e => setVolume(Number(e.currentTarget.value))}
        />
      </label>
    </div>
  )
}
