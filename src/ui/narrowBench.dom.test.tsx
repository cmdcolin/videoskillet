import { cleanup, render, screen } from '@testing-library/react'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { BypassContext } from './bypass'
import { ClipLeadsDrawing } from './ClipLeadsDiagram'
import { FeedContactBends, FeedPlugBends, LabDrawing } from './LabDiagram'

import type { ReactNode } from 'react'

// A phone-width window: every max-width query up to 480 px matches.
beforeAll(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media.includes('max-width: 480px'),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

afterAll(() => vi.unstubAllGlobals())
afterEach(cleanup)

const onBench = (drawing: ReactNode) =>
  render(
    <LabDrawing name="narrow" start={DEFAULT_CONTROLS} onChange={() => {}}>
      {drawing}
    </LabDrawing>,
  )

describe('a lab drawing on a phone', () => {
  test('leaves out the added decks and draws the leads larger', () => {
    onBench(<ClipLeadsDrawing />)
    expect(screen.queryByText('both decks added')).toBeNull()
    const svg = screen.getByRole('group', { name: 'alligator leads' })
    expect(Number(svg.getAttribute('viewBox')!.split(' ')[2])).toBeLessThan(340)
    expect(screen.getAllByRole('slider').length).toBeGreaterThan(0)
  })

  test('leaves out the line plot over the plug', () => {
    onBench(<FeedPlugBends />)
    expect(screen.queryByText('one scan line')).toBeNull()
    cleanup()
    onBench(<FeedContactBends />)
    expect(screen.queryByText('one scan line')).toBeNull()
    expect(screen.getByText('one frame, example')).toBeDefined()
  })

  test('keeps every plot in the panel', () => {
    onBench(
      <BypassContext value={null}>
        <ClipLeadsDrawing />
      </BypassContext>,
    )
    expect(screen.getByText('both decks added')).toBeDefined()
  })
})
