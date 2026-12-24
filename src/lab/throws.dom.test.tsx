import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import { BEAT_MS, Throws } from './throws'

import type { Throw } from './throws'

const ROLL: Throw = {
  name: 'Drop vertical hold',
  key: 'a',
  peak: { vHold: 0, vFreqHz: 52 },
  frames: 70,
}
const FLIP: Throw = {
  name: 'Flip the polarity',
  key: 's',
  peak: { invert: 1 },
  frames: 8,
}

const setUp = () => {
  const engine = fakeEngine()
  const letGo = vi.fn()
  engine.startFault.mockImplementation(() => letGo)
  render(<Throws engine={asEngine(engine)} throws={[ROLL, FLIP]} />)
  return {
    engine,
    letGo,
    roll: screen.getByRole('button', { name: ROLL.name }),
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('a throw', () => {
  test('a tap holds the fault in for one beat and lets it go', () => {
    const { engine, letGo, roll } = setUp()
    fireEvent.pointerDown(roll, { button: 0, pointerId: 1 })
    fireEvent.pointerUp(roll, { pointerId: 1 })
    expect(engine.startFault).toHaveBeenCalledOnce()
    expect(engine.startFault.mock.calls[0]![0]).toMatchObject({
      peak: ROLL.peak,
      frames: ROLL.frames,
      held: true,
    })
    expect(letGo).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(BEAT_MS)
    })
    expect(letGo).toHaveBeenCalledOnce()
  })

  test('held down, the fault stays in until the button is let go', () => {
    const { letGo, roll } = setUp()
    fireEvent.pointerDown(roll, { button: 0, pointerId: 1 })
    act(() => {
      vi.advanceTimersByTime(BEAT_MS * 10)
    })
    expect(letGo).not.toHaveBeenCalled()
    expect(roll.className).toMatch(/thrown/)
    fireEvent.pointerUp(roll, { pointerId: 1 })
    expect(letGo).toHaveBeenCalledOnce()
    expect(roll.className).not.toMatch(/thrown/)
  })

  test('one thrown over another lets go of what the first held', () => {
    const first = vi.fn()
    const second = vi.fn()
    render(
      <Throws
        engine={asEngine(fakeEngine())}
        throws={[
          { ...ROLL, hold: () => first },
          { ...FLIP, hold: () => second },
        ]}
      />,
    )
    fireEvent.keyDown(window, { key: 'a' })
    act(() => {
      vi.advanceTimersByTime(BEAT_MS * 2)
    })
    fireEvent.keyDown(window, { key: 's' })
    expect(first).toHaveBeenCalledOnce()
    act(() => {
      vi.advanceTimersByTime(BEAT_MS * 2)
    })
    fireEvent.keyUp(window, { key: 'a' })
    expect(second).not.toHaveBeenCalled()
    fireEvent.keyUp(window, { key: 's' })
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
  })

  test('its key throws it and holds it while the key is down', () => {
    const { engine, letGo } = setUp()
    fireEvent.keyDown(window, { key: 's' })
    fireEvent.keyDown(window, { key: 's', repeat: true })
    expect(engine.startFault).toHaveBeenCalledOnce()
    expect(engine.startFault.mock.calls[0]![0].peak).toEqual(FLIP.peak)
    act(() => {
      vi.advanceTimersByTime(BEAT_MS * 4)
    })
    expect(letGo).not.toHaveBeenCalled()
    fireEvent.keyUp(window, { key: 's' })
    expect(letGo).toHaveBeenCalledOnce()
  })

  test('its key does nothing while someone types or holds a modifier', () => {
    const { engine } = setUp()
    const field = document.createElement('input')
    document.body.append(field)
    fireEvent.keyDown(field, { key: 'a' })
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true })
    expect(engine.startFault).not.toHaveBeenCalled()
    field.remove()
  })

  test('Enter on a focused throw taps it', () => {
    const { engine, letGo, roll } = setUp()
    fireEvent.click(roll, { detail: 0 })
    expect(engine.startFault).toHaveBeenCalledOnce()
    act(() => {
      vi.advanceTimersByTime(BEAT_MS)
    })
    expect(letGo).toHaveBeenCalledOnce()
  })

  test('the board keeps its settings through a throw', () => {
    const { engine, roll } = setUp()
    const before = engine.getControls()
    fireEvent.pointerDown(roll, { button: 0, pointerId: 1 })
    fireEvent.pointerUp(roll, { pointerId: 1 })
    act(() => {
      vi.advanceTimersByTime(BEAT_MS)
    })
    expect(engine.applyControls).not.toHaveBeenCalled()
    expect(engine.getControls()).toEqual(before)
  })

  test('leaving the story mid-throw clears the fault', () => {
    const { engine, roll } = setUp()
    fireEvent.pointerDown(roll, { button: 0, pointerId: 1 })
    cleanup()
    expect(engine.startFault).toHaveBeenLastCalledWith(
      expect.objectContaining({ peak: {}, frames: 1 }),
    )
  })
})
