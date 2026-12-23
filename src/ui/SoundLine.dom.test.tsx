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
}

function mount({ mode = 'file', controls = {}, error = null }: Setup = {}) {
  const audio = new AudioState()
  const board = { ...DEFAULT_CONTROLS, ...controls }
  const onMove = vi.fn()
  render(
    <ControlStoreContext
      value={{ subscribe: () => () => {}, get: () => board }}
    >
      <ModSlotsContext
        value={{ slots: [], master: 1 } as unknown as ModSlotsApi}
      >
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

  test('offers to move a picture that nothing is patched into', () => {
    const { onMove } = mount()
    const button = move()
    if (button === null) throw new Error('no button')
    fireEvent.click(button)
    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({ audioRoll: 5, audioTear: 400 }),
    )
  })

  test('names what the sound moves, and offers nothing over it', () => {
    mount({ controls: { audioRoll: 2, audioHueDeg: 30 } })
    expect(screen.getByRole('status').textContent).toBe(
      'sound moves vertical hold, hue.',
    )
    expect(move()).toBeNull()
  })

  test('says so when the input has been silent for a few seconds', () => {
    vi.useFakeTimers()
    const { audio } = mount({ mode: 'mic' })
    act(() => {
      vi.advanceTimersByTime(3500)
    })
    expect(screen.getByRole('status').textContent).toContain(
      'no sound is reaching the microphone',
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
