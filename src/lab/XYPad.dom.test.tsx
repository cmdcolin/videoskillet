import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test } from 'vitest'

import { XYPad } from './XYPad'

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
