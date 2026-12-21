import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { STEPS } from './drumMachine'
import { StepGrid } from './StepGrid'
import { FIRST_PATTERN } from './steps'

import type { Drums } from './drumMachine'

afterEach(cleanup)

const machine = (playing: number | null) => {
  const drums = {
    playing,
    pattern: FIRST_PATTERN,
    setPattern: vi.fn(),
    setStep: vi.fn(),
    step: () => null,
    toggleTrack: vi.fn(),
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return drums as unknown as Drums & typeof drums
}

test('shows the pattern on its keys', () => {
  render(<StepGrid drums={machine(STEPS)} />)
  expect(screen.getByRole('button', { name: 'Kick step 5' }).ariaPressed).toBe(
    'true',
  )
  expect(screen.getByRole('button', { name: 'Kick step 6' }).ariaPressed).toBe(
    'false',
  )
})

test('sets a step and starts the Steps loop when another loop plays', () => {
  const drums = machine(0)
  render(<StepGrid drums={drums} />)
  fireEvent.click(screen.getByRole('button', { name: 'Clap step 8' }))
  expect(drums.setStep).toHaveBeenCalledWith(1, 7, true)
  expect(drums.toggleTrack).toHaveBeenCalledWith(STEPS)
})

test('leaves the Steps loop playing while it edits it', () => {
  const drums = machine(STEPS)
  render(<StepGrid drums={drums} />)
  fireEvent.click(screen.getByRole('button', { name: 'Kick step 1' }))
  expect(drums.setStep).toHaveBeenCalledWith(0, 0, false)
  expect(drums.toggleTrack).not.toHaveBeenCalled()
})

test('resets to the first pattern only once the pattern has changed', () => {
  render(<StepGrid drums={machine(STEPS)} />)
  expect(screen.getByRole('button', { name: 'Reset steps' })).toHaveProperty(
    'disabled',
    true,
  )
})

test('draws a run of steps along a drag', () => {
  const drums = machine(STEPS)
  render(<StepGrid drums={drums} />)
  const key = (n: number) =>
    screen.getByRole('button', { name: `Hat step ${n}` })
  fireEvent.pointerDown(key(1), { button: 0, buttons: 1 })
  fireEvent.pointerEnter(key(2), { buttons: 1 })
  fireEvent.pointerEnter(key(3), { buttons: 1 })
  fireEvent.pointerUp(window)
  fireEvent.pointerEnter(key(4), { buttons: 0 })
  // Step 3 is lit already, so the drag leaves it as it is.
  expect(drums.setStep.mock.calls).toEqual([
    [2, 0, true],
    [2, 1, true],
  ])
})
