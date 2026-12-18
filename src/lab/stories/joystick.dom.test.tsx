import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { JoystickPanel, JoystickStage } from './joystick'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const open = () => {
  location.hash = '#story=joystick'
  const engine = fakeEngine()
  const props = storyProps(engine)
  render(
    <>
      <JoystickStage {...props} />
      <JoystickPanel {...props} />
    </>,
  )
  return engine
}

const stick = () => screen.getByRole('slider', { name: 'Joystick' })

const grab = (x: number, y: number) => {
  const el = stick()
  el.setPointerCapture = vi.fn()
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1 })
}

describe('the video synth joystick', () => {
  test('opens on the delay line with the disc right of centre', () => {
    const c = open().getControls()
    expect(c.synthDelayUs).toBe(2)
    expect(c.synthBSrc).toBe(2)
    expect(c.synthShapeX).toBeCloseTo(0.3)
    expect(c.cfbMix).toBeGreaterThan(0.8)
  })

  test('puts the disc wherever the picture is grabbed and dragged', () => {
    const engine = open()
    grab(100, 225)
    expect(engine.getControls().synthShapeX).toBeCloseTo(-0.5)
    expect(engine.getControls().synthShapeY).toBeCloseTo(0.5)
    fireEvent.pointerMove(stick(), { clientX: 400, clientY: 0, pointerId: 1 })
    expect(engine.getControls().synthShapeX).toBeCloseTo(1)
    expect(engine.getControls().synthShapeY).toBeCloseTo(-1)
    fireEvent.pointerUp(stick(), { pointerId: 1 })
    fireEvent.pointerMove(stick(), { clientX: 200, clientY: 150, pointerId: 1 })
    expect(engine.getControls().synthShapeX).toBeCloseTo(1)
  })

  test('keeps the disc where it is when the patch changes', () => {
    const engine = open()
    grab(100, 225)
    fireEvent.click(screen.getByRole('radio', { name: 'false sync' }))
    const c = engine.getControls()
    expect(c.synthSyncIre).toBe(45)
    expect(c.synthDelayUs).toBe(0)
    expect(c.synthShapeX).toBeCloseTo(-0.5)
  })

  test('moves the disc with the arrow keys', () => {
    const engine = open()
    fireEvent.keyDown(stick(), { key: 'ArrowLeft' })
    expect(engine.getControls().synthShapeX).toBeCloseTo(0.25)
  })

  test('takes the trails out at the bottom of the fader', () => {
    const engine = open()
    act(() => {
      fireEvent.change(screen.getByLabelText('Colour loop'), {
        target: { value: '0' },
      })
    })
    expect(engine.getControls().cfbMix).toBe(0)
  })
})
