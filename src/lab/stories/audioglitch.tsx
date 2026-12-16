import { useEffect, useState } from 'react'

import { useBroadcast } from '../broadcast'
import { ChoiceGroup } from '../ChoiceGroup'
import { DrumKeys } from '../DrumKeys'
import { useDrumMachine } from '../drumMachine'
import { flagCodec, readParam, writeParam } from '../hashParams'
import styles from '../lab.module.css'
import { COLOUR_IN_THE_DARK, wear, wobble } from '../looks'
import { useHashState } from '../useHashState'

import type { Look } from '../looks'
import type { StoryProps } from '../story'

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
    says: 'The sound amplifier shares an unregulated supply with the scan circuits, as in a cheap set. Each kick pulls the voltage down, so the picture collapses, rolls and tears on the beat, then springs back.',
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
      name: 'Regulated supply',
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
    says: 'The audio lead drives the horizontal deflection and the tint oscillator, one sample per scan line, so each kick bends the picture along the kick\u2019s waveform and turns the colours with it.',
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
    slug: 'video-in',
    name: 'Video input',
    says: 'The audio lead is plugged into the video input. Each kick adds to the picture, the sync and the burst together, so the frame flashes, goes dark and changes colour, then recovers.',
    look: { patch: { audioIre: 100, chromaGain: 1.6 } },
  },
  {
    slug: 'scrambler',
    name: 'Scrambler',
    says: 'An envelope follower turns a cable scrambler up on every kick. The sync pulses drop out for a moment, so the picture tears and its colours flip, and the set locks again as the kick dies away.',
    look: {
      patch: {
        chromaGain: 1.6,
        hHold: 0.3,
        scrambleMode: SUPPRESSED_SYNC,
      },
      mod: [wobble(1, 'scramble', 'hit', 1, 0.7, [0, 1])],
    },
  },
  {
    slug: 'colour-loop',
    name: 'Colour loop',
    says: 'The envelope follower opens a feedback loop on the colour wire. Each kick lets the last frame’s colour back in, so the colours jump round the wheel on the beat and settle between kicks.',
    look: {
      patch: { ...COLOUR_IN_THE_DARK.patch, cfbMix: 0.3 },
      mod: [
        ...(COLOUR_IN_THE_DARK.mod ?? []),
        wobble(3, 'cfbMix', 'hit', 1, 0.6, [0, 1]),
      ],
    },
  },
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
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture)
  const [chosen, setChosen] = useState(patchFromHash)
  const drums = useDrumMachine(engine, on ? 1 : 0, setSound)
  const [fixed, setFixed] = useHashState('fix', flagCodec, false)
  const patch = PATCHES[chosen]!
  const fix = patch.fix

  useEffect(() => onWhack(drums.thump))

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
      <ChoiceGroup
        label="The sound goes to"
        options={PATCHES.map(p => p.name)}
        value={chosen}
        onChange={index => {
          writeParam('patch', PATCHES[index]!.slug)
          setChosen(index)
        }}
      />
      {fix ? (
        <div className={styles.row}>
          <button
            type="button"
            aria-pressed={fixed}
            onClick={() => setFixed(!fixed)}
          >
            {fix.name}
          </button>
        </div>
      ) : null}
      <p className={styles.padReading}>{patch.says}</p>
    </div>
  )
}
