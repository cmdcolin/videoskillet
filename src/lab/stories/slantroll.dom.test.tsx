import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { SlantrollPanel } from './slantroll'

vi.mock('../broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  cleanup()
  location.hash = ''
})

const open = () => {
  location.hash = '#story=slantroll'
  const engine = fakeEngine()
  render(<SlantrollPanel {...storyProps(engine)} />)
  return engine
}

describe('the rolling and tearing picture', () => {
  test('opens rolling with the colour killer off', () => {
    const engine = open()
    const c = engine.getControls()
    expect(c.vFreqHz).toBe(60.9)
    expect(c.hDetuneHz).toBe(120)
    expect(c.killThresh).toBe(0)
    expect(c.fbMix).toBe(0)
    expect(screen.getByRole('radio', { name: 'killer off' }).ariaChecked).toBe(
      'true',
    )
  })

  test('turns the killer on and points a camera at the set', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: 'killer on' }))
    expect(engine.getControls().killThresh).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('radio', { name: 'camera on the set' }))
    expect(engine.getControls().fbMix).toBeGreaterThan(0.5)
    expect(engine.getControls().killThresh).toBe(0)
    expect(engine.getControls().tintDeg).not.toBe(0)
    fireEvent.click(screen.getByRole('radio', { name: 'killer off' }))
    expect(engine.getControls().fbMix).toBe(0)
    expect(engine.getControls().tintDeg).toBe(0)
  })

  test('detunes both oscillators from the pad', () => {
    const engine = open()
    const pad = screen.getByRole('slider', { name: 'Oscillators' })
    fireEvent.keyDown(pad, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    const c = engine.getControls()
    expect(c.hDetuneHz).toBe(20)
    expect(c.vFreqHz).toBeCloseTo(60.85)
  })

  test('twists the holds while the button is held', () => {
    const engine = open()
    expect(screen.getByRole('button', { name: /Twist the holds/ })).toBeTruthy()
    act(() => {
      fireEvent.keyDown(window, { key: 'a' })
    })
    const plan = engine.startFault.mock.lastCall?.[0]
    expect(plan?.held).toBe(true)
    expect(plan?.peak.hHold).toBeLessThan(0.15)
    expect(Math.abs((plan?.peak.vFreqHz ?? 60) - 60)).toBeGreaterThan(5)
  })
})
