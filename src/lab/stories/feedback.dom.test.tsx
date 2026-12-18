import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { FeedbackPanel, LOOP_NAMES, LOOP_SLUGS } from './feedback'

import { readFileSync } from 'node:fs'

vi.mock('../broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  cleanup()
  location.hash = ''
})

const oneShots = new Set(['trig', 'pull', 'ring'])

describe('the feedback loop’s hits', () => {
  test.each(LOOP_SLUGS)(
    'every %s hit strikes a one-shot the loop is wearing',
    slug => {
      location.hash = `#story=feedback&loop=${slug}`
      const engine = fakeEngine()
      render(<FeedbackPanel {...storyProps(engine)} />)
      const hits = screen
        .getByRole('group', { name: 'Hit the loop' })
        .querySelectorAll('button:not([data-throw])')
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
    fireEvent.click(screen.getByRole('button', { name: 'Slam the gain' }))
    expect(engine.getControls()).toEqual(before)
  })
})

describe('the comet tails', () => {
  test('a worn tint pot keeps the hue of the tails moving', () => {
    location.hash = '#story=feedback&loop=comets'
    const engine = fakeEngine()
    render(<FeedbackPanel {...storyProps(engine)} />)
    const pot = engine.getModSlots().find(slot => slot.target === 'tintDeg')
    expect(pot?.source).toBe('lorenz')
    expect(pot?.depth).toBeGreaterThan(0)
  })
})

describe('the held frame', () => {
  test('Hit freeze holds the stored frame over the whole picture', () => {
    location.hash = '#story=feedback&loop=held'
    const engine = fakeEngine()
    render(<FeedbackPanel {...storyProps(engine)} />)
    const freeze = screen.getByRole('button', { name: 'Hit freeze' })
    fireEvent.pointerDown(freeze, { button: 0, pointerId: 1 })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      peak: { cfbMix: 1, cfbKeyLevel: 100 },
      held: true,
    })
  })
})

describe('the slam button', () => {
  test('the slam button strikes a one-shot the colour wire is wearing', () => {
    const engine = fakeEngine()
    render(<FeedbackPanel {...storyProps(engine)} />)
    const knob = screen.getByRole('button', { name: 'Slam the gain' })
    fireEvent.click(knob)
    const [id] = engine.fireMod.mock.calls[0] ?? []
    const struck = engine.getModSlots().find(slot => slot.id === id)
    expect(struck?.target).toBe('cfbGain')
    expect(oneShots.has(struck?.source ?? '')).toBe(true)
  })

  test.each(LOOP_SLUGS.filter(slug => slug !== 'colour'))(
    'the %s loop leaves the slam button out',
    slug => {
      location.hash = `#story=feedback&loop=${slug}`
      render(<FeedbackPanel {...storyProps(fakeEngine())} />)
      expect(screen.queryByRole('button', { name: 'Slam the gain' })).toBe(null)
    },
  )
})

describe('the lap plot', () => {
  test.each(LOOP_SLUGS)(
    'the %s loop draws it, so the panel keeps its height',
    slug => {
      location.hash = `#story=feedback&loop=${slug}`
      render(<FeedbackPanel {...storyProps(fakeEngine())} />)
      expect(screen.getByRole('img', { name: /after each lap/ })).toBeTruthy()
    },
  )
})

describe('the code example', () => {
  test('lists every loop the panel offers', () => {
    const html = readFileSync('public/lab/examples/feedback.html', 'utf8')
    const listed = [...html.matchAll(/^ {10}name: '([^']+)'/gm)].map(m => m[1])
    expect(listed).toEqual(LOOP_NAMES)
  })
})
