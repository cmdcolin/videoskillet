import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'
import { ControlsContext, ControlStoreContext } from './ControlsContext'
import { barPosition } from './deckModel'
import { TBar } from './TBar'

import type { ControlKey, Controls } from '../core/controls'
import type { ControlsApi } from './ControlsContext'

// A key on the bar takes it back from a running auto-take, as a pointer on it
// does: the take's next frame must not overwrite where the key put it.

const frames = new Map<number, FrameRequestCallback>()
let nextFrame = 0

beforeEach(() => {
  frames.clear()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    nextFrame += 1
    frames.set(nextFrame, cb)
    return nextFrame
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: false,
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const runFrames = (at: number) => {
  const due = [...frames.values()]
  frames.clear()
  for (const cb of due) cb(at)
}

function mount() {
  const listeners = new Listeners()
  let board: Controls = { ...DEFAULT_CONTROLS, bGain: 0, aGain: 1 }
  const store = { subscribe: listeners.subscribe, get: () => board }
  const written = new Set<ControlKey>()
  const set = (key: ControlKey, value: number) => {
    board = { ...board, [key]: value }
    listeners.emit()
  }
  const writeControl = (key: ControlKey, value: number) => {
    written.add(key)
    set(key, value)
  }
  const api = new Proxy(
    { writeControl },
    { get: (t, k) => (k in t ? t[k as keyof typeof t] : () => {}) },
  ) as unknown as ControlsApi
  render(
    <ControlStoreContext value={store}>
      <ControlsContext value={api}>
        <TBar />
      </ControlsContext>
    </ControlStoreContext>,
  )
  return { position: () => barPosition(board), set, written }
}

test('a key on the bar stops a running auto-take', () => {
  const { position } = mount()
  fireEvent.click(screen.getByText('take'))
  runFrames(performance.now())
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' })
  runFrames(performance.now() + 60_000)
  expect(position()).toBe(0)
  expect(screen.getByText('take')).toBeDefined()
})

test('an auto-take writes only the faders it moves', () => {
  const { position, written } = mount()
  fireEvent.click(screen.getByText('take'))
  runFrames(performance.now() + 60_000)
  expect(position()).toBe(1)
  expect([...written].toSorted()).toEqual(['aGain', 'bGain'])
})

test('an auto-take lets go when something else moves the bar', () => {
  const { position, set } = mount()
  fireEvent.click(screen.getByText('take'))
  runFrames(performance.now() + 300)
  expect(position()).toBeGreaterThan(0)
  act(() => set('bGain', 0))
  act(() => runFrames(performance.now() + 60_000))
  expect(position()).toBe(0)
  expect(screen.getByText('take')).toBeDefined()
})
