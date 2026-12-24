import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { DishPanel } from './dish'

afterEach(() => {
  flushParams()
  cleanup()
  location.hash = ''
})

const open = (hash = '#story=dish') => {
  location.hash = hash
  const engine = fakeEngine()
  render(<DishPanel {...storyProps(engine)} />)
  return { engine, pad: screen.getByRole('slider', { name: 'Receiver' }) }
}

describe('the satellite dish', () => {
  test('opens tuned off the satellite, with the kick on the tuning', () => {
    const { engine } = open()
    expect(engine.getControls()).toMatchObject({ dishOn: 1, dishOffMHz: 3.8 })
    expect(engine.getModSlots()).toMatchObject([
      { target: 'dishOffMHz', source: 'hit' },
    ])
  })

  test('the pad steers the tuning and the noise', () => {
    const { engine, pad } = open()
    fireEvent.keyDown(pad, { key: 'ArrowLeft' })
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    expect(engine.getControls().dishOffMHz).toBeCloseTo(3.75)
    expect(engine.getControls().dishSnow).toBeCloseTo(0.31)
  })

  test('a link opens on the tuning it was shared with', () => {
    const { engine } = open('#story=dish&dish=drifting&pad=-2,0.5')
    expect(engine.getControls()).toMatchObject({
      dishOffMHz: -2,
      dishSnow: 0.5,
    })
  })

  test('another preset starts from its own tuning and takes the last one off', () => {
    const { engine, pad } = open('#story=dish&dish=loop')
    fireEvent.keyDown(pad, { key: 'ArrowLeft' })
    fireEvent.click(screen.getByRole('radio', { name: 'drifting satellite' }))
    expect(engine.getControls()).toMatchObject({ dishOffMHz: -3, fbMix: 0 })
  })

  test.each([
    ['a', 1],
    ['s', -1],
  ])('%s throws the tuning past one side while held', (key, side) => {
    const { engine } = open()
    fireEvent.keyDown(window, { key })
    const plan = engine.startFault.mock.lastCall?.[0]
    expect(plan).toMatchObject({ held: true })
    expect(plan!.peak.dishOffMHz! * side).toBeGreaterThanOrEqual(4)
  })
})
