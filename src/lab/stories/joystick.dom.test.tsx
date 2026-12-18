import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { JoystickPanel, JoystickStage } from './joystick'

afterEach(() => {
  vi.useRealTimers()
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

const grab = (x: number, y: number, timeStamp = 0) => {
  const el = stick()
  el.setPointerCapture = vi.fn()
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1, timeStamp })
}

const frames = (n: number) => {
  for (let i = 0; i < n; i++)
    act(() => {
      vi.advanceTimersByTime(16)
    })
}

const fakeFrames = () =>
  vi.useFakeTimers({
    toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
  })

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

  test('throws the disc when the hand lets go mid-move', () => {
    fakeFrames()
    const engine = open()
    grab(200, 150, 0)
    fireEvent.pointerMove(stick(), {
      clientX: 240,
      clientY: 150,
      pointerId: 1,
      timeStamp: 40,
    })
    fireEvent.pointerUp(stick(), { pointerId: 1, timeStamp: 40 })
    const letGo = engine.getControls().synthShapeX
    frames(10)
    expect(engine.getControls().synthShapeX).toBeGreaterThan(letGo + 0.2)
    expect(stick().dataset.flying).toBe('true')
  })

  test('leaves the disc where a still hand lets go', () => {
    fakeFrames()
    const engine = open()
    grab(200, 150, 0)
    fireEvent.pointerUp(stick(), { pointerId: 1, timeStamp: 500 })
    frames(10)
    expect(engine.getControls().synthShapeX).toBeCloseTo(0)
  })

  test('blooms rings while the disc is held still, and folds them away after', () => {
    fakeFrames()
    const engine = open()
    grab(200, 150)
    frames(60)
    expect(engine.getControls().synthShapeFold).toBeGreaterThan(2)
    fireEvent.pointerUp(stick(), { pointerId: 1 })
    frames(60)
    expect(engine.getControls().synthShapeFold).toBe(1)
  })

  test('changes the shape and keeps it across patches', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: 'box' }))
    expect(engine.getControls().synthBSrc).toBe(3)
    fireEvent.click(screen.getByRole('radio', { name: 'bars' }))
    const c = engine.getControls()
    expect(c.synthBSrc).toBe(3)
    expect(c.synthAHz).toBeGreaterThan(31468)
    expect(c.synthDelayUs).toBe(3)
  })
})
