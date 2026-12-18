import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import {
  FeedContactBends,
  FeedPlugBends,
  ToggleButtonGroup,
} from '../../ui/LabDiagram'
import { dropParam, readParam, writeParam } from '../hashParams'
import { between, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { wobble } from '../looks'
import { Throws } from '../throws'
import { DrawingBench } from './DrawingBench'

import type { Controls, ModSlot } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'

// One set takes both leads, with its colour turned up, its colour killer
// turned all the way down and its horizontal hold off centre.
const SET = { chromaGain: 2.6, hHold: 0.15, noiseIre: 2, killThresh: 0 }

// The half-seated luma pin hangs on the lead's weight, so its springs sag and
// grip again. The further out it sits, the further the contact wanders, from
// inside the edge of lock to well past it, and on the way the set loses the
// line and its colour reference and finds them again. A seated pin holds.
const sagging = ({ aChromaPin }: Controls): ModSlot[] =>
  aChromaPin > 0
    ? [wobble(1, 'aChromaPin', 'walk', 0.6, 0.18 * aChromaPin, [-1, 1])]
    : []

const LEADS = [
  {
    slug: 'svideo',
    name: 'S-video pin',
    says: 'The luma pin is half out of its springs.',
    start: {
      ...DEFAULT_CONTROLS,
      ...SET,
      aChromaPin: 0.55,
    },
    sag: sagging,
    resets: [
      { label: 'lead', keys: ['aChromaPin', 'aSeriesCapMHz'] },
    ] satisfies LabReset[],
    Drawing: FeedPlugBends,
    // The bounce seats the loose pin half the time and pops it out of its
    // springs the other half.
    bounced: ({ aChromaPin }: Controls) => ({
      aChromaPin: Math.random() < 0.5 ? 0 : aChromaPin < 0 ? -1 : 1,
    }),
    // A tug draws the luma pin most of the way out. The sync is too small for
    // the set to lock to, so the picture tears and rolls under the colour.
    throws: [
      {
        name: 'Tug the lead',
        key: 'a',
        peak: { aChromaPin: 0.85 },
        frames: 30,
      },
    ] satisfies Throw[],
  },
  {
    slug: 'rca',
    name: 'RCA plug',
    says: 'The plug hangs half out of the jack on its own weight.',
    start: {
      ...DEFAULT_CONTROLS,
      ...SET,
      aConnector: 0.5,
      aConnectorMode: 0,
    },
    sag: (): ModSlot[] => [],
    resets: [
      { label: 'plug', keys: ['aConnector', 'aConnectorMode'] },
    ] satisfies LabReset[],
    Drawing: FeedContactBends,
    bounced: () => ({ aConnector: between(0.8, 1) }),
    // A tug works the plug loose, so most lines lose contact.
    throws: [
      { name: 'Tug the plug', key: 'a', peak: { aConnector: 1 }, frames: 30 },
    ] satisfies Throw[],
  },
]

export function LoosecablePanel({ engine, onWhack }: StoryProps) {
  const [pick, setPick] = useState(() =>
    Math.max(
      0,
      LEADS.findIndex(l => l.slug === readParam('lead')),
    ),
  )
  const lead = LEADS[pick]!
  useJolt({ engine, onWhack }, lead.bounced)
  // After the bench has put its board down and cleared the bay.
  useEffect(() => {
    engine.setModSlots(lead.sag(engine.getControls()))
  }, [engine, lead])
  return (
    <>
      <ToggleButtonGroup
        label="Lead"
        options={LEADS.map(l => l.name)}
        value={pick}
        onChange={index => {
          writeParam('lead', LEADS[index]!.slug)
          if (index !== pick) dropParam('bench')
          setPick(index)
        }}
      />
      <p className={styles.padReading}>{lead.says}</p>
      <Throws engine={engine} throws={lead.throws} label="Tug" />
      <DrawingBench
        key={lead.name}
        engine={engine}
        name="loosecable"
        start={lead.start}
        resets={lead.resets}
        adapt={controls => {
          engine.setModSlots(lead.sag(controls))
          return controls
        }}
      >
        <lead.Drawing />
      </DrawingBench>
    </>
  )
}
