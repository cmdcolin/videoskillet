import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { DirtymixerPanel } from './dirtymixer'

vi.mock('../broadcast', () => ({
  ROOM: { dry: 1, reverb: 0 },
  useBroadcast: () => {},
  useSecondPicture: () => {},
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

describe('the dirty mixer', () => {
  test('names the cross button for the lead it crosses', () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    const cross = screen.getByRole('button', { name: 'deck B lead crossed' })
    expect(cross.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(cross)
    expect(engine.getControls().bPolarity).toBe(1)
    expect(cross.getAttribute('aria-pressed')).toBe('true')
  })

  test('the pad works both clips loose at once', () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    const pad = screen.getByRole('slider', { name: 'Clips' })
    fireEvent.keyDown(pad, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    const { aConnector, bConnector } = engine.getControls()
    expect(aConnector).toBeCloseTo(0.1)
    expect(bConnector).toBeCloseTo(0.01)
  })

  test('locks deck B to deck A, and the deck B reset unlocks it', () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    expect(engine.getControls().bGenlock).toBe(0)
    fireEvent.click(screen.getByRole('radio', { name: 'on' }))
    expect(engine.getControls().bGenlock).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Reset deck B' }))
    expect(engine.getControls().bGenlock).toBe(0)
  })

  test('patches the loop lead in and takes it out again', () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    fireEvent.click(screen.getByRole('radio', { name: 'out' }))
    expect(engine.getControls().cfbMix).toBe(0)
    fireEvent.click(screen.getByRole('radio', { name: 'in' }))
    expect(engine.getControls()).toMatchObject({ cfbMix: 0.88, cfbGenlock: 1 })
  })

  test('gives both decks the same transport keys', () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    const [a, b] = screen.getAllByRole('radio', { name: '❚❚ still' })
    fireEvent.click(a!)
    expect(engine.getControls()).toMatchObject({ shuttleX: 0, bShuttleX: 1 })
    fireEvent.click(b!)
    expect(engine.getControls()).toMatchObject({ shuttleX: 0, bShuttleX: 0 })
    fireEvent.click(screen.getAllByRole('radio', { name: '▶ slow' })[1]!)
    expect(engine.getControls().bShuttleX).toBe(0.25)
    fireEvent.click(screen.getByRole('button', { name: 'Reset deck A' }))
    expect(engine.getControls().shuttleX).toBe(1)
  })

  test('opens with deck A in the transport it was left in', () => {
    const engine = fakeEngine()
    engine.applyControls({ shuttleX: 0.1 })
    render(<DirtymixerPanel {...storyProps(engine)} />)
    expect(engine.getControls().shuttleX).toBe(0.1)
    fireEvent.click(screen.getByRole('button', { name: 'Reset deck A' }))
    expect(engine.getControls().shuttleX).toBe(1)
  })

  test("holds deck B's clip off its jack and deck A's lead crossed", () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    fireEvent.keyDown(window, { key: 'a' })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      peak: { bConnector: 1 },
      held: true,
    })
    fireEvent.keyDown(window, { key: 's' })
    expect(engine.startFault.mock.lastCall?.[0].peak).toEqual({ aPolarity: 1 })
  })
})
