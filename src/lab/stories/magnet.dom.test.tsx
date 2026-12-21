import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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
  expect(engine.startFault).toHaveBeenCalledWith(
    expect.objectContaining({ peak: { degauss: 1 } }),
  )
})
