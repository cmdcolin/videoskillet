import { useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { FeedContactBends, FeedPlugBends } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import { ChoiceGroup } from '../ChoiceGroup'
import { dropParam, readParam, writeParam } from '../hashParams'
import { between, useJolt } from '../jolt'
import { CARTOONS, DrawingBench } from './DrawingPanel'

import type { Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const LEADS = [
  {
    slug: 'svideo',
    name: 'S-video pin',
    start: {
      ...DEFAULT_CONTROLS,
      aChromaPin: 0.5,
      chromaGain: 2.6,
      hHold: 0.15,
      noiseIre: 2,
    },
    resets: [
      { label: 'lead', keys: ['aChromaPin', 'aSeriesCapMHz'] },
    ] satisfies LabReset[],
    Drawing: FeedPlugBends,
    bounced: ({ aChromaPin }: Controls) => ({
      aChromaPin: aChromaPin < 0 ? -1 : 1,
    }),
  },
  {
    slug: 'rca',
    name: 'RCA plug',
    start: { ...DEFAULT_CONTROLS, aConnector: 0.5, aConnectorMode: 0 },
    resets: [
      { label: 'plug', keys: ['aConnector', 'aConnectorMode'] },
    ] satisfies LabReset[],
    Drawing: FeedContactBends,
    bounced: () => ({ aConnector: between(0.8, 1) }),
  },
]

export function LoosecablePanel({ engine, showPicture, onWhack }: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture)
  const [pick, setPick] = useState(() =>
    Math.max(
      0,
      LEADS.findIndex(l => l.slug === readParam('lead')),
    ),
  )
  const lead = LEADS[pick]!
  useJolt({ engine, onWhack }, lead.bounced)
  return (
    <>
      <ChoiceGroup
        label="Lead"
        options={LEADS.map(l => l.name)}
        value={pick}
        onChange={index => {
          writeParam('lead', LEADS[index]!.slug)
          if (index !== pick) dropParam('bench')
          setPick(index)
        }}
      />
      <DrawingBench
        key={lead.name}
        engine={engine}
        name="loosecable"
        start={lead.start}
        resets={lead.resets}
      >
        <lead.Drawing />
      </DrawingBench>
    </>
  )
}
