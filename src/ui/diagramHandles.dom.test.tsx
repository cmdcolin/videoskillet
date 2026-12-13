import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { sliderFor } from './controls'
import { DecoderDiagram } from './DecoderDiagram'
import {
  ClipLeadsBends,
  FeedPlugBends,
  LabDrawing,
  SyncBends,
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
    name: 'clip leads',
    drawing: <ClipLeadsBends />,
    handles: ['deck A clip', 'deck B clip', 'deck A pot', 'deck B pot'],
    keys: ['aConnector', 'bConnector', 'aPotOhms', 'bPotOhms'],
  },
  {
    name: 'sync',
    drawing: <SyncBends />,
    handles: ['line oscillator', 'field oscillator'],
    keys: ['hDetuneHz', 'vFreqHz', 'hHold', 'vHold'],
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
