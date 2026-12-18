import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { fakeEngine, storyProps } from '../fakeEngine'
import { EnhancerPanel } from './enhancer'

vi.mock('../broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  cleanup()
  location.hash = ''
})

const open = (hash: string) => {
  location.hash = hash
  const engine = fakeEngine()
  render(<EnhancerPanel {...storyProps(engine)} />)
  return { engine, fader: screen.getByRole('slider') }
}

describe('the enhancer’s Fault fader', () => {
  test('reads stock at the left end and leaves every enhancer control stock', () => {
    const { engine, fader } = open('#story=enhancer&bend=snapping&fault=0')
    expect(fader.getAttribute('aria-valuetext')).toBe('stock')
    expect(screen.getByRole('status').textContent).toBe('stock')
    const shown = engine.getControls()
    for (const key of Object.keys(DEFAULT_CONTROLS))
      if (key.startsWith('enh'))
        expect(shown[key as keyof typeof shown], key).toBe(
          DEFAULT_CONTROLS[key as keyof typeof DEFAULT_CONTROLS],
        )
  })

  test('puts the jumper’s tuning in place from the first notch and sweeps the rest', () => {
    const { engine, fader } = open('#story=enhancer&bend=snapping&fault=0')
    fireEvent.change(fader, { target: { value: '0.01' } })
    expect(engine.getControls().enhLoopUs).toBe(7)
    expect(engine.getControls().enhDroopUs).toBe(120)
    const low = engine.getControls().enhLoopGain
    fireEvent.change(fader, { target: { value: '1' } })
    expect(engine.getControls().enhLoopGain).toBeGreaterThan(low)
    expect(fader.getAttribute('aria-valuetext')).toBe('bent 100%')
    expect(screen.getByRole('status').textContent).toBe('bent 100%')
  })
})

describe('shorting the regeneration jumper', () => {
  test('A drives the resonator past unity and scrapes its tuning around the subcarrier while held', () => {
    const { engine } = open('#story=enhancer&bend=sync&fault=1')
    fireEvent.keyDown(window, { key: 'a' })
    const plan = engine.startFault.mock.lastCall?.[0]
    expect(plan).toMatchObject({ held: true })
    expect(plan?.peak.enhPeakQ).toBeGreaterThan(0.75)
    expect(plan?.peak.enhPeakMHz).toBeGreaterThan(3.58)
    expect(plan?.peak.enhScrapeMHz).toBeGreaterThan(0)
  })
})
