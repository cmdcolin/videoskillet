import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { fakeEngine, storyProps } from '../fakeEngine'
import { NoticeContext, PICTURE_FAILED } from '../notice'
import { DARK } from '../power'
import { ClickerPanel } from './clicker'

const tapes = vi.hoisted(() => ({
  take: (_channel: number): Promise<{ url: string; blob: string }> =>
    new Promise(() => {}),
}))

vi.mock('../tuner', () => ({
  tuner: () => ({
    take: (channel: number) => tapes.take(channel),
    once: () => new Promise(() => {}),
    prime: () => {},
    release: () => {},
    dispose: () => {},
  }),
}))

vi.mock('../smack', () => ({ primeSmack: () => {}, smack: () => {} }))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  tapes.take = () => new Promise(() => {})
  cleanup()
  vi.restoreAllMocks()
})

const press = (init: KeyboardEventInit) => {
  const e = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  })
  act(() => {
    document.body.dispatchEvent(e)
  })
  return e.defaultPrevented
}

describe('the remote keyboard', () => {
  test('leaves Alt shortcuts to the browser', () => {
    render(<ClickerPanel {...storyProps(fakeEngine())} />)
    for (const key of ['ArrowLeft', 'ArrowRight', '1', 'Backspace', 'p'])
      expect(press({ key, altKey: true })).toBe(false)
    expect(press({ key: 'ArrowLeft' })).toBe(true)
  })

  test('takes letters with Caps Lock on', () => {
    const setOn = vi.fn()
    render(<ClickerPanel {...storyProps(fakeEngine(), { setOn })} />)
    expect(press({ key: 'P' })).toBe(true)
    expect(setOn).toHaveBeenCalled()
    for (const key of ['M', 'C', 'W']) expect(press({ key })).toBe(true)
  })

  test('leaves keys it does not use to the browser', () => {
    render(<ClickerPanel {...storyProps(fakeEngine())} />)
    for (const key of ['x', 'X', 'Tab', 'F5'])
      expect(press({ key })).toBe(false)
  })
})

describe('the notice over the picture', () => {
  test('clears when a channel comes in after one that failed', async () => {
    const notice = vi.fn<(message: string | null) => void>()
    tapes.take = () => Promise.reject(new Error('offline'))
    render(
      <NoticeContext value={notice}>
        <ClickerPanel {...storyProps(fakeEngine())} />
      </NoticeContext>,
    )
    await act(() => Promise.resolve())
    expect(notice).toHaveBeenLastCalledWith(PICTURE_FAILED)
    tapes.take = () =>
      Promise.resolve({ url: 'cartoon.mp4', blob: 'blob:cartoon' })
    press({ key: 'ArrowUp' })
    await act(() => Promise.resolve())
    expect(notice).toHaveBeenLastCalledWith(null)
  })
})

describe('the mallet', () => {
  const frames = () =>
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })

  test('stops jolting the set once the story closes', () => {
    frames()
    const engine = fakeEngine()
    const view = render(<ClickerPanel {...storyProps(engine)} />)
    press({ key: 'w' })
    view.unmount()
    engine.applyControls({ ...DEFAULT_CONTROLS })
    vi.advanceTimersByTime(32)
    expect(engine.getControls().hDetuneHz).toBe(DEFAULT_CONTROLS.hDetuneHz)
    expect(engine.getControls().bendUs).toBe(DEFAULT_CONTROLS.bendUs)
  })

  test('lets a set switched off mid-jolt collapse', () => {
    frames()
    const engine = fakeEngine()
    const view = render(<ClickerPanel {...storyProps(engine)} />)
    press({ key: 'w' })
    vi.advanceTimersByTime(50)
    view.rerender(<ClickerPanel {...storyProps(engine, { on: false })} />)
    vi.advanceTimersByTime(3000)
    expect(engine.getControls().vSize).toBeCloseTo(DARK.vSize)
  })
})
