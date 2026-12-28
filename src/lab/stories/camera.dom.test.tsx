import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { CameraPanel, CameraStage } from './camera'
import { headOn, swing, TRAVEL } from './cameraHead'

import type { StoryProps } from '../story'

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  location.hash = ''
})

const open = (hash = '', onWhack: StoryProps['onWhack'] = () => () => {}) => {
  location.hash = `#story=camera${hash}`
  const engine = fakeEngine()
  const props = storyProps(engine, { onWhack })
  render(
    <>
      <CameraStage {...props} />
      <CameraPanel {...props} />
    </>,
  )
  return { engine }
}

const camera = () =>
  screen.getByRole('application', { name: 'Camera on the monitor' })

const grab = (x: number, y: number, extra: object = {}) => {
  const el = camera()
  el.setPointerCapture = vi.fn()
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1, ...extra })
}

const move = (x: number, y: number, extra: object = {}) => {
  vi.advanceTimersByTime(16)
  fireEvent.pointerMove(camera(), {
    clientX: x,
    clientY: y,
    pointerId: 1,
    ...extra,
  })
}

const run = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

describe('the camera on the monitor', () => {
  test('opens square to the monitor with the live picture in the mix', () => {
    const c = open().engine.getControls()
    expect(c.fbMix).toBeGreaterThan(0.4)
    expect(c.fbMix * c.fbGain).toBeLessThan(1)
    expect(c.fbHalo).toBeGreaterThan(1)
    expect(c.fbShiftX).toBe(0)
    expect(c.fbRotateDeg).toBeCloseTo(4)
    expect(c.fbZoom).toBeCloseTo(1.01)
  })

  test('pans the camera against the drag, so the picture follows the hand', () => {
    const { engine } = open()
    grab(200, 150)
    move(300, 100)
    const c = engine.getControls()
    expect(c.fbShiftX).toBeCloseTo(-0.25 * 2 * TRAVEL.pan)
    expect(c.fbShiftY).toBeCloseTo(0.125 * 2 * TRAVEL.pan)
  })

  test('turns the camera on a Shift drag', () => {
    const { engine } = open()
    grab(200, 150)
    move(225, 150, { shiftKey: true })
    const c = engine.getControls()
    expect(c.fbShiftX).toBe(0)
    expect(c.fbRotateDeg).toBeCloseTo(4 + (25 / 400) * 2 * TRAVEL.turn)
  })

  test('turns the camera with a two-finger twist', () => {
    const { engine } = open()
    grab(100, 150)
    fireEvent.pointerDown(camera(), {
      clientX: 300,
      clientY: 150,
      pointerId: 2,
    })
    vi.advanceTimersByTime(16)
    fireEvent.pointerMove(camera(), {
      clientX: 300,
      clientY: 170,
      pointerId: 2,
    })
    const turn = (Math.atan2(20, 200) * 180) / Math.PI / 4
    expect(engine.getControls().fbRotateDeg).toBeCloseTo(4 + turn)
    expect(engine.getControls().fbShiftY).toBeCloseTo(
      (-10 / 400) * 2 * TRAVEL.pan,
    )
  })

  test('stops the pan at the end of the head’s travel', () => {
    const { engine } = open()
    grab(0, 150)
    move(4000, 150)
    expect(engine.getControls().fbShiftX).toBeCloseTo(-TRAVEL.pan)
  })

  test('swings a sprung head past the middle when let go, then settles', () => {
    const { engine } = open()
    grab(200, 150)
    move(300, 150)
    run(200)
    fireEvent.pointerUp(camera(), { pointerId: 1 })
    const seen: number[] = []
    for (let i = 0; i < 120; i++) {
      run(16)
      seen.push(engine.getControls().fbShiftX)
    }
    expect(Math.max(...seen)).toBeGreaterThan(0.005)
    expect(Math.min(...seen)).toBeLessThan(0)
    run(30000)
    expect(engine.getControls().fbShiftX).toBe(0)
  })

  test('throws a camera let go mid-drag further than one let go at rest', () => {
    const still = open().engine
    grab(200, 150)
    move(300, 150)
    run(200)
    fireEvent.pointerUp(camera(), { pointerId: 1 })
    let calm = 0
    for (let i = 0; i < 60; i++) {
      run(16)
      calm = Math.max(calm, Math.abs(still.getControls().fbShiftX))
    }
    cleanup()
    const flung = open().engine
    grab(200, 150)
    move(250, 150)
    move(300, 150)
    fireEvent.pointerUp(camera(), { pointerId: 1 })
    let thrown = 0
    for (let i = 0; i < 60; i++) {
      run(16)
      thrown = Math.max(thrown, Math.abs(flung.getControls().fbShiftX))
    }
    expect(thrown).toBeGreaterThan(calm)
  })

  test('leaves a locked head where it was let go', () => {
    const { engine } = open('&head=locked')
    grab(200, 150)
    move(300, 150)
    fireEvent.pointerUp(camera(), { pointerId: 1 })
    const at = engine.getControls().fbShiftX
    run(2000)
    expect(at).toBeLessThan(0)
    expect(engine.getControls().fbShiftX).toBeCloseTo(at)
  })

  test('knocking the tripod rings even a locked head', () => {
    const { engine } = open('&head=locked')
    fireEvent.click(screen.getByRole('button', { name: 'Knock the tripod' }))
    run(100)
    expect(engine.getControls().fbShiftX).not.toBe(0)
    run(30000)
    expect(engine.getControls().fbShiftX).toBe(0)
  })

  test('a whack knocks the tripod', () => {
    let whack = () => {}
    const { engine } = open('', heard => {
      whack = () => heard(false)
      return () => {}
    })
    act(() => {
      whack()
    })
    run(100)
    expect(engine.getControls().fbShiftX).not.toBe(0)
  })

  test('taps the sprung head with the arrow keys and zooms with plus', () => {
    const { engine } = open()
    fireEvent.keyDown(camera(), { key: 'ArrowRight' })
    run(100)
    expect(engine.getControls().fbShiftX).toBeLessThan(0)
    fireEvent.keyDown(camera(), { key: '+' })
    expect(engine.getControls().fbZoom).toBeCloseTo(1.015)
  })

  test('steps a locked head with the arrow keys and turns it with Shift', () => {
    const { engine } = open('&head=locked')
    fireEvent.keyDown(camera(), { key: 'ArrowLeft' })
    fireEvent.keyDown(camera(), { key: 'ArrowUp', shiftKey: true })
    run(500)
    expect(engine.getControls().fbShiftX).toBeCloseTo(0.006)
    expect(engine.getControls().fbRotateDeg).toBeCloseTo(4)
    fireEvent.keyDown(camera(), { key: 'ArrowRight', shiftKey: true })
    expect(engine.getControls().fbRotateDeg).toBeCloseTo(4.6)
  })

  test('aims, turns and zooms from the pads, sprung or locked', () => {
    const { engine } = open()
    const pad = (name: RegExp) => screen.getByRole('slider', { name })
    fireEvent.keyDown(pad(/^Aim/), { key: 'ArrowRight' })
    fireEvent.keyDown(pad(/^Turn/), { key: 'ArrowRight' })
    fireEvent.keyDown(pad(/^Turn/), { key: 'ArrowUp' })
    fireEvent.keyDown(pad(/^Stripes/), { key: 'ArrowRight' })
    run(500)
    const c = engine.getControls()
    expect(c.fbShiftX).toBeCloseTo(0.002)
    expect(c.fbRotateDeg).toBeCloseTo(4.1)
    expect(c.fbZoom).toBeCloseTo(1.012)
    expect(c.fbHaloPx).toBeCloseTo(18.5)
  })

  test('keeps the pads in step with the picture', () => {
    open('&head=locked')
    grab(200, 150)
    act(() => move(300, 150))
    expect(
      screen
        .getByRole('slider', { name: /^Aim/ })
        .getAttribute('aria-valuenow'),
    ).toBe(`${-TRAVEL.pan / 2}`)
  })

  test('rings down unevenly rather than as a clean sine', () => {
    const pos: [number, number, number] = [TRAVEL.pan, 0, 0]
    const vel: [number, number, number] = [0, 0, 0]
    const peaks: number[] = []
    let was = pos[0]
    let rising = false
    for (let t = 0; t < 8; t += 1 / 240) {
      swing(pos, vel, [0, 0, 0], 1 / 240, t)
      if (rising && pos[0] < was) peaks.push(was)
      rising = pos[0] > was
      was = pos[0]
    }
    const ratios = peaks.slice(1).map((p, i) => p / peaks[i]!)
    expect(ratios.length).toBeGreaterThan(3)
    expect(Math.max(...ratios) - Math.min(...ratios)).toBeGreaterThan(0.03)
  })

  test('shares one head between the picture and the panel', () => {
    const engine = asEngine(fakeEngine())
    expect(headOn(engine)).toBe(headOn(engine))
  })
})
