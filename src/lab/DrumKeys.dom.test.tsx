import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { DrumKeys } from './DrumKeys'

afterEach(cleanup)

const drums = (playing: number | null, ownName = '') => ({
  playing,
  chosen: 0,
  started: playing !== null,
  wired: false,
  ownName,
  inputs: [] as { id: string; label: string }[],
  micId: '',
  sharing: false,
  pickInput: vi.fn(),
  shareTab: vi.fn(),
  kick: () => 0,
  stop: vi.fn(),
  toggleTrack: vi.fn(),
  openOwn: vi.fn(),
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

test('asks for a file before Audio file can play', () => {
  const machine = drums(null)
  const view = render(<DrumKeys drums={machine} />)
  const input = view.container.querySelector('input[type=file]')!
  const asked = vi.spyOn(input as HTMLInputElement, 'click')
  fireEvent.click(screen.getByRole('radio', { name: 'Audio file' }))
  expect(asked).toHaveBeenCalledTimes(1)
  expect(machine.toggleTrack).not.toHaveBeenCalled()
})

test('plays a picked file from its key and names it', () => {
  const machine = drums(null, 'song.mp3')
  render(<DrumKeys drums={machine} />)
  fireEvent.click(screen.getByRole('radio', { name: 'Audio file' }))
  expect(machine.toggleTrack).toHaveBeenLastCalledWith(2)
  expect(screen.getByRole('button', { name: 'song.mp3' })).toBeTruthy()
})

test("shows how to get the computer's own sound while Mic is on", () => {
  const machine = {
    ...drums(3),
    inputs: [
      { id: 'mic', label: 'Built-in microphone' },
      { id: 'loop', label: 'BlackHole 2ch' },
    ],
    micId: 'mic',
  }
  render(<DrumKeys drums={machine} />)
  fireEvent.click(screen.getByRole('radio', { name: 'Mac' }))
  expect(screen.getByText(/BlackHole 2ch driver/)).toBeTruthy()
  fireEvent.click(screen.getByRole('radio', { name: 'Windows' }))
  expect(screen.getByText(/Stereo Mix and choose Enable/)).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: 'Input' }), {
    target: { value: 'loop' },
  })
  expect(machine.pickInput).toHaveBeenLastCalledWith('loop')
})

test('opens the computer-sound steps from their own button', () => {
  render(<DrumKeys drums={drums(0)} />)
  const open = screen.getByRole('button', { name: 'Use your computer’s sound' })
  expect(screen.queryByRole('radiogroup', { name: 'Your computer' })).toBeNull()
  fireEvent.click(open)
  expect(screen.getByRole('radiogroup', { name: 'Your computer' })).toBeTruthy()
  expect(open.getAttribute('aria-expanded')).toBe('true')
})
