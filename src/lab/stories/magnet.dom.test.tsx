import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { DeckBContext } from '../deck'
import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { dancerOf } from '../stacks'
import { MagnetPanel, MagnetStage } from './magnet'

import type { DeckBSpec } from '../deck'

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

const field = (engine: ReturnType<typeof fakeEngine>) =>
  engine.getControls().magField

test('opens with the magnet off, and a drag or the button puts it on', () => {
  const engine = open()
  expect(field(engine)).toBe(0)
  expect(engine.getModSlots().map(s => s.target)).not.toContain('magField')
  fireEvent.keyDown(glass(), { key: 'ArrowRight' })
  expect(field(engine)).toBe(1)
  expect(engine.getModSlots().map(s => s.target)).toContain('magField')
  fireEvent.click(screen.getByRole('button', { name: 'Take the magnet off' }))
  expect(field(engine)).toBe(0)
  expect(engine.getModSlots().map(s => s.target)).not.toContain('magField')
  fireEvent.click(screen.getByRole('button', { name: 'Put the magnet on' }))
  expect(field(engine)).toBe(1)
})

test('taking the magnet off stops the move that carries it', async () => {
  const engine = open()
  const start = engine.getControls().magX
  fireEvent.click(screen.getByRole('button', { name: 'Cycle on the magnet' }))
  await waitFor(() => expect(engine.getControls().magX).not.toBe(start))
  expect(field(engine)).toBe(1)
  fireEvent.click(screen.getByRole('button', { name: 'Take the magnet off' }))
  const { magX } = engine.getControls()
  await new Promise(r => setTimeout(r, 60))
  expect(engine.getControls()).toMatchObject({ magField: 0, magX })
})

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
  fireEvent.change(screen.getByRole('slider', { name: 'Strength' }), {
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

test('puts the ribbon dancer on B with her look, and takes her off with it', () => {
  const set = vi.fn()
  const engine = fakeEngine()
  const panel = (spec: DeckBSpec | null) => (
    <DeckBContext value={{ spec, set, video: null, cutout: 'loading' }}>
      <MagnetPanel {...storyProps(engine)} />
    </DeckBContext>
  )
  const { rerender } = render(panel(null))
  expect(set).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('radio', { name: 'dancer outlined' }))
  const dancer = { kind: 'clip', clip: dancerOf('ribbon') } as const
  expect(set).toHaveBeenLastCalledWith(dancer)
  expect(engine.getControls()).toMatchObject({ bKey: -1, magField: 0 })
  rerender(panel(dancer))
  fireEvent.click(screen.getByRole('radio', { name: 'bare picture' }))
  expect(set).toHaveBeenLastCalledWith(null)
  expect(engine.getControls().bKey).toBe(0)
})
