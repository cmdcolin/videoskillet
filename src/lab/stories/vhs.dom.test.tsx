import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { STORIES } from '.'
import { fakeEngine, storyProps } from '../fakeEngine'
import { VhsPanel } from './vhs'

import type * as SlowTape from '../slowTape'

const asks = vi.hoisted(() => ({ lessMotion: false }))

vi.mock('../slowTape', async importOriginal => ({
  ...(await importOriginal<typeof SlowTape>()),
  useSlowTape: () => asks.lessMotion,
}))

vi.mock('../broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  asks.lessMotion = false
  cleanup()
  location.hash = ''
})

const open = () => {
  location.hash = '#story=vhs'
  const engine = fakeEngine()
  render(<VhsPanel {...storyProps(engine)} />)
  return engine
}

const pressed = (name: string) =>
  screen.getByRole('radio', { name }).ariaChecked

describe('the VHS deck', () => {
  test('opens in slow motion on a chewed tape with the display up', () => {
    const c = open().getControls()
    expect(c.shuttleX).toBe(0.25)
    expect(c.colorUnderMix).toBe(1)
    expect(c.dubGens).toBe(1)
    expect(c.osd).toBeGreaterThan(0)
    expect(pressed('slow ¼')).toBe('true')
    expect(pressed('chewed')).toBe('true')
    expect(pressed('locked')).toBe('true')
  })

  test('slows a chewed tape for a reader who asks for less motion', () => {
    asks.lessMotion = true
    const engine = open()
    expect(engine.getControls().timeScale).toBe(0.2)
    fireEvent.click(screen.getByRole('radio', { name: 'rental' }))
    expect(engine.getControls().timeScale).toBe(1)
    // The lab drops what a page writes to a control it does not own.
    expect(STORIES.find(s => s.id === 'vhs')?.owns).toContain('timeScale')
  })

  test('runs the transport from the deck keys', () => {
    const engine = open()
    for (const [name, speed] of [
      ['❚❚ pause', 0],
      ['slow ⅒', 0.1],
      ['▶ play', 1],
      ['▶▶ cue', 4],
      ['◀◀ rev', -2],
    ] as const) {
      fireEvent.click(screen.getByRole('radio', { name }))
      expect(engine.getControls().shuttleX).toBe(speed)
      expect(pressed(name)).toBe('true')
    }
  })

  test('turns the shuttle ring and the tracking from the pad', () => {
    const engine = open()
    const pad = screen.getByRole('slider', { name: 'Shuttle and tracking' })
    fireEvent.keyDown(pad, { key: 'ArrowLeft' })
    expect(engine.getControls().shuttleX).toBeCloseTo(0.2)
    fireEvent.keyDown(pad, { key: 'ArrowUp', shiftKey: true })
    expect(engine.getControls().trackPos).toBeCloseTo(0.8)
  })

  test('changes the tape and puts the first one back', () => {
    const engine = open()
    const { tbStickNs } = engine.getControls()
    fireEvent.click(screen.getByRole('radio', { name: 'rental' }))
    expect(engine.getControls().tbStickNs).toBe(0)
    fireEvent.click(screen.getByRole('radio', { name: 'shedding' }))
    expect(engine.getControls()).toMatchObject({ dubGens: 1, dropoutComp: 1 })
    expect(engine.getControls().tbStickNs).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('radio', { name: 'chewed' }))
    expect(engine.getControls()).toMatchObject({ dropoutComp: 0, tbStickNs })
  })

  test('takes the head off its track and sets the servo hunting', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: 'off track' }))
    expect(engine.getControls().trackAmt).toBeGreaterThan(0)
    expect(engine.getControls().trackHunt).toBe(0)
    fireEvent.click(screen.getByRole('radio', { name: 'hunting' }))
    expect(engine.getControls().trackHunt).toBeGreaterThan(0.5)
    expect(engine.getControls().trackAmt).toBe(0)
  })

  test('switches the display off', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: 'off' }))
    expect(engine.getControls()).toMatchObject({ osd: 0, osdCounter: 0 })
  })

  test('holds a transport while its key is down', () => {
    const engine = open()
    act(() => {
      fireEvent.keyDown(window, { key: 'a' })
    })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      peak: { shuttleX: 0 },
      held: true,
    })
    act(() => {
      fireEvent.keyUp(window, { key: 'a' })
      fireEvent.keyDown(window, { key: 'd' })
    })
    expect(engine.startFault.mock.lastCall?.[0].peak.shuttleX).toBeGreaterThan(
      1,
    )
  })

  test('puts the deck back in slow motion on reset', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: '▶ play' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Reset Shuttle and tracking' }),
    )
    expect(engine.getControls().shuttleX).toBe(0.25)
  })
})
