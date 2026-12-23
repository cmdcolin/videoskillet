import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { AudioState } from '../core/signal/audiostate'
import { ControlStoreContext } from './ControlsContext'
import { ModSlotsContext } from './ModSlotsContext'
import { SoundLine } from './SoundLine'

import type { Controls } from '../core/controls'
import type { ModSlotsApi } from './ModSlotsContext'
import type { AudioMode } from './useAudio'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

interface Setup {
  mode?: AudioMode
  controls?: Partial<Controls>
  error?: string | null
  slots?: ModSlotsApi['slots']
}

function mount({
  mode = 'file',
  controls = {},
  error = null,
  slots = [],
}: Setup = {}) {
  const audio = new AudioState()
  const board = { ...DEFAULT_CONTROLS, ...controls }
  const onMove = vi.fn()
  render(
    <ControlStoreContext
      value={{ subscribe: () => () => {}, get: () => board }}
    >
      <ModSlotsContext value={{ slots, master: 1 } as unknown as ModSlotsApi}>
        <SoundLine
          mode={mode}
          audioState={audio}
          error={error}
          onMove={onMove}
          onSettings={() => {}}
        />
      </ModSlotsContext>
    </ControlStoreContext>,
  )
  return { onMove, audio }
}

const move = () =>
  screen.queryByRole('button', { name: 'move the picture with it' })

describe('the line under the source pickers', () => {
  test('is absent while no sound is picked', () => {
    mount({ mode: 'off' })
    expect(screen.queryByRole('status')).toBeNull()
  })

  const press = (setup: Setup) => {
    const { onMove } = mount(setup)
    const button = move()
    if (button === null) throw new Error('no button')
    fireEvent.click(button)
    return onMove.mock.calls[0]![0] as Partial<Controls>
  }

  test('patches the sound in and wears the tape on the clean preset', () => {
    expect(press({})).toMatchObject({ audioTear: 400, noiseIre: 3 })
  })

  test('adds no wear to a board somebody has set', () => {
    expect(press({ controls: { noiseIre: 12 } })).toEqual({
      audioRoll: 5,
      audioTear: 400,
      audioSagUs: 24,
    })
  })

  test('names what the sound drives, and offers nothing over it', () => {
    mount({ controls: { audioRoll: 2, audioHueDeg: 30 } })
    expect(screen.getByRole('status').textContent).toBe(
      'sound drives roll, hue.',
    )
    expect(move()).toBeNull()
  })

  test('counts a routing that pulls its control down', () => {
    mount({
      slots: [
        { target: 'fbMix', source: 'hit', rateHz: 1, depth: -0.55, on: true },
      ],
    })
    expect(screen.getByRole('status').textContent).toContain('sound drives')
    expect(move()).toBeNull()
  })

  test('says so when the input has been silent for a few seconds', () => {
    vi.useFakeTimers()
    const { audio } = mount({ mode: 'mic' })
    act(() => {
      vi.advanceTimersByTime(3500)
    })
    expect(screen.getByRole('status').textContent).toContain(
      'no sound from the microphone',
    )
    audio.level = 0.5
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(screen.getByRole('status').textContent).toContain(
      'nothing in the picture follows',
    )
  })

  test('puts a refused microphone in plain words', () => {
    mount({
      mode: 'off',
      error:
        'microphone unavailable: NotAllowedError: The request is not allowed',
    })
    expect(screen.getByRole('status').textContent).toContain(
      'the browser blocked the microphone',
    )
  })
})
