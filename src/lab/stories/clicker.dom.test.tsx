import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { fakeEngine, storyProps } from '../fakeEngine'
import { NoticeContext, PICTURE_FAILED } from '../notice'
import { DARK } from '../power'
import { ClickerPanel } from './clicker'

const tapes = vi.hoisted(() => ({
  tune: (_channel: number): Promise<{ url: string; src: string }> =>
    new Promise(() => {}),
}))

vi.mock('../tuner', () => ({
  tuner: () => ({
    tune: (channel: number) => tapes.tune(channel),
    take: () => new Promise(() => {}),
    once: () => new Promise(() => {}),
    prime: () => {},
    release: () => {},
    dispose: () => {},
  }),
}))

vi.mock('../smack', () => ({ primeSmack: () => {}, smack: () => {} }))

beforeEach(() => {
  history.replaceState(null, '', location.pathname)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  tapes.tune = () => new Promise(() => {})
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

const pressOn = (target: Element, init: KeyboardEventInit) => {
  const e = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  })
  act(() => {
    target.dispatchEvent(e)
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

  test('leaves arrows and Backspace on other parts of the page alone', () => {
    render(
      <>
        <button type="button">How it works</button>
        <ClickerPanel {...storyProps(fakeEngine())} />
      </>,
    )
    const outside = screen.getByRole('button', { name: 'How it works' })
    for (const key of ['ArrowUp', 'ArrowDown', 'Backspace', '5'])
      expect(pressOn(outside, { key })).toBe(false)
    const listing = screen.getByRole('button', { name: /Cartoons/ })
    expect(listing.getAttribute('aria-current')).toBe('true')
    expect(pressOn(listing, { key: 'ArrowUp' })).toBe(true)
    expect(
      screen.getByRole('button', { name: /VCR/ }).getAttribute('aria-current'),
    ).toBe('true')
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
    tapes.tune = () => Promise.reject(new Error('offline'))
    render(
      <NoticeContext value={notice}>
        <ClickerPanel {...storyProps(fakeEngine())} />
      </NoticeContext>,
    )
    await act(() => Promise.resolve())
    expect(notice).toHaveBeenLastCalledWith(PICTURE_FAILED)
    tapes.tune = () =>
      Promise.resolve({ url: 'cartoon.mp4', src: 'blob:cartoon' })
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

describe('the decoder box', () => {
  test('dims off channel 13, and a press there tunes to 13 and switches on', () => {
    const engine = fakeEngine()
    render(<ClickerPanel {...storyProps(engine)} />)
    const knob = screen.getByRole('slider', { name: 'Decoder' })
    expect(knob.closest('figure')?.dataset.idle).toBe('true')
    fireEvent.pointerDown(knob)
    expect(
      screen
        .getByRole('button', { name: /Premium/ })
        .getAttribute('aria-current'),
    ).toBe('true')
    expect(knob.closest('figure')?.dataset.idle).toBe('false')
    expect(knob.getAttribute('aria-valuetext')).toMatch(/^On/)
    expect(engine.getControls().decoderDb).toBeGreaterThan(0)
  })
})

describe('the throws', () => {
  test('the head drum is there only on the VCR channel', () => {
    history.replaceState(null, '', '#ch=3')
    const engine = fakeEngine()
    render(<ClickerPanel {...storyProps(engine)} />)
    const drum = screen.getByRole('button', { name: 'Drag the head drum' })
    expect(drum.getAttribute('aria-keyshortcuts')).toBe('S')
    press({ key: 's' })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      peak: { shuttleX: 0 },
      held: true,
    })
    cleanup()
    history.replaceState(null, '', '#ch=2')
    render(<ClickerPanel {...storyProps(fakeEngine())} />)
    expect(screen.queryByRole('button', { name: 'Drag the head drum' })).toBe(
      null,
    )
    expect(
      screen.getByRole('button', { name: 'Drop vertical hold' }),
    ).toBeTruthy()
  })
})
