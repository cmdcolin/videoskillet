// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { Platter } from './Platter'
import { BPM } from './recordPlayer'

const BEAT = 60_000 / BPM
const FRAME = 16

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'performance',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'setTimeout',
      'clearTimeout',
    ],
  })
  HTMLElement.prototype.setPointerCapture = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name: `${name} on the record` }))

const deck = () => {
  const heard: { at: number; by: number | null }[] = []
  const onGrab = vi.fn()
  render(
    <Platter
      ref={createRef()}
      onHand={by => heard.push({ at: performance.now(), by })}
      onGrab={onGrab}
    />,
  )
  const disc = screen.getByRole('application')
  vi.spyOn(disc, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 200, 200),
  )
  const at = (turns: number) => ({
    clientX: 100 + 90 * Math.sin(2 * Math.PI * turns),
    clientY: 100 - 90 * Math.cos(2 * Math.PI * turns),
  })
  return {
    disc,
    heard,
    onGrab,
    grab: () => fireEvent.pointerDown(disc, at(0)),
    // Turns the record that far from where the hand went on, in 200 ms.
    drag: (turns: number) => {
      for (let i = 1; i <= 10; i++) {
        wait(20)
        fireEvent.pointerMove(disc, at((turns * i) / 10))
      }
    },
    letGo: () => fireEvent.pointerUp(disc),
    // When each hand went on, and how long it stayed.
    hands: () => {
      const hands: { on: number; ms: number }[] = []
      let on: number | null = null
      for (const { at: when, by } of heard) {
        if (by !== null) on ??= when
        else if (on !== null) {
          hands.push({ on, ms: when - on })
          on = null
        }
      }
      return hands
    },
  }
}

test('a looped scratch keeps the hand on while it holds the record still', () => {
  const { grab, drag, letGo, heard, hands } = deck()
  press('Loop a scratch')
  grab()
  drag(0.2)
  wait(600)
  letGo()
  press('Stop recording')
  heard.length = 0
  wait(BEAT * 5)
  expect(Math.abs(hands()[0]!.ms - 800)).toBeLessThanOrEqual(FRAME)
  expect(Math.max(...heard.map(({ by }) => by ?? 0))).toBeCloseTo(0.2)
})

test('a tap of an arrow key loops', () => {
  const { disc, heard, hands } = deck()
  press('Loop a scratch')
  fireEvent.keyDown(disc, { key: 'ArrowLeft' })
  wait(300)
  press('Stop recording')
  heard.length = 0
  wait(BEAT * 3)
  expect(Math.abs(hands()[0]!.ms - 160)).toBeLessThanOrEqual(FRAME)
})

test.each([100, 250, 370, 900])(
  'a looped scratch comes back on the beat it was played on, with the button pressed %i ms after',
  late => {
    const { grab, drag, letGo, heard, hands } = deck()
    press('Loop a scratch')
    const played = performance.now()
    grab()
    drag(0.2)
    letGo()
    wait(late)
    press('Stop recording')
    heard.length = 0
    wait(BEAT * 4)
    expect(hands().length).toBeGreaterThan(2)
    for (const { on } of hands()) {
      const beats = (on - played) / BEAT
      const off = (beats - Math.round(beats)) * BEAT
      expect(Math.abs(off)).toBeLessThanOrEqual(FRAME)
    }
  },
)

// From the end of a drag to the middle of the same one as it first comes round.
const MIDDLE = BEAT - 200 + 120

test('a hand put on during a looped scratch takes the record from where it is', () => {
  const { grab, drag, letGo, heard, onGrab } = deck()
  press('Loop a scratch')
  grab()
  drag(0.4)
  letGo()
  press('Stop recording')
  onGrab.mockClear()
  wait(MIDDLE)
  expect(heard.at(-1)!.by).toBeGreaterThan(0.1)
  expect(onGrab).not.toHaveBeenCalled()
  grab()
  expect(heard.slice(-2).map(({ by }) => by)).toEqual([null, 0])
  expect(onGrab).toHaveBeenCalledTimes(1)
  screen.getByRole('button', { name: 'Loop a scratch on the record' })
  wait(BEAT * 2)
  expect(heard.at(-1)!.by).toBe(0)
})

test('an arrow key during a looped scratch keeps its own hand on', () => {
  const { disc, grab, drag, letGo, heard, hands } = deck()
  press('Loop a scratch')
  grab()
  drag(0.4)
  letGo()
  press('Stop recording')
  wait(MIDDLE)
  expect(heard.at(-1)!.by).toBeGreaterThan(0.1)
  heard.length = 0
  fireEvent.keyDown(disc, { key: 'ArrowRight' })
  expect(heard.map(({ by }) => by)).toEqual([null, 1 / 12])
  wait(BEAT * 2)
  expect(hands().map(({ ms }) => ms)).toEqual([160])
})

test('a looped scratch stopped halfway lets go of the record', () => {
  const { grab, drag, letGo, heard } = deck()
  press('Loop a scratch')
  grab()
  drag(0.4)
  letGo()
  press('Stop recording')
  wait(MIDDLE)
  expect(heard.at(-1)!.by).toBeGreaterThan(0.1)
  press('Stop the loop')
  expect(heard.at(-1)!.by).toBe(null)
})
