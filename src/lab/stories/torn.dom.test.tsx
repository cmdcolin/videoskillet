import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { TornPanel } from './torn'

afterEach(() => {
  flushParams()
  cleanup()
  location.hash = ''
})

const open = (hash = '#story=torn') => {
  location.hash = hash
  const engine = fakeEngine()
  render(<TornPanel {...storyProps(engine)} />)
  return { engine, pad: screen.getByRole('slider', { name: 'Tear' }) }
}

describe('the torn picture', () => {
  test.each([
    ['outline', { misfireLevelIre: 60, relockPull: 0.5, cfbMix: 0 }],
    ['grain', { misfireLevelIre: 46, relockPull: 0.4, cfbMix: 0 }],
    ['paper', { misfireLevelIre: 46, relockPull: 0.3, cfbMix: 0.9 }],
  ])('%s opens tearing the bright picture', (slug, board) => {
    const { engine } = open(`#story=torn&tear=${slug}`)
    expect(engine.getControls()).toMatchObject({ misfireMode: 1, ...board })
  })

  test('the pad tears more to the right and slides the lines further up', () => {
    const { engine, pad } = open()
    fireEvent.keyDown(pad, { key: 'ArrowRight' })
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    expect(engine.getControls().misfireLevelIre).toBeCloseTo(59)
    expect(engine.getControls().relockPull).toBeCloseTo(0.51)
  })

  test('a link opens on the pad it was shared with', () => {
    const { engine } = open('#story=torn&tear=grain&pad=40,0.8')
    expect(engine.getControls()).toMatchObject({
      misfireLevelIre: 40,
      relockPull: 0.8,
    })
  })

  test('another preset takes the mixer loop off', () => {
    const { engine } = open('#story=torn&tear=paper')
    fireEvent.click(screen.getByRole('radio', { name: 'flowing grain' }))
    expect(engine.getControls()).toMatchObject({ cfbMix: 0, relockPull: 0.4 })
  })

  test.each([
    ['s', 'hDetuneHz'],
    ['d', 'vFreqHz'],
    ['f', 'cfbMix'],
  ])('%s holds its own fault', (key, control) => {
    const { engine } = open()
    fireEvent.keyDown(window, { key })
    const plan = engine.startFault.mock.lastCall?.[0]
    expect(plan).toMatchObject({ held: true })
    expect(Object.keys(plan!.peak)).toContain(control)
  })

  test('A tears it all while held', () => {
    const { engine } = open()
    fireEvent.keyDown(window, { key: 'a' })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      held: true,
      peak: { relockPull: 1 },
    })
  })
})
