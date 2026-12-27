import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { cyclesMoving } from './cycling'
import { flushParams } from './hashParams'
import { XYPad } from './XYPad'

import type { PadAxis, PadPoint } from './XYPad'

const motion = vi.hoisted(() => ({ less: false }))
vi.mock('../ui/useMediaQuery', () => ({
  useMediaQuery: (query: string) =>
    motion.less && query.includes('reduced-motion'),
}))

const TURN: PadAxis = {
  key: 'fbRotateDeg',
  low: 'left',
  high: 'right',
  min: -12,
  max: 12,
  step: 0.1,
}
const LINES: PadAxis = {
  key: 'cfbLines',
  low: 'falls',
  high: 'climbs',
  min: 40,
  max: -40,
  step: 1,
}
const SOUND: PadAxis = {
  key: 'chromaGain',
  low: 'quiet',
  high: 'loud',
  min: 0,
  max: 1,
  step: 0.01,
}

function Pad({ x = TURN, y = LINES }: { x?: PadAxis; y?: PadAxis }) {
  const [at, setAt] = useState<PadPoint>({
    x: (x.min + x.max) / 2,
    y: (y.min + y.max) / 2,
  })
  return (
    <XYPad label="Echo joystick" x={x} y={y} at={at} home={at} onMove={setAt} />
  )
}

const cycle = (name = 'Cycle') =>
  screen.getByRole('button', { name: `${name} on the Echo joystick` })
const param = () =>
  new URLSearchParams(location.hash.slice(1)).get('cycle.echo-joystick')

beforeEach(() => {
  location.hash = '#story=feedback'
})

afterEach(() => {
  flushParams()
  cleanup()
  motion.less = false
})

describe('a cycle in the address', () => {
  test('is there while it goes, and out again once it stops', () => {
    render(<Pad />)
    fireEvent.click(cycle())
    flushParams()
    expect(param()).toBe('1')
    fireEvent.click(cycle('Stop cycling'))
    flushParams()
    expect(param()).toBeNull()
  })

  test('sets the control going as the page opens, and stays for a return to it', () => {
    location.hash = '#story=feedback&cycle.echo-joystick=1'
    render(<Pad />)
    expect(cycle('Stop cycling').ariaPressed).toBe('true')
    flushParams()
    expect(param()).toBe('1')
    cleanup()
    flushParams()
    expect(param()).toBe('1')
  })

  test('leaves the control still for a reader who asks for less motion', () => {
    location.hash = '#story=feedback&cycle.echo-joystick=1'
    motion.less = true
    render(<Pad />)
    expect(cycle().ariaPressed).toBe('false')
  })
})

describe('what the app is told is cycling', () => {
  test('a pad while it goes, and nothing once it stops', () => {
    render(<Pad />)
    expect(cyclesMoving().slots).toEqual([])
    fireEvent.click(cycle())
    expect(cyclesMoving().slots.map(s => s.target)).toEqual([
      'fbRotateDeg',
      'cfbLines',
    ])
    fireEvent.click(cycle('Stop cycling'))
    expect(cyclesMoving().slots).toEqual([])
  })

  test('leaves out a pad that bends a sound', () => {
    render(<Pad x={SOUND} y={SOUND} />)
    fireEvent.click(cycle())
    expect(cyclesMoving().slots).toEqual([])
  })
})
