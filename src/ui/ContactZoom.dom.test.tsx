import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { BypassContext } from './bypass'
import { CableDiagram } from './CableDiagram'
import { LabDrawing } from './LabDiagram'

import type { Controls } from '../core/controls'
import type { ReactNode } from 'react'

afterEach(cleanup)

function mount(drawing: ReactNode) {
  const writes: Controls[] = []
  render(
    <LabDrawing
      name={String(Math.random())}
      start={DEFAULT_CONTROLS}
      onChange={c => writes.push(c)}
    >
      <BypassContext value={null}>{drawing}</BypassContext>
    </LabDrawing>,
  )
  return () => writes.at(-1)
}

const plugBox = () => screen.getByRole('button', { name: 'plug controls' })

describe('the cable drawing in the panel', () => {
  test('draws the plug once its box is pressed', () => {
    mount(<CableDiagram />)
    expect(screen.queryByRole('slider', { name: 'plug looseness' })).toBeNull()
    fireEvent.click(plugBox())
    expect(screen.getByRole('slider', { name: 'plug looseness' })).toBeDefined()
  })

  test('loosens the plug and marks the shield from the drawing', () => {
    const last = mount(<CableDiagram />)
    fireEvent.click(plugBox())
    fireEvent.keyDown(screen.getByRole('slider', { name: 'plug looseness' }), {
      key: 'ArrowLeft',
    })
    expect(last()?.connectorGlitch).toBeCloseTo(0.05)
    fireEvent.click(screen.getByRole('button', { name: 'shield good contact' }))
    expect(last()?.connectorMode).toBe(2)
  })

  test('leaves the looseness to the drawing and not to a row', () => {
    mount(<CableDiagram />)
    fireEvent.click(plugBox())
    expect(
      screen.queryByRole('slider', { name: /loose connector/i }),
    ).toBeNull()
  })

  test('pulls an S-video pin from the chroma box, with no mirror node', () => {
    const last = mount(<CableDiagram />)
    fireEvent.click(screen.getByRole('button', { name: 'chroma controls' }))
    fireEvent.keyDown(screen.getByRole('slider', { name: 'luma pin' }), {
      key: 'ArrowLeft',
    })
    expect(last()?.chromaPinOnly).toBeCloseTo(0.05)
    expect(
      screen.queryByRole('button', {
        name: 'wire the lead as the mirror of its plug',
      }),
    ).toBeNull()
  })
})
