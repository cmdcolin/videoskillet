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
  return {
    engine,
    fader: screen.getByRole('slider', { name: /Fault/ }),
    pad: (bend: string) => screen.getByRole('slider', { name: `${bend} bend` }),
  }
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
    expect(engine.getControls().enhLoopUs).toBe(5)
    expect(engine.getControls().enhScrapeMHz).toBe(0)
    const low = engine.getControls().enhLoopGain
    fireEvent.change(fader, { target: { value: '1' } })
    expect(engine.getControls().enhLoopGain).toBeGreaterThan(low)
    expect(fader.getAttribute('aria-valuetext')).toBe('bent 100%')
    expect(screen.getByRole('status').textContent).toBe('bent 100%')
  })
})

describe('the enhancer’s pads', () => {
  const press = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }))

  test('stand side by side, one to a fault', () => {
    open('#story=enhancer')
    expect(screen.getAllByRole('slider', { name: / bend$/ })).toHaveLength(3)
  })

  test('steers its own controls and leaves the fader’s alone', () => {
    const { engine, pad } = open('#story=enhancer&bend=snapping&fault=1')
    const swept = engine.getControls().enhLoopGain
    fireEvent.keyDown(pad('snapping'), { key: 'ArrowRight' })
    expect(engine.getControls().enhLoopUs).toBeGreaterThan(5)
    expect(engine.getControls().enhLoopGain).toBe(swept)
  })

  test('puts its fault in when touched, beside the ones already in', () => {
    const { engine, pad } = open('#story=enhancer')
    expect(engine.getControls().enhSync).toBe(0)
    fireEvent.keyDown(pad('sync from picture'), { key: 'ArrowRight' })
    const c = engine.getControls()
    expect(c.enhSync).toBe(1)
    expect(c.enhSliceIre).toBeGreaterThan(40)
    expect(c.enhPeakBoost).toBe(1)
  })

  test('go back to the middle of their fault without putting it in', () => {
    const { engine, pad } = open('#story=enhancer')
    const start = pad('snapping').getAttribute('aria-valuetext')
    fireEvent.keyDown(pad('snapping'), { key: 'ArrowRight', shiftKey: true })
    press('snapping')
    expect(engine.getControls().enhLoopGain).toBe(0)
    press('Reset snapping bend')
    expect(pad('snapping').getAttribute('aria-valuetext')).toBe(start)
    expect(engine.getControls().enhLoopGain).toBe(0)
  })

  test('brings its fault in alone from a stock box', () => {
    const { engine, fader, pad } = open('#story=enhancer&fault=0')
    fireEvent.keyDown(pad('snapping'), { key: 'ArrowUp' })
    expect(fader.getAttribute('aria-valuetext')).toBe('bent 100%')
    expect(engine.getControls().enhLoopGain).toBeCloseTo(1.02)
    expect(engine.getControls().enhPeakBoost).toBe(0)
  })

  test('take a fault out from its button, down to a stock box', () => {
    const { engine, fader } = open('#story=enhancer&bend=ringing.snapping')
    expect(engine.getControls().enhLoopGain).toBeGreaterThan(0)
    press('snapping')
    expect(engine.getControls().enhLoopGain).toBe(0)
    expect(engine.getControls().enhPeakBoost).toBe(1)
    press('ringing')
    expect(engine.getControls().enhPeakBoost).toBe(0)
    expect(fader.getAttribute('aria-valuetext')).toBe('stock')
    fireEvent.change(fader, { target: { value: '0.5' } })
    expect(engine.getControls().enhPeakBoost).toBe(1)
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
