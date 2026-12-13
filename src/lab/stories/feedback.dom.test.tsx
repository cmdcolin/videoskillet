import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { FeedbackPanel } from './feedback'

vi.mock('../broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  cleanup()
  location.hash = ''
})

const oneShots = new Set(['trig', 'pull', 'ring'])

describe('the feedback loop’s hits', () => {
  test.each(['scrambler', 'colour', 'two-loops', 'held'])(
    'every %s hit strikes a one-shot the loop is wearing',
    slug => {
      location.hash = `#story=feedback&loop=${slug}`
      const engine = fakeEngine()
      render(<FeedbackPanel {...storyProps(engine)} />)
      const hits = screen
        .getByRole('group', { name: 'Hit the loop' })
        .querySelectorAll('button')
      expect(hits.length).toBeGreaterThan(0)
      for (const hit of hits) {
        engine.fireMod.mockClear()
        fireEvent.click(hit)
        const [id] = engine.fireMod.mock.calls[0] ?? []
        const struck = engine.getModSlots().find(slot => slot.id === id)
        expect(oneShots.has(struck?.source ?? '')).toBe(true)
      }
    },
  )

  test('a hit leaves the board as the pad set it', () => {
    const engine = fakeEngine()
    render(<FeedbackPanel {...storyProps(engine)} />)
    const before = engine.getControls()
    fireEvent.click(screen.getByRole('button', { name: 'Knock the delay' }))
    expect(engine.getControls()).toEqual(before)
  })
})
