import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { DrumKeys } from './DrumKeys'

afterEach(cleanup)

const drums = (playing: number | null) => ({
  playing,
  started: playing !== null,
  wired: false,
  kick: () => 0,
  toggleTrack: vi.fn(),
  thump: vi.fn(),
})

test('stops the playing loop from Off and leaves a chosen loop playing', () => {
  const machine = drums(0)
  render(<DrumKeys drums={machine} />)
  const radio = (name: string) => screen.getByRole('radio', { name })
  expect(radio('Techno').getAttribute('aria-checked')).toBe('true')
  fireEvent.click(radio('Techno'))
  expect(machine.toggleTrack).not.toHaveBeenCalled()
  fireEvent.click(radio('Breakbeat'))
  expect(machine.toggleTrack).toHaveBeenLastCalledWith(1)
  fireEvent.click(radio('Off'))
  expect(machine.toggleTrack).toHaveBeenLastCalledWith(0)
})

test('leaves the loops stopped when Off is chosen again', () => {
  const machine = drums(null)
  render(<DrumKeys drums={machine} />)
  fireEvent.click(screen.getByRole('radio', { name: 'Off' }))
  expect(machine.toggleTrack).not.toHaveBeenCalled()
})
