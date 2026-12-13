import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { ClickerPanel } from './clicker'

vi.mock('../tuner', () => ({
  tuner: () => ({
    take: () => new Promise(() => {}),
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
