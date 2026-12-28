import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import {
  FeedContactBends,
  FeedPlugBends,
  PatchBench,
  ToggleButtonGroup,
} from '../../ui/LabDiagram'
import { dropParam, readParam, writeParam } from '../hashParams'
import { useJolt } from '../jolt'
import { FILMED, OLD_SET, wobble } from '../looks'
import { Extra } from '../more'
import { Throws } from '../throws'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingBench'

import type { Controls, ModSlot } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

// One old set takes both leads.
const SET = { ...OLD_SET, noiseIre: 2 }

// The set slices sync at a fixed level here and nothing makes up a weak signal,
// so the picture tears and rolls each time the luma pin sags.
const SVIDEO_SET = {
  ...SET,
  syncSlicer: 0,
  hHold: 0.15,
  vHold: 0.3,
  agc: 0,
  abl: 0,
  hvSagUs: 10,
  chromaGain: 2.6,
}

// A lifted shield moves the signal's ground, so the brightness jumps in strips
// and the set's weak supply drags each strip sideways by a different amount.
const RCA_SET = { ...SET, agc: 0.7, hvSagUs: 20 }

// The half-seated luma pin hangs on the lead's weight, so its springs sag and
// grip again. The further out it sits, the further the contact wanders, from
// inside the edge of lock to well past it, and on the way the set loses the
// line and its colour reference and finds them again. A seated pin holds.
const sagging = ({ aChromaPin }: Controls): ModSlot[] =>
  aChromaPin > 0
    ? [wobble(1, 'aChromaPin', 'walk', 0.6, 0.15 * aChromaPin, [-1, 1])]
    : []

// Pulls a pin of the S-video plug: the chroma pin to the left, the luma pin to
// the right, and both seated in the middle.
const PIN: PadAxis = {
  key: 'aChromaPin',
  low: 'colour pin out',
  high: 'picture pin out',
  min: -1,
  max: 1,
  step: 0.01,
}

const PLUG: PadAxis = {
  key: 'aConnector',
  low: 'plug tight',
  high: 'plug loose',
  min: 0,
  max: 1,
  step: 0.01,
}

// How far the set's supply gives under each jump in brightness the bad contact
// makes, which drags the lines sideways.
const SUPPLY: PadAxis = {
  key: 'hvSagUs',
  low: 'supply holds',
  high: 'supply sags',
  min: 0,
  max: 50,
  step: 0.5,
}

const LEADS = [
  {
    slug: 'svideo',
    name: 'S-video pin',
    start: {
      ...DEFAULT_CONTROLS,
      ...SVIDEO_SET,
      aChromaPin: 0.78,
    },
    sag: sagging,
    resets: [
      { label: 'lead', keys: ['aChromaPin', 'aSeriesCapMHz', 'hvSagUs'] },
    ] satisfies LabReset[],
    pull: PIN,
    Drawing: FeedPlugBends,
    // The bounce seats the loose pin half the time and pops it out of its
    // springs the other half.
    bounced: ({ aChromaPin }: Controls) => ({
      aChromaPin: Math.random() < 0.5 ? 0 : aChromaPin < 0 ? -1 : 1,
    }),
    // A tug draws the luma pin most of the way out and pulls the line hold with
    // it. The sync is too small for the set to lock to, so the picture shreds.
    throws: [
      {
        name: 'Tug the lead',
        key: 'a',
        peak: { aChromaPin: 0.97, hDetuneHz: 600, hHold: 0.02 },
        frames: 30,
      },
      {
        name: 'Film the set',
        key: 's',
        peak: FILMED,
        frames: 30,
      },
      {
        name: 'Snow on the line',
        key: 'd',
        peak: { aChromaPin: 0, rfSnow: 0.3, humMod: 0.4 },
        frames: 16,
      },
    ] satisfies Throw[],
  },
  {
    slug: 'rca',
    name: 'RCA plug',
    start: {
      ...DEFAULT_CONTROLS,
      ...RCA_SET,
      aConnector: 0.85,
      aConnectorMode: 1,
    },
    sag: (): ModSlot[] => [],
    resets: [
      { label: 'plug', keys: ['aConnector', 'aConnectorMode', 'hvSagUs'] },
    ] satisfies LabReset[],
    pull: PLUG,
    Drawing: FeedContactBends,
    bounced: () => ({ aConnector: 1, aConnectorMode: 2 }),
    // A tug works the plug loose at both contacts, so most lines lose the signal.
    throws: [
      {
        name: 'Tug the plug',
        key: 'a',
        peak: { aConnector: 1, aConnectorMode: 2 },
        frames: 30,
      },
      {
        name: 'Roll it',
        key: 's',
        peak: { vFreqHz: 55, vHold: 0, aConnector: 1 },
        frames: 30,
      },
      {
        name: 'Film the set',
        key: 'd',
        peak: FILMED,
        frames: 30,
      },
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
        <PatchBench>
          {(patch, board) => (
            <XYPad
              label="Lead"
              x={lead.pull}
              y={SUPPLY}
              at={{ x: board[lead.pull.key], y: board.hvSagUs }}
              home={{ x: lead.start[lead.pull.key], y: lead.start.hvSagUs }}
              onMove={at => patch({ [lead.pull.key]: at.x, hvSagUs: at.y })}
            />
          )}
        </PatchBench>
        <Throws engine={engine} throws={lead.throws} label="Tug" />
        <Extra>
          <lead.Drawing />
        </Extra>
      </DrawingBench>
    </>
  )
}
