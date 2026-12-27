import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { DrumsContext } from './drumMachine'
import { XYPad } from './XYPad'

import type { Drums } from './drumMachine'
import type { PadAxis, PadPoint } from './XYPad'

afterEach(cleanup)

const X: PadAxis = {
  key: 'cfbLines',
  low: 'colour falls',
  high: 'colour climbs',
  min: -6,
  max: 6,
  step: 1,
}
const Y: PadAxis = {
  key: 'cfbGain',
  low: 'colour builds slowly',
  high: 'colour runs away',
  min: 1.24,
  max: 1.6,
  step: 0.01,
}

const START: PadPoint = { x: 0, y: 1.3 }
let last = START

function Held() {
  const [at, setAt] = useState(START)
  return (
    <XYPad
      label="Colour loop"
      x={X}
      y={Y}
      at={at}
      home={START}
      onMove={p => {
        last = p
        setAt(p)
      }}
    />
  )
}

beforeEach(() => {
  last = START
})

test('is one tab stop that reads both axes', () => {
  render(<Held />)
  const pad = screen.getByRole('slider', { name: 'Colour loop' })
  expect(pad.tabIndex).toBe(0)
  expect(pad.getAttribute('aria-valuetext')).toBe(
    'across 0 (colour falls to colour climbs), up 1.30 (colour builds slowly to colour runs away)',
  )
})

test('steps each axis with the arrows, ten steps with Shift, inside the ends', () => {
  render(<Held />)
  const pad = screen.getByRole('slider', { name: 'Colour loop' })
  fireEvent.keyDown(pad, { key: 'ArrowRight' })
  expect(last.x).toBe(1)
  fireEvent.keyDown(pad, { key: 'ArrowUp' })
  expect(last.y).toBeCloseTo(1.31)
  fireEvent.keyDown(pad, { key: 'ArrowDown', shiftKey: true })
  expect(last.y).toBeCloseTo(1.24)
  fireEvent.keyDown(pad, { key: 'ArrowRight', shiftKey: true })
  expect(last.x).toBe(6)
  fireEvent.keyDown(pad, { key: 'ArrowLeft' })
  expect(last).toMatchObject({ x: 5 })
})

test('leaves other keys to the page', () => {
  render(<Held />)
  const pad = screen.getByRole('slider', { name: 'Colour loop' })
  expect(fireEvent.keyDown(pad, { key: 'w' })).toBe(true)
  expect(last).toBe(START)
})

test('moves right on an axis that counts down', () => {
  const onMove = vi.fn<(at: PadPoint) => void>()
  const axis = { low: 'left', high: 'right', step: 0.001 }
  render(
    <XYPad
      label="tails"
      x={{ ...axis, key: 'fbShiftX', min: 0.02, max: -0.02 }}
      y={{ ...axis, key: 'fbShiftY', min: -0.02, max: 0.02 }}
      at={{ x: 0, y: 0 }}
      home={{ x: 0, y: 0 }}
      onMove={onMove}
    />,
  )
  const pad = screen.getByRole('slider')
  fireEvent.keyDown(pad, { key: 'ArrowRight' })
  expect(onMove.mock.lastCall?.[0].x).toBeCloseTo(-0.001)
  expect(pad.getAttribute('aria-valuemin')).toBe('-0.02')
})

