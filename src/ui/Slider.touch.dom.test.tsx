import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { Slider } from './Slider'

beforeEach(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media === '(pointer: coarse)',
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  HTMLElement.prototype.setPointerCapture = () => {}
  vi.spyOn(HTMLInputElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 24 }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture')
})

function mount() {
  const onChange = vi.fn()
  const onBegin = vi.fn()
  const { container } = render(
    <Slider
      label="noise"
      unit=""
      min={0}
      max={1}
      step={0.01}
      value={0.5}
      defaultValue={0}
      onChange={onChange}
      onBegin={onBegin}
    />,
  )
  const input = container.querySelector('input[type=range]')
  const track = input?.parentElement
  if (track == null) throw new Error('the row drew no track')
  return { track, onChange, onBegin }
}

const touch = { pointerId: 7, pointerType: 'touch', isPrimary: true }

test('a finger that lands on the track and lifts leaves the value alone', () => {
  const { track, onChange, onBegin } = mount()
  fireEvent.pointerDown(track, { ...touch, clientX: 20, clientY: 10 })
  fireEvent.pointerUp(track, { ...touch, clientX: 20, clientY: 10 })
  expect(onChange).not.toHaveBeenCalled()
  expect(onBegin).not.toHaveBeenCalled()
})

test('a vertical swipe that starts on the track leaves the value alone', () => {
  const { track, onChange } = mount()
  fireEvent.pointerDown(track, { ...touch, clientX: 20, clientY: 100 })
  fireEvent.pointerMove(track, { ...touch, clientX: 24, clientY: 80 })
  fireEvent.pointerCancel(track, { ...touch, clientX: 24, clientY: 80 })
  expect(onChange).not.toHaveBeenCalled()
})

test('a sideways drag moves the value to the finger', () => {
  const { track, onChange, onBegin } = mount()
  fireEvent.pointerDown(track, { ...touch, clientX: 100, clientY: 10 })
  fireEvent.pointerMove(track, { ...touch, clientX: 150, clientY: 12 })
  expect(onBegin).toHaveBeenCalledOnce()
  expect(onChange).toHaveBeenLastCalledWith(0.75)
})

test('a mouse press on a touch screen still jumps to the pointer', () => {
  const { track, onChange } = mount()
  fireEvent.pointerDown(track, {
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    clientX: 50,
    clientY: 10,
  })
  expect(onChange).toHaveBeenLastCalledWith(0.25)
})
