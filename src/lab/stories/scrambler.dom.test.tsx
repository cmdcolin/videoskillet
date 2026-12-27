import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { keyMiss } from '../../core/signal/keyreceiver'
import { fakeEngine, storyProps } from '../fakeEngine'
import { ScramblerPanel } from './scrambler'

vi.mock('../broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  cleanup()
  location.hash = ''
})

const open = () => {
  location.hash = '#story=scrambler'
  const engine = fakeEngine()
  render(<ScramblerPanel {...storyProps(engine)} />)
  return engine
}

describe('the cable scrambler', () => {
  test('opens scrambled, with the box off its key and its gate late', () => {
    const engine = open()
    const c = engine.getControls()
    expect(c.scrambleMode).toBe(3)
    expect(c.scramble).toBe(1)
    expect(c.killThresh).toBe(0)
    expect(c.decoderDb).toBeGreaterThan(0)
    expect(keyMiss(c.decoderKeyKHz)).toBe(1)
    // The first nudge toward the key is heard.
    expect(keyMiss(c.decoderKeyKHz - 20)).toBeLessThan(1)
    expect(c.decoderSkewUs).toBe(-2.5)
    expect(c.decoderInvert).toBe(0)
    expect(screen.getByText('no key')).toBeTruthy()
  })

  test('switches the head-end between the three systems', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: 'inverted video' }))
    expect(engine.getControls().scrambleMode).toBe(2)
    fireEvent.click(screen.getByRole('radio', { name: 'keyed modes' }))
    expect(engine.getControls().scrambleMode).toBe(6)
    expect(screen.getByRole('radio', { name: 'keyed modes' }).ariaChecked).toBe(
      'true',
    )
  })

  test('flips the inverter from the drawing', () => {
    const engine = open()
    const inverter = screen.getByRole('switch', { name: 'Inverter' })
    expect(inverter.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(inverter)
    expect(engine.getControls().decoderInvert).toBe(1)
    expect(inverter.getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(inverter, { key: 'Enter' })
    expect(engine.getControls().decoderInvert).toBe(0)
  })

  test('tunes the key receiver and the gate from their handles', () => {
    const engine = open()
    const receiver = screen.getByRole('slider', { name: 'key receiver' })
    for (let i = 0; i < 10; i++)
      fireEvent.keyDown(receiver, { key: 'ArrowLeft' })
    expect(engine.getControls().decoderKeyKHz).toBe(0)
    expect(screen.getByText('key heard')).toBeTruthy()
    const gate = screen.getByRole('slider', { name: 'gate timing' })
    fireEvent.keyDown(gate, { key: 'ArrowLeft' })
    expect(engine.getControls().decoderSkewUs).toBeCloseTo(-2.6)
  })

  test('wiggles the drop cable while the button is held', () => {
    const engine = open()
    const letGo = vi.fn()
    engine.startFault.mockImplementation(() => letGo)
    const cable = screen.getByRole('button', { name: /Wiggle the drop cable/ })
    fireEvent.pointerDown(cable, { button: 0, pointerId: 1 })
    const plan = engine.startFault.mock.calls.at(-1)![0]
    expect(plan.held).toBe(true)
    expect(plan.peak.rfSnow).toBeGreaterThan(0.12)
    expect(plan.peak.humMod).toBeGreaterThan(0)
    expect(letGo).not.toHaveBeenCalled()
  })

  test('puts the key and the gate back where they started', () => {
    const engine = open()
    const { decoderKeyKHz, decoderSkewUs } = engine.getControls()
    const pad = screen.getByRole('slider', { name: 'Key and gate' })
    fireEvent.keyDown(pad, { key: 'ArrowLeft', shiftKey: true })
    fireEvent.keyDown(pad, { key: 'ArrowUp', shiftKey: true })
    expect(engine.getControls().decoderKeyKHz).not.toBe(decoderKeyKHz)
    fireEvent.click(screen.getByRole('button', { name: 'Reset Key and gate' }))
    expect(engine.getControls()).toMatchObject({ decoderKeyKHz, decoderSkewUs })
  })
})
