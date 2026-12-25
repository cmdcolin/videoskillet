import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { isSwipe, REST_MS, usePress } from './usePress'

const heard = vi.fn<(step: string, y: number) => void>()

function Surface({
  many = false,
  eager = false,
}: {
  many?: boolean
  eager?: boolean
}) {
  const { ref, handlers } = usePress<HTMLDivElement>({
    many,
    eager,
    down: at => heard('down', at.clientY),
    move: at => heard('move', at.clientY),
    up: at => heard('up', at.clientY),
    cancel: at => heard('cancel', at.clientY),
  })
  return (
    <div ref={ref} data-testid="surface" {...handlers}>
      <span data-grip data-testid="grip" />
    </div>
  )
}

const TOUCH = { pointerId: 1, pointerType: 'touch', button: 0 }
const steps = () => heard.mock.calls.map(([step]) => step)

// How far the page can still scroll, up and down.
const page = (above: number, below: number) => {
  const el = document.documentElement
  Object.defineProperty(document, 'scrollingElement', {
    configurable: true,
    value: el,
  })
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: 100 })
  Object.defineProperty(el, 'scrollHeight', {
    configurable: true,
    value: 100 + above + below,
  })
  Object.defineProperty(el, 'scrollTop', { configurable: true, value: above })
}

// Moves the finger, and answers whether the page was left free to scroll.
const swipe = (el: Element, x: number, y: number) => {
  fireEvent.pointerMove(el, { ...TOUCH, clientX: x, clientY: y })
  return fireEvent.touchMove(el, {
    targetTouches: [{ clientX: x, clientY: y }],
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  heard.mockClear()
  HTMLElement.prototype.setPointerCapture = vi.fn()
  page(500, 500)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('a quick swipe up scrolls the page and never reaches the surface', () => {
  render(<Surface />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  expect(swipe(el, 52, 30)).toBe(true)
  fireEvent.pointerCancel(el, TOUCH)
  act(() => void vi.advanceTimersByTime(REST_MS * 2))
  expect(steps()).toEqual([])
})

test('a sideways move takes the surface from where the finger landed', () => {
  render(<Surface />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  expect(swipe(el, 70, 52)).toBe(false)
  expect(heard.mock.calls).toEqual([
    ['down', 50],
    ['move', 52],
  ])
  expect(swipe(el, 70, 10)).toBe(false)
})

test('a finger that rests takes the surface, and then moves it any way', () => {
  render(<Surface />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  expect(steps()).toEqual([])
  act(() => void vi.advanceTimersByTime(REST_MS + 20))
  expect(steps()).toEqual(['down'])
  expect(swipe(el, 50, 20)).toBe(false)
  fireEvent.pointerUp(el, TOUCH)
  expect(steps()).toEqual(['down', 'move', 'up'])
})

test('a swipe that is late to arrive still scrolls the page', () => {
  render(<Surface />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  const landed = performance.now()
  // The timer goes off, and the move that was waiting behind it comes next.
  act(() => void vi.advanceTimersByTime(REST_MS + 1))
  expect(steps()).toEqual([])
  const late = createEvent.touchMove(el, {
    targetTouches: [{ clientX: 52, clientY: 30 }],
  })
  Object.defineProperty(late, 'timeStamp', { value: landed + 60 })
  expect(fireEvent(el, late)).toBe(true)
  act(() => void vi.advanceTimersByTime(REST_MS))
  expect(steps()).toEqual([])
})

test('a tap lands before the rest is over', () => {
  render(<Surface />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  fireEvent.pointerUp(el, { ...TOUCH, clientX: 50, clientY: 50 })
  expect(steps()).toEqual(['down', 'up'])
})

test('a finger on the grip, or a mouse, takes the surface at once', () => {
  render(<Surface />)
  fireEvent.pointerDown(screen.getByTestId('grip'), TOUCH)
  expect(steps()).toEqual(['down'])
  expect(swipe(screen.getByTestId('grip'), 0, 80)).toBe(false)
  fireEvent.pointerUp(screen.getByTestId('grip'), TOUCH)
  heard.mockClear()
  fireEvent.pointerDown(screen.getByTestId('surface'), {
    pointerId: 2,
    pointerType: 'mouse',
    button: 0,
  })
  expect(steps()).toEqual(['down'])
})

test('a swipe takes the surface where the page has nowhere to scroll', () => {
  page(0, 0)
  render(<Surface />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  expect(swipe(el, 50, 20)).toBe(false)
  expect(steps()).toEqual(['down', 'move'])
})

test('a second finger is left out, unless the surface plays with many', () => {
  const second = { ...TOUCH, pointerId: 2 }
  const { rerender } = render(<Surface />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, TOUCH)
  fireEvent.pointerDown(el, second)
  act(() => void vi.advanceTimersByTime(REST_MS + 20))
  fireEvent.pointerMove(el, second)
  expect(steps()).toEqual(['down'])
  fireEvent.pointerUp(el, TOUCH)
  heard.mockClear()
  rerender(<Surface many />)
  fireEvent.pointerDown(el, TOUCH)
  fireEvent.pointerDown(el, second)
  expect(steps()).toEqual(['down', 'down'])
})

test('a page with nowhere to scroll takes a touch at once', () => {
  page(0, 0)
  render(<Surface />)
  fireEvent.pointerDown(screen.getByTestId('surface'), TOUCH)
  expect(steps()).toEqual(['down'])
})

test('an eager surface takes a touch at once and gives a swipe back', () => {
  render(<Surface eager />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  expect(steps()).toEqual(['down'])
  expect(swipe(el, 52, 30)).toBe(true)
  expect(steps().at(-1)).toBe('cancel')
  fireEvent.pointerCancel(el, TOUCH)
  expect(steps().filter(step => step === 'cancel')).toHaveLength(1)
})

test('an eager surface keeps a finger that moved sideways first', () => {
  render(<Surface eager />)
  const el = screen.getByTestId('surface')
  fireEvent.pointerDown(el, { ...TOUCH, clientX: 50, clientY: 50 })
  swipe(el, 60, 52)
  expect(swipe(el, 60, 10)).toBe(false)
  fireEvent.pointerUp(el, TOUCH)
  expect(steps()).not.toContain('cancel')
})

test('a slow move is not a swipe', () => {
  const from = { clientX: 0, clientY: 0, timeStamp: 0 }
  expect(isSwipe(from, { clientX: 2, clientY: 20, timeStamp: 40 })).toBe(true)
  expect(isSwipe(from, { clientX: 20, clientY: 2, timeStamp: 40 })).toBe(false)
  expect(isSwipe(from, { clientX: 2, clientY: 20, timeStamp: REST_MS })).toBe(
    false,
  )
})
