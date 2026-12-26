import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { LabDrawing } from './LabDiagram'
import { WheelHands } from './WheelHands'

import type { Controls } from '../core/controls'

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

const mount = () => {
  const seen: Controls[] = []
  const { container } = render(
    <LabDrawing
      name="wheel"
      start={DEFAULT_CONTROLS}
      onChange={controls => seen.push(controls)}
    >
      <svg>
        <WheelHands
          cx={100}
          cy={100}
          radius={50}
          hue={241}
          accept={40}
          hueKey="bKeyHueDeg"
          acceptKey="bKeyAcceptDeg"
        />
      </svg>
    </LabDrawing>,
  )
  return { disk: container.querySelector('svg > circle')!, seen }
}

describe('the hands on a hue wheel', () => {
  test('a press anywhere on the disk turns the key to that hue, and a drag follows', () => {
    const { disk, seen } = mount()
    fireEvent.pointerDown(disk, { clientX: 100, clientY: 70 })
    fireEvent.pointerMove(disk, { clientX: 70, clientY: 100 })
    expect(seen.map(c => c.bKeyHueDeg)).toEqual([90, 180])
  })

  test('a press on the hub turns nothing', () => {
    const { disk, seen } = mount()
    fireEvent.pointerDown(disk, { clientX: 103, clientY: 98 })
    expect(seen).toEqual([])
  })

  test('the arrow keys turn the hue and open the slice', () => {
    const { seen } = mount()
    fireEvent.keyDown(screen.getByRole('slider', { name: 'key hue' }), {
      key: 'ArrowRight',
    })
    expect(seen.at(-1)!.bKeyHueDeg).toBe(243)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'acceptance' }), {
      key: 'ArrowUp',
    })
    expect(seen.at(-1)!.bKeyAcceptDeg).toBe(42)
  })
})
