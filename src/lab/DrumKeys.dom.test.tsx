import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { benderOn } from './bender'
import { FIRST_BOARD } from './benderTunes'
import { DrumKeys } from './DrumKeys'
import { BENDER, MIC, OWN } from './drumMachine'
import { asEngine, fakeEngine } from './fakeEngine'
import { FIRST_PATTERN } from './steps'

afterEach(cleanup)

const drums = (playing: number | null, ownName = '') => ({
  bender: benderOn(asEngine(fakeEngine()).audioState, FIRST_BOARD),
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
  pattern: FIRST_PATTERN,
  setPattern: vi.fn(),
  setStep: vi.fn(),
  step: () => null,
  stepSeconds: () => null,
  bar: () => null,
  place: () => null,
  onBeat: () => () => {},
  onKick: () => () => {},
  stop: vi.fn(),
  toggleTrack: vi.fn(),
  openOwn: vi.fn(),
  playSong: vi.fn(),
  thump: vi.fn(),
})

test('re-opens its file picker from the file name once a file is loaded', () => {
  const machine = drums(null, 'song.mp3')
  const view = render(<DrumKeys drums={machine} />)
  const input = view.container.querySelector('input[type=file]')!
  const asked = vi.spyOn(input as HTMLInputElement, 'click')
  fireEvent.click(screen.getByRole('button', { name: 'song.mp3' }))
  expect(asked).toHaveBeenCalledTimes(1)
})

test('hands a picked file to the drum machine', () => {
  const machine = drums(null)
  const view = render(<DrumKeys drums={machine} />)
  const input =
    view.container.querySelector<HTMLInputElement>('input[type=file]')!
  expect(input.accept).toBe('audio/*,video/*')
  const song = new File(['x'], 'song.mp3', { type: 'audio/mpeg' })
  fireEvent.change(input, { target: { files: [song] } })
  expect(machine.openOwn).toHaveBeenCalledWith(song)
})

test("shows how to get the computer's own sound while Mic is on", () => {
  const machine = {
    ...drums(MIC),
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

test('starts the sound last chosen, and stops whatever is playing', () => {
  const machine = drums(null)
  const view = render(<DrumKeys drums={machine} play />)
  fireEvent.click(screen.getByRole('button', { name: 'Play Techno' }))
  expect(machine.toggleTrack).toHaveBeenCalledWith(0)
  const running = drums(0)
  view.rerender(<DrumKeys drums={running} play />)
  fireEvent.click(screen.getByRole('button', { name: 'Stop the sound' }))
  expect(running.stop).toHaveBeenCalledTimes(1)
})

test('offers the first loop when a link names a file this page does not have', () => {
  render(<DrumKeys drums={{ ...drums(null), chosen: OWN }} play />)
  expect(screen.getByRole('button', { name: 'Play Techno' })).toBeTruthy()
  cleanup()
  render(<DrumKeys drums={{ ...drums(null, 'song.mp3'), chosen: OWN }} play />)
  expect(screen.getByRole('button', { name: 'Play your file' })).toBeTruthy()
})

test('starts Bender again when that was the last sound', () => {
  const machine = { ...drums(null), chosen: BENDER }
  render(<DrumKeys drums={machine} play />)
  fireEvent.click(screen.getByRole('button', { name: 'Play Bender' }))
  expect(machine.toggleTrack).toHaveBeenCalledWith(BENDER)
})
