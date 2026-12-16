import { useEffect, useState } from 'react'

import { ToggleButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import { DrumKeys } from '../DrumKeys'
import { useDrumMachine } from '../drumMachine'
import { flagCodec, readParam, writeParam } from '../hashParams'
import styles from '../lab.module.css'
import { wear, wobble } from '../looks'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'

import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'

const CARTOONS = 2
const SUPPRESSED_SYNC = 3

const PATCHES: readonly {
  slug: string
  name: string
  says: string
  look: Look
  fix?: { name: string; patch: Look['patch'] }
}[] = [
  {
    slug: 'supply',
    name: 'Power supply',
    says: 'Each kick pulls down the supply that the sound amplifier shares with the scan circuits.',
    look: {
      patch: {
        audioRoll: 5,
        audioTear: 130,
        audioLoad: 2.2,
        hvSagUs: 4,
        audioSagUs: 24,
        hvRing: 0.5,
        vHold: 0.45,
        hHold: 0.3,
        noiseIre: 2,
        chromaGain: 1.6,
        crtSat: 1.3,
      },
    },
    fix: {
      name: 'Regulated',
      patch: {
        audioLoad: 0,
        audioSagUs: 0,
        audioRoll: 0,
        audioTear: 0,
        hvSagUs: 0,
      },
    },
  },
  {
    slug: 'deflection',
    name: 'Deflection',
    says: 'The audio waveform drives the horizontal deflection and the tint, one sample per scan line.',
    look: {
      patch: {
        audioBendUs: 25,
        audioHueDeg: 90,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
    },
  },
  {
    slug: 'subcarrier',
    name: 'Subcarrier',
    says: 'Each kick pulls the colour oscillator off frequency, so the hue runs along every line.',
    look: {
      patch: { chromaGain: 1.8, crtSat: 1.3 },
      mod: [wobble(1, 'scDetuneKHz', 'hit', 1, 0.15, [-200, 200])],
    },
  },
  {
    slug: 'scrambler',
    name: 'Scrambler',
    says: 'An envelope follower turns up a cable scrambler\u2019s sync suppression on each kick.',
    look: {
      patch: {
        chromaGain: 1.6,
        hHold: 0.3,
        scrambleMode: SUPPRESSED_SYNC,
      },
      mod: [wobble(1, 'scramble', 'hit', 1, 0.7, [0, 1])],
    },
  },
]

// Played by hand over the beat. With the burst lost, the colour oscillator runs
// free and the chroma AGC opens up because it has no burst to measure.
const THROWS: readonly Throw[] = [
  {
    name: 'Pull the colour crystal',
    key: 'a',
    peak: { burstLock: 0, scDetuneKHz: 0.08, chromaGain: 3 },
    frames: 80,
  },
  { name: 'Flip the polarity', key: 's', peak: { invert: 1 }, frames: 8 },
]

const patchFromHash = () =>
  Math.max(
    0,
    PATCHES.findIndex(p => p.slug === readParam('patch')),
  )

export function AudioglitchPanel({
  engine,
  showPicture,
  on,
  setSound,
  onWhack,
  onSoundFile,
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture)
  const [chosen, setChosen] = useState(patchFromHash)
  const drums = useDrumMachine(engine, on ? 1 : 0, setSound)
  const [fixed, setFixed] = useHashState('fix', flagCodec, false)
  const patch = PATCHES[chosen]!
  const fix = patch.fix

  useEffect(() => onWhack(drums.thump))
  useEffect(() => onSoundFile(drums.openOwn))

  useEffect(() => {
    const { look } = patch
    wear(
      engine,
      fix && fixed ? { ...look, patch: { ...look.patch, ...fix.patch } } : look,
    )
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, fixed])

  return (
    <div className={styles.booth}>
      <DrumKeys drums={drums} />
      <div className={styles.intoRow}>
        <span className={styles.lineLabel} aria-hidden="true">
          Into
        </span>
        <ToggleButtonGroup
          label="The sound goes into"
          options={PATCHES.map(p => p.name)}
          value={chosen}
          onChange={index => {
            writeParam('patch', PATCHES[index]!.slug)
            setChosen(index)
          }}
        />
        {fix ? (
          <ToggleButton label={fix.name} pressed={fixed} onChange={setFixed} />
        ) : null}
      </div>
      <p className={styles.padReading}>{patch.says}</p>
      <Throws engine={engine} throws={THROWS} />
    </div>
  )
}
