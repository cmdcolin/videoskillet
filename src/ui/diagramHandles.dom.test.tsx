import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { BypassContext } from './bypass'
import { sliderFor } from './controls'
import { DecoderDiagram } from './DecoderDiagram'
import { DeflectionDiagram } from './DeflectionDiagram'
import styles from './Diagram.module.css'
import { EnhancerDiagram } from './EnhancerDiagram'
import {
  ClipLeadsBends,
  FeedPlugBends,
  LabDrawing,
  SyncBends,
} from './LabDiagram'
import { LeakDiagram } from './LeakDiagram'
import { MixerLoopDiagram } from './MixerLoopDiagram'

import type { Controls } from '../core/controls'
import type { ReactNode } from 'react'

afterEach(cleanup)

vi.mock('./ControlSlider', () => ({ ControlSlider: () => null }))

interface Case {
  name: string
  drawing: ReactNode
  start?: Partial<Controls>
  opens?: string
  handles: string[]
  keys: (keyof Controls)[]
}

type Arrow = 'ArrowRight' | 'ArrowLeft' | 'ArrowUp' | 'ArrowDown'

interface PanelCase extends Case {
  label: string
  nudges: [handle: string, arrow: Arrow, key: keyof Controls, way: 1 | -1][]
  limits: [handle: string, arrow: Arrow, key: keyof Controls, at: number][]
}

const inPanel = (drawing: ReactNode) => (
  <BypassContext value={null}>{drawing}</BypassContext>
)

function mount(
  drawing: ReactNode,
  start: Partial<Controls> = {},
  opens?: string,
) {
  const writes: Controls[] = []
  render(
    <LabDrawing
      name={String(Math.random())}
      start={{ ...DEFAULT_CONTROLS, ...start }}
      onChange={c => writes.push(c)}
    >
      {drawing}
    </LabDrawing>,
  )
  if (opens !== undefined)
    fireEvent.click(screen.getByRole('button', { name: `${opens} controls` }))
  return () => writes.at(-1)
}

const ENHANCER_START = { enhPeakMHz: 2.2, enhPeakQ: 0.6, enhPeakBoost: 2 }

const PANEL_CASES: PanelCase[] = [
  {
    name: 'deflection',
    label: 'receiver deflection',
    drawing: inPanel(<DeflectionDiagram />),
    handles: ['HV sag', 'beam limiter'],
    keys: ['hvSagUs', 'abl'],
    nudges: [
      ['HV sag', 'ArrowRight', 'hvSagUs', 1],
      ['HV sag', 'ArrowLeft', 'hvSagUs', -1],
      ['beam limiter', 'ArrowRight', 'abl', 1],
    ],
    limits: [
      ['HV sag', 'ArrowLeft', 'hvSagUs', -30],
      ['HV sag', 'ArrowRight', 'hvSagUs', 30],
      ['beam limiter', 'ArrowRight', 'abl', 1],
      ['beam limiter', 'ArrowLeft', 'abl', 0],
    ],
  },
  {
    name: 'enhancer',
    label: 'bent video enhancer',
    drawing: inPanel(<EnhancerDiagram />),
    start: ENHANCER_START,
    handles: ['detail peak', 'regeneration', 'clamp gate', 'feedback loop'],
    keys: [
      'enhPeakMHz',
      'enhPeakQ',
      'enhPeakBoost',
      'enhClampUs',
      'enhLoopGain',
    ],
    nudges: [
      ['detail peak', 'ArrowRight', 'enhPeakMHz', 1],
      ['detail peak', 'ArrowUp', 'enhPeakBoost', 1],
      ['detail peak', 'ArrowDown', 'enhPeakBoost', -1],
      ['regeneration', 'ArrowRight', 'enhPeakQ', 1],
      ['clamp gate', 'ArrowRight', 'enhClampUs', 1],
      ['clamp gate', 'ArrowLeft', 'enhClampUs', -1],
      ['feedback loop', 'ArrowRight', 'enhLoopGain', 1],
    ],
    limits: [
      ['detail peak', 'ArrowRight', 'enhPeakMHz', 5],
      ['regeneration', 'ArrowRight', 'enhPeakQ', 1],
      ['feedback loop', 'ArrowRight', 'enhLoopGain', 1.5],
      ['feedback loop', 'ArrowLeft', 'enhLoopGain', 0],
    ],
  },
  {
    name: 'ghosting and leakage',
    label: 'ghosting and leakage',
    drawing: inPanel(<LeakDiagram />),
    handles: ['ghost echo'],
    keys: ['ghostDelayUs', 'ghostGain'],
    nudges: [
      ['ghost echo', 'ArrowRight', 'ghostDelayUs', 1],
      ['ghost echo', 'ArrowUp', 'ghostGain', 1],
      ['ghost echo', 'ArrowDown', 'ghostGain', -1],
    ],
    limits: [
      ['ghost echo', 'ArrowRight', 'ghostDelayUs', 50],
      ['ghost echo', 'ArrowUp', 'ghostGain', 1.4],
      ['ghost echo', 'ArrowDown', 'ghostGain', -0.6],
    ],
  },
  {
    name: 'mixer loop',
    label: 'mixer feedback loop',
    drawing: inPanel(<MixerLoopDiagram />),
    start: { cfbMix: 0.6, cfbFilterMHz: 2.6, cfbFilterBoost: 0.5 },
    opens: 'store',
    handles: ['hue turn per lap', 'loop resonance peak'],
    keys: ['cfbGain', 'cfbDelayUs', 'cfbFilterQ', 'cfbFilterBoost'],
    nudges: [
      ['hue turn per lap', 'ArrowRight', 'cfbDelayUs', 1],
      ['loop resonance peak', 'ArrowRight', 'cfbFilterMHz', 1],
      ['loop resonance peak', 'ArrowLeft', 'cfbFilterMHz', -1],
      ['loop resonance peak', 'ArrowUp', 'cfbFilterBoost', 1],
      ['loop resonance peak', 'ArrowDown', 'cfbFilterBoost', -1],
    ],
    limits: [
      ['loop resonance peak', 'ArrowRight', 'cfbFilterMHz', 5],
      ['loop resonance peak', 'ArrowDown', 'cfbFilterBoost', 0],
    ],
  },
]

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
  ...PANEL_CASES,
]

