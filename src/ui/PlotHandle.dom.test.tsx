import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { PlotHandle } from './PlotHandle'

vi.mock('./svgPointer', () => ({
  pointerIn: (e: { clientX: number; clientY: number }) => ({
    x: e.clientX,
    y: e.clientY,
  }),
}))

beforeEach(() => {
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.hasPointerCapture = () => true
})

afterEach(cleanup)

function mount() {
  const onMove = vi.fn()
  render(
    <svg>
      <PlotHandle
        x={50}
        y={50}
        label="peak"
        reading="1"
        value={1}
        range={{ min: 0, max: 2 }}
        onGrab={() => {}}
        onMove={onMove}
        onNudge={() => {}}
      />
    </svg>,
  )
  return { handle: screen.getByRole('slider', { name: 'peak' }), onMove }
}

describe('two handles whose touch areas overlap', () => {
  test('a press on one goes to the nearer knob', () => {
    const grabbed: string[] = []
    render(
      <svg>
        {[50, 70].map(x => (
          <PlotHandle
            key={x}
            x={x}
            y={50}
            label={`at ${x}`}
            reading="1"
            value={1}
            range={{ min: 0, max: 2 }}
            onGrab={() => grabbed.push(`at ${x}`)}
            onMove={() => {}}
            onNudge={() => {}}
          />
        ))}
      </svg>,
    )
    const [left, right] = [50, 70].map(x => {
      const el = screen.getByRole('slider', { name: `at ${x}` })
      el.getBoundingClientRect = () =>
        DOMRect.fromRect({ x: x - 22, y: 28, width: 44, height: 44 })
      return el
    })
    fireEvent.pointerDown(right!, { clientX: 56, clientY: 50 })
    fireEvent.pointerDown(right!, { clientX: 64, clientY: 50 })
    fireEvent.pointerDown(left!, { clientX: 48, clientY: 50 })
    expect(grabbed).toEqual(['at 50', 'at 70', 'at 50'])
  })
})

describe('a plot handle under the pointer', () => {
  test('moves nothing on a click, even one that jitters', () => {
    const { handle, onMove } = mount()
    fireEvent.pointerDown(handle, { clientX: 55, clientY: 50 })
    fireEvent.pointerMove(handle, { clientX: 56, clientY: 51 })
    fireEvent.pointerUp(handle, { clientX: 56, clientY: 51 })
    expect(onMove).not.toHaveBeenCalled()
  })

  test('follows a drag, including back to where it started', () => {
    const { handle, onMove } = mount()
    fireEvent.pointerDown(handle, { clientX: 50, clientY: 50 })
    fireEvent.pointerMove(handle, { clientX: 60, clientY: 50 })
    fireEvent.pointerMove(handle, { clientX: 50, clientY: 50 })
    expect(onMove.mock.calls).toEqual([[{ x: 60, y: 50 }], [{ x: 50, y: 50 }]])
  })
})
