import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { sliderFor } from './controls'
import { DecoderDiagram } from './DecoderDiagram'
import {
  CopyGuardBends,
  CrossfaderBends,
  DeflectionBends,
  EnhancerBends,
  FeedPlugBends,
  GhostBends,
  LabDrawing,
  MixerLoopBends,
  RecordingBends,
  RfTuningBends,
  SyncBends,
  TrackingBends,
} from './LabDiagram'

import type { Controls } from '../core/controls'
import type { ReactNode } from 'react'

afterEach(cleanup)

interface Case {
  name: string
  drawing: ReactNode
  start?: Partial<Controls>
  handles: string[]
  keys: (keyof Controls)[]
}

const CASES: Case[] = [
  {
    name: 'decoder',
    drawing: <DecoderDiagram />,
    handles: ['chroma bandwidth'],
    keys: ['demodMHz', 'chromaTail', 'lumaMHz', 'lumaPeak'],
  },
  {
    name: 'mixer loop',
    drawing: <MixerLoopBends />,
    start: { cfbMix: 0.6, cfbFilterMHz: 2.6, cfbFilterBoost: 0.5 },
    handles: ['hue turn per lap', 'loop resonance peak'],
    keys: ['cfbGain', 'cfbDelayUs', 'cfbFilterQ', 'cfbFilterBoost'],
  },
  {
    name: 'enhancer',
    drawing: <EnhancerBends />,
    start: { enhPeakMHz: 2.2, enhPeakQ: 0.6, enhPeakBoost: 2 },
    handles: ['detail peak', 'clamp gate', 'regeneration', 'feedback loop'],
    keys: [
      'enhPeakMHz',
      'enhPeakQ',
      'enhPeakBoost',
      'enhClampUs',
      'enhLoopGain',
    ],
  },
  {
    name: 'ghost',
    drawing: <GhostBends />,
    handles: ['ghost echo'],
    keys: ['ghostDelayUs', 'ghostGain'],
  },
  {
    name: 'recording',
    drawing: <RecordingBends />,
    handles: ['FM ceiling', 'luma bandwidth and peaking'],
    keys: ['fmOverdev', 'lumaMHz', 'lumaPeak'],
  },
  {
    name: 'tuning',
    drawing: <RfTuningBends />,
    handles: ['fine tuning'],
    keys: ['rfMistuneMHz'],
  },
  {
    name: 'copy guard',
    drawing: <CopyGuardBends />,
    handles: ['pulse level', 'burst turn'],
    keys: ['macrovision', 'mvStripeDeg'],
  },
  {
    name: 'crossfader',
    drawing: <CrossfaderBends />,
    handles: [
      'crossfader wiper',
      'crossfader wiper rail',
      'hand on the crossfader',
    ],
    keys: ['mixPotPos', 'mixPotHand'],
  },
  {
    name: 'sync',
    drawing: <SyncBends />,
    handles: ['line oscillator', 'field oscillator'],
    keys: ['hDetuneHz', 'vFreqHz', 'hHold', 'vHold'],
  },
  {
    name: 'deflection',
    drawing: <DeflectionBends />,
    handles: ['HV sag', 'beam limiter'],
    keys: ['hvSagUs', 'abl'],
  },
  {
    name: 'tracking',
    drawing: <TrackingBends />,
    handles: ['tracking band'],
    keys: ['trackAmt', 'trackPos'],
  },
  {
    name: 'feed plug',
    drawing: <FeedPlugBends />,
    handles: ['luma pin', 'chroma pin'],
    keys: ['aChromaPin'],
  },
]

describe.each(CASES)(
  'the $name drawing at the ends of its controls',
  ({ drawing, start, handles, keys }) => {
    const ends = keys.flatMap(key =>
      [sliderFor(key).min, sliderFor(key).max].map(value => ({ key, value })),
    )

    test.each(ends)(
      'keeps its handles with $key at $value',
      ({ key, value }) => {
        render(
          <LabDrawing
            name={String(Math.random())}
            start={{ ...DEFAULT_CONTROLS, ...start, [key]: value }}
            onChange={() => {}}
          >
            {drawing}
          </LabDrawing>,
        )
        for (const name of handles) {
          const handle = screen.getByRole('slider', { name })
          const [, , width, height] = handle
            .closest('svg')!
            .getAttribute('viewBox')!
            .split(' ')
            .map(Number)
          const x = Number(handle.getAttribute('cx'))
          const y = Number(handle.getAttribute('cy'))
          expect(x).toBeGreaterThanOrEqual(0)
          expect(x).toBeLessThanOrEqual(width!)
          expect(y).toBeGreaterThanOrEqual(0)
          expect(y).toBeLessThanOrEqual(height!)
        }
      },
    )
  },
)