test('records a move and plays it back until the hand takes the pad', () => {
  const frames: FrameRequestCallback[] = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(f => {
    frames.push(f)
    return frames.length
  })
  render(<Held />)
  const pad = screen.getByRole('slider', { name: 'Colour loop' })
  pad.setPointerCapture = vi.fn()
  pad.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
  fireEvent.click(
    screen.getByRole('button', { name: 'Record a move on the Colour loop' }),
  )
  fireEvent.pointerDown(pad, { clientX: 0, clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(pad, { clientX: 100, clientY: 0, pointerId: 1 })
  fireEvent.pointerUp(pad, { pointerId: 1 })
  const button = screen.getByRole('button', {
    name: 'Stop recording on the Colour loop',
  })
  expect(button.ariaPressed).toBe('true')
  fireEvent.click(button)
  expect(
    screen.getByRole('button', { name: 'Stop the loop on the Colour loop' }),
  ).toBeTruthy()
  last = START
  frames.shift()?.(0)
  expect(last).not.toBe(START)
  fireEvent.pointerDown(pad, { clientX: 50, clientY: 50, pointerId: 1 })
  expect(
    screen.getByRole('button', { name: 'Record a move on the Colour loop' }),
  ).toBeTruthy()
})

test('Reset stops a recorded move and puts the puck home', () => {
  const frames: FrameRequestCallback[] = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(f => {
    frames.push(f)
    return frames.length
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    frames.length = 0
  })
  const HOME: PadPoint = { x: 0, y: 1.3 }
  function Homed() {
    const [at, setAt] = useState<PadPoint>({ x: 3, y: 1.5 })
    return (
      <XYPad
        label="Colour loop"
        x={X}
        y={Y}
        at={at}
        home={HOME}
        onMove={p => {
          last = p
          setAt(p)
        }}
      />
    )
  }
  render(<Homed />)
  const pad = screen.getByRole('slider', { name: 'Colour loop' })
  pad.setPointerCapture = vi.fn()
  pad.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
  fireEvent.click(
    screen.getByRole('button', { name: 'Record a move on the Colour loop' }),
  )
  fireEvent.pointerDown(pad, { clientX: 0, clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(pad, { clientX: 100, clientY: 0, pointerId: 1 })
  fireEvent.click(
    screen.getByRole('button', { name: 'Stop recording on the Colour loop' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Reset Colour loop' }))
  expect(last).toEqual(HOME)
  expect(
    screen.getByRole('button', { name: 'Record a move on the Colour loop' }),
  ).toBeTruthy()
  last = START
  for (const f of frames.splice(0)) f(0)
  expect(last).toBe(START)
})

test('a pad put out stops its recorded move', () => {
  const frames: FrameRequestCallback[] = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(f => {
    frames.push(f)
    return frames.length
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    frames.length = 0
  })
  const pad = (lit: boolean) => (
    <XYPad
      label="Tape"
      title="tape"
      lit={lit}
      x={X}
      y={Y}
      at={START}
      home={START}
      onMove={() => {}}
    />
  )
  const view = render(pad(true))
  fireEvent.click(
    screen.getByRole('button', { name: 'Record a move on the Tape' }),
  )
  const slider = screen.getByRole('slider', { name: 'Tape' })
  fireEvent.keyDown(slider, { key: 'ArrowRight' })
  fireEvent.keyDown(slider, { key: 'ArrowUp' })
  view.rerender(pad(false))
  expect(
    screen.getByRole('button', { name: 'Record a move on the Tape' }),
  ).toBeTruthy()
  expect(frames).toHaveLength(0)
})

test('Cycle carries the puck round by itself until Reset puts it home', () => {
  const frames: FrameRequestCallback[] = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(f => {
    frames.push(f)
    return frames.length
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    frames.length = 0
  })
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
  render(<Held />)
  fireEvent.click(
    screen.getByRole('button', { name: 'Cycle on the Colour loop' }),
  )
  const seen: PadPoint[] = []
  for (let t = 0; t <= 6000; t += 500) {
    clock.mockReturnValue(t)
    act(() => {
      for (const f of frames.splice(0)) f(t)
    })
    seen.push(last)
  }
  expect(new Set(seen.map(p => p.x)).size).toBeGreaterThan(4)
  expect(new Set(seen.map(p => p.y)).size).toBeGreaterThan(4)
  fireEvent.click(screen.getByRole('button', { name: 'Reset Colour loop' }))
  expect(last).toEqual(START)
  expect(
    screen.getByRole('button', { name: 'Cycle on the Colour loop' })
      .ariaPressed,
  ).toBe('false')
  expect(frames).toHaveLength(0)
})

test('a kick throws a cycling pad on before its frame is drawn, and leaves a resting one', () => {
  let kick = () => {}
  const drums = {
    onKick: (hear: () => void) => {
      kick = hear
      return () => {
        kick = () => {}
      }
    },
  }
  render(
    // A pad asks the drums for nothing else.
    <DrumsContext value={drums as unknown as Drums}>
      <Held />
    </DrumsContext>,
  )
  const pad = screen.getByRole('slider', { name: 'Colour loop' })
  kick()
  expect(last).toBe(START)
  fireEvent.click(
    screen.getByRole('button', { name: 'Cycle on the Colour loop' }),
  )
  const before = pad.ariaValueText
  kick()
  expect(last).not.toBe(START)
  expect(pad.ariaValueText).not.toBe(before)
  const thrown = last
  fireEvent.click(
    screen.getByRole('button', { name: 'Stop cycling on the Colour loop' }),
  )
  kick()
  expect(last).toBe(thrown)
})
