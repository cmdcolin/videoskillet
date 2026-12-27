import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { MagnetPanel, MagnetStage } from './magnet'

beforeEach(() => {
  location.hash = '#story=magnet'
})

afterEach(() => {
  flushParams()
  cleanup()
})

const open = () => {
  const engine = fakeEngine()
  const props = storyProps(engine)
  render(
    <>
      <MagnetStage {...props} />
      <MagnetPanel {...props} />
    </>,
  )
  return engine
}

const glass = () =>
  screen.getByRole('application', { name: 'Drag the magnet over the glass' })

test('the arrow keys carry the magnet over the glass and stop at its edge', () => {
  const engine = open()
  const { magX, magY } = engine.getControls()
  fireEvent.keyDown(glass(), { key: 'ArrowRight' })
  expect(engine.getControls().magX).toBeCloseTo(magX + 0.02)
  for (let i = 0; i < 80; i++) fireEvent.keyDown(glass(), { key: 'ArrowUp' })
  expect(engine.getControls().magY).toBe(0)
  expect(magY).toBeGreaterThan(0)
})

test('the magnet stays where it is when it is held over something else', () => {
  const engine = open()
  fireEvent.keyDown(glass(), { key: 'ArrowLeft' })
  const { magX, magY } = engine.getControls()
  fireEvent.click(screen.getByRole('radio', { name: 'colour swirl' }))
  expect(engine.getControls()).toMatchObject({ magX, magY, magHold: 0 })
  expect(engine.getControls().fbMix).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('radio', { name: 'bare picture' }))
  expect(engine.getControls().fbMix).toBe(0)
})

test('Degauss runs the coil and leaves the magnet alone', () => {
  const engine = open()
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: /Degauss/ }), {
      detail: 0,
    })
  })
  expect(engine.startFault.mock.lastCall?.[0].peak).toMatchObject({
    degauss: 1,
  })
})

test('Reset puts the magnet and its strength back, and shows only once they move', () => {
  const engine = open()
  const start = engine.getControls()
  const reset = () =>
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'Reset magnet',
      hidden: true,
    })
  expect(reset().disabled).toBe(true)
  fireEvent.keyDown(glass(), { key: 'ArrowRight' })
  fireEvent.change(screen.getByRole('slider', { name: 'Magnet' }), {
    target: { value: '0.2' },
  })
  expect(engine.getControls().magField).toBeCloseTo(0.2)
  fireEvent.click(reset())
  expect(engine.getControls()).toEqual(start)
  expect(reset().disabled).toBe(true)
  fireEvent.keyDown(glass(), { key: 'ArrowRight' })
  expect(engine.getControls().magX).toBeCloseTo(start.magX + 0.02)
})

test('Cycle carries the magnet round the glass until a hand takes it', async () => {
  const engine = open()
  const start = engine.getControls().magX
  fireEvent.click(screen.getByRole('button', { name: 'Cycle on the magnet' }))
  await waitFor(() => expect(engine.getControls().magX).not.toBe(start))
  fireEvent.keyDown(glass(), { key: 'ArrowRight' })
  expect(
    screen.getByRole('button', { name: 'Cycle on the magnet' }).ariaPressed,
  ).toBe('false')
})
