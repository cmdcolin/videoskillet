import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { LoosecablePanel } from './loosecable'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  location.hash = ''
})

describe('the tug on the lead', () => {
  test('draws the luma pin out while A is held, and lets it back on release', () => {
    vi.useFakeTimers()
    const engine = fakeEngine()
    render(<LoosecablePanel {...storyProps(engine)} />)
    const release = vi.fn()
    engine.startFault.mockImplementation(() => release)
    fireEvent.keyDown(window, { key: 'a' })
    const plan = engine.startFault.mock.lastCall?.[0]
    expect(plan).toMatchObject({ held: true })
    expect(plan?.peak.aChromaPin).toBeGreaterThan(
      engine.getControls().aChromaPin,
    )
    fireEvent.keyUp(window, { key: 'a' })
    vi.runAllTimers()
    expect(release).toHaveBeenCalled()
  })

  test('works the RCA plug loose', () => {
    const engine = fakeEngine()
    render(<LoosecablePanel {...storyProps(engine)} />)
    fireEvent.click(screen.getByRole('radio', { name: 'RCA plug' }))
    fireEvent.pointerDown(
      screen.getByRole('button', { name: /Tug the plug/ }),
      {
        button: 0,
        pointerId: 1,
      },
    )
    expect(engine.startFault.mock.lastCall?.[0].peak).toEqual({
      aConnector: 1,
      aConnectorMode: 2,
    })
  })

  test('lets the half-seated luma pin sag and grip again, and holds a seated one', () => {
    const engine = fakeEngine()
    render(<LoosecablePanel {...storyProps(engine)} />)
    const [sag] = engine.getModSlots()
    expect(sag).toMatchObject({ target: 'aChromaPin', source: 'walk' })
    expect(sag!.depth).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('radio', { name: 'RCA plug' }))
    expect(engine.getModSlots()).toEqual([])
  })
})

describe('the pad under the lead', () => {
  test('pulls the pin of the S-video lead, and the plug of the RCA lead', () => {
    const engine = fakeEngine()
    render(<LoosecablePanel {...storyProps(engine)} />)
    const pad = () => screen.getByRole('slider', { name: 'Lead' })
    const { hvSagUs } = engine.getControls()
    fireEvent.keyDown(pad(), { key: 'ArrowLeft', shiftKey: true })
    fireEvent.keyDown(pad(), { key: 'ArrowUp', shiftKey: true })
    expect(engine.getControls().aChromaPin).toBeCloseTo(0.68)
    expect(engine.getControls().hvSagUs).toBe(hvSagUs + 5)
    fireEvent.click(screen.getByRole('button', { name: 'Reset lead' }))
    expect(engine.getControls().hvSagUs).toBe(hvSagUs)
    fireEvent.click(screen.getByRole('radio', { name: 'RCA plug' }))
    fireEvent.keyDown(pad(), { key: 'ArrowLeft', shiftKey: true })
    expect(engine.getControls().aConnector).toBeCloseTo(0.75)
  })
})