describe.each(CASES)(
  'the $name drawing at the ends of its controls',
  ({ drawing, start, opens, handles, keys }) => {
    const ends = keys.flatMap(key =>
      [sliderFor(key).min, sliderFor(key).max].map(value => ({ key, value })),
    )

    test.each(ends)(
      'keeps its handles with $key at $value',
      ({ key, value }) => {
        mount(drawing, { ...start, [key]: value }, opens)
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

describe.each(PANEL_CASES)(
  'the $name drawing in the panel',
  ({ drawing, start, opens, label, handles, nudges, limits }) => {
    const byName = (a: string, b: string) => a.localeCompare(b)

    test('labels every handle on its plots', () => {
      mount(drawing, start, opens)
      const named = within(screen.getByRole('group', { name: label }))
        .getAllByRole('slider')
        .map(handle => handle.getAttribute('aria-label') ?? '')
      expect(named.toSorted(byName)).toEqual(handles.toSorted(byName))
    })

    test.each(nudges)(
      'moves %s with %s, taking %s the %i way',
      (handle, arrow, key, way) => {
        const before = { ...DEFAULT_CONTROLS, ...start }[key]
        const last = mount(drawing, start, opens)
        fireEvent.keyDown(screen.getByRole('slider', { name: handle }), {
          key: arrow,
        })
        expect(Math.sign((last()?.[key] ?? before) - before)).toBe(way)
      },
    )

    test.each(limits)(
      'stops %s at the end of its range on %s, holding %s at %d',
      (handle, arrow, key, at) => {
        const last = mount(drawing, { ...start, [key]: at }, opens)
        const slider = () => screen.getByRole('slider', { name: handle })
        fireEvent.keyDown(slider(), { key: arrow })
        fireEvent.keyDown(slider(), { key: arrow })
        expect(last()?.[key]).toBeCloseTo(at)
      },
    )
  },
)

test('holds the clamp gate at the end of the line it is drawn on', () => {
  const last = mount(inPanel(<EnhancerDiagram />), {
    ...ENHANCER_START,
    enhClampUs: sliderFor('enhClampUs').max,
  })
  const gate = () => screen.getByRole('slider', { name: 'clamp gate' })
  const end = gate().getAttribute('cx')
  fireEvent.keyDown(gate(), { key: 'ArrowRight' })
  const first = last()?.enhClampUs
  fireEvent.keyDown(gate(), { key: 'ArrowRight' })
  expect(last()?.enhClampUs).toBe(first)
  expect(gate().getAttribute('cx')).toBe(end)
})

test.each(['deck A clip', 'deck B clip', 'deck A pot', 'deck B pot'])(
  'redraws the bus sum when %s moves',
  name => {
    mount(<ClipLeadsBends />)
    const trace = () =>
      screen
        .getByRole('group', { name: 'alligator leads' })
        .querySelector(`.${styles.curve}`)
        ?.getAttribute('d')
    const before = trace()
    expect(before).toBeTruthy()
    const handle = screen.getByRole('slider', { name })
    for (const key of ['ArrowDown', 'ArrowRight'])
      fireEvent.keyDown(handle, { key })
    expect(trace()).not.toBe(before)
  },
)
