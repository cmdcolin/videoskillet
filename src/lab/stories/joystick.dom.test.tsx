import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { JoystickPanel, JoystickStage } from './joystick'

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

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
  test('opens on the sway with the stick in the middle of both knobs', () => {
    const c = open().getControls()
    expect(c.synthAHz).toBeCloseTo(30 * Math.sqrt(8))
    expect(c.synthDelayUs).toBeCloseTo(7)
    expect(c.synthBSrc).toBe(0)
    expect(c.cfbMix).toBeGreaterThan(0.8)
  })

  test('turns the two knobs wherever the picture is grabbed and dragged', () => {
    const engine = open()
    grab(0, 300)
    expect(engine.getControls().synthAHz).toBeCloseTo(30)
    expect(engine.getControls().synthDelayUs).toBeCloseTo(2)
    fireEvent.pointerMove(stick(), { clientX: 400, clientY: 0, pointerId: 1 })
    expect(engine.getControls().synthAHz).toBeCloseTo(240)
    expect(engine.getControls().synthDelayUs).toBeCloseTo(12)
    fireEvent.pointerUp(stick(), { pointerId: 1 })
    fireEvent.pointerMove(stick(), { clientX: 200, clientY: 150, pointerId: 1 })
    expect(engine.getControls().synthAHz).toBeCloseTo(240)
  })

  test('plays the next patch from where the stick is and lets go of the last', () => {
    const engine = open()
    grab(400, 0)
    fireEvent.pointerUp(stick(), { pointerId: 1, timeStamp: 1000 })
    fireEvent.click(screen.getByRole('radio', { name: 'oil slick' }))
    const c = engine.getControls()
    expect(c.synthDelayUs).toBeCloseTo(2)
    expect(c.synthVca).toBeCloseTo(0.7)
    expect(c.synthAHz).toBe(15834)
    expect(c.cfbMix).toBe(0)
    expect(screen.queryByText(/how far the bright parts slide/)).not.toBe(null)
  })

  test('moves the stick with the arrow keys', () => {
    const engine = open()
    fireEvent.keyDown(stick(), { key: 'ArrowUp' })
    expect(engine.getControls().synthDelayUs).toBeCloseTo(7.25)
  })

  test('throws the stick when the hand lets go mid-move', () => {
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
    const letGo = engine.getControls().synthAHz
    frames(10)
    expect(engine.getControls().synthAHz).toBeGreaterThan(letGo * 1.2)
    expect(stick().dataset.flying).toBe('true')
  })

  test('leaves the stick where a still hand lets go', () => {
    fakeFrames()
    const engine = open()
    grab(200, 150, 0)
    fireEvent.pointerUp(stick(), { pointerId: 1, timeStamp: 500 })
    frames(10)
    expect(engine.getControls().synthAHz).toBeCloseTo(30 * Math.sqrt(8))
  })

  test('throws the stick on each kick once the beat is on', () => {
    fakeFrames()
    const engine = open()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    fireEvent.click(screen.getByRole('button', { name: 'Throw on the beat' }))
    expect(play).toHaveBeenCalled()
    const audio = engine.audioState as { hit: number }
    const still = engine.getControls().synthAHz
    frames(5)
    expect(engine.getControls().synthAHz).toBe(still)
    audio.hit = 1
    frames(10)
    expect(engine.getControls().synthAHz).not.toBeCloseTo(still)
    expect(stick().dataset.flying).toBe('true')
  })

  test('leaves the stick alone on a kick while the beat is off', () => {
    fakeFrames()
    const engine = open()
    const still = engine.getControls().synthAHz
    ;(engine.audioState as { hit: number }).hit = 1
    frames(10)
    expect(engine.getControls().synthAHz).toBe(still)
  })

  test('cuts into sync on lost sync and lets go of it on the next patch', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: 'lost sync' }))
    expect(engine.getControls().synthSyncIre).toBeCloseTo(29)
    fireEvent.click(screen.getByRole('radio', { name: 'oil slick' }))
    const c = engine.getControls()
    expect(c.synthSyncIre).toBe(0)
    expect(c.synthCvSrc).toBe(1)
    expect(c.synthVca).toBeCloseTo(0.35)
  })
})

describe("the joystick's stick in the panel", () => {
  const panelStick = () => screen.getByRole('slider', { name: 'Stick' })

  test('turns the same two knobs as the picture and names them', () => {
    const engine = open()
    const el = panelStick()
    el.setPointerCapture = vi.fn()
    el.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
    fireEvent.pointerDown(el, { clientX: 100, clientY: 0, pointerId: 1 })
    expect(engine.getControls().synthAHz).toBeCloseTo(240)
    expect(engine.getControls().synthDelayUs).toBeCloseTo(12)
    expect(screen.getByText('bends')).not.toBe(null)
    expect(screen.getByText('swing')).not.toBe(null)
  })

  test('follows the stick when the picture moves it', () => {
    open()
    grab(0, 300)
    expect(panelStick().getAttribute('aria-valuenow')).toBe('-1')
  })

  test('renames its edges with the patch', () => {
    open()
    fireEvent.click(screen.getByRole('radio', { name: 'slant' }))
    expect(screen.getByText('roll')).not.toBe(null)
    expect(screen.getByText('lean')).not.toBe(null)
  })
})
