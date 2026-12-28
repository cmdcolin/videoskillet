import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DrumsContext } from './drumMachine'
import { fakeEngine, storyProps } from './fakeEngine'
import { flushParams, readParam } from './hashParams'
import { DishPanel } from './stories/dish'
import { FeedbackPanel } from './stories/feedback'
import { MagnetPanel } from './stories/magnet'
import { PinchfontPanel } from './stories/pinchfont'
import { TornPanel } from './stories/torn'
import { STAY_MS } from './usePresetCycle'

import type { Voice } from '../core/signal/songscore'
import type { Drums } from './drumMachine'

vi.mock('./broadcast', () => ({ useBroadcast: () => {} }))

const PAGES = [
  ['feedback', FeedbackPanel],
  ['torn', TornPanel],
  ['dish', DishPanel],
  ['magnet', MagnetPanel],
  ['pinchfont', PinchfontPanel],
] as const

const heard = new Set<(voice: Voice) => void>()
const hear = (voice: Voice) => {
  for (const each of heard) each(voice)
}
const drums = {
  onBeat: (each: (voice: Voice) => void) => {
    heard.add(each)
    return () => {
      heard.delete(each)
    }
  },
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  flushParams()
  cleanup()
  heard.clear()
  vi.useRealTimers()
  history.replaceState(null, '', '#')
})

const open = (Panel: (typeof PAGES)[number][1], hash: string) => {
  history.replaceState(null, '', hash)
  const engine = fakeEngine()
  render(
    // The presets ask the drums for the beat and nothing else.
    <DrumsContext value={drums as unknown as Drums}>
      <Panel {...storyProps(engine)} />
    </DrumsContext>,
  )
  return engine
}

// The first row of choices on each page.
const presets = () =>
  within(screen.getAllByRole('radiogroup')[0]!).getAllByRole('radio')
const chosen = () => presets().findIndex(r => r.ariaChecked === 'true')
const button = (name: string) => screen.getByRole('button', { name })
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

describe('Cycle presets', () => {
  test.each(PAGES)('goes round every preset of %s', (id, Panel) => {
    const engine = open(Panel, `#story=${id}`)
    fireEvent.click(button('Cycle presets'))
    expect(chosen()).toBe(0)
    const boards = new Set<string>()
    for (let i = 1; i <= presets().length; i++) {
      wait(STAY_MS)
      expect(chosen()).toBe(i % presets().length)
      boards.add(JSON.stringify(engine.getControls()))
    }
    expect(boards.size).toBe(presets().length)
  })

  test('changes on every second bar of a sound, before that frame is drawn', () => {
    const engine = open(FeedbackPanel, '#story=feedback')
    fireEvent.click(button('Cycle presets'))
    const before = engine.getControls()
    hear('kick')
    hear('bar')
    expect(engine.getControls()).toBe(before)
    hear('phrase')
    expect(engine.getControls()).not.toEqual(before)
    expect(chosen()).toBe(1)
    // The clock leaves the change to the next phrase while the beats come.
    for (const voice of ['kick', 'hat', 'bar'] as const) {
      wait(STAY_MS - 1000)
      hear(voice)
    }
    expect(chosen()).toBe(1)
    hear('phrase')
    expect(chosen()).toBe(2)
    wait(STAY_MS)
    expect(chosen()).toBe(3)
  })

  test('leaves the first change after a sound starts to its downbeat', () => {
    open(FeedbackPanel, '#story=feedback')
    fireEvent.click(button('Cycle presets'))
    wait(STAY_MS - 500)
    hear('kick')
    wait(1000)
    expect(chosen()).toBe(0)
    hear('phrase')
    expect(chosen()).toBe(1)
  })

  test('stays on a preset the reader picks', () => {
    open(FeedbackPanel, '#story=feedback')
    fireEvent.click(button('Cycle presets'))
    fireEvent.click(presets()[3]!)
    expect(button('Cycle presets').ariaPressed).toBe('false')
    wait(STAY_MS * 3)
    hear('phrase')
    expect(chosen()).toBe(3)
  })

  test('is in the address while it goes, and goes again from there', () => {
    open(FeedbackPanel, '#story=feedback')
    fireEvent.click(button('Cycle presets'))
    flushParams()
    expect(readParam('cycle.presets')).toBe('1')
    cleanup()
    open(FeedbackPanel, '#story=feedback&cycle.presets=1')
    expect(button('Stop cycling').ariaPressed).toBe('true')
    wait(STAY_MS)
    expect(chosen()).toBe(1)
  })
})
