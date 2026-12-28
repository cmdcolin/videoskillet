import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { PulledtapePanel, PulledtapeStage } from './pulledtape'

afterEach(() => {
  flushParams()
  cleanup()
  location.hash = ''
})

const open = (rest = '', onBackdrop = false) => {
  location.hash = `#story=pulledtape${rest}`
  const engine = fakeEngine()
  const props = storyProps(engine, { onBackdrop })
  render(
    <>
      <PulledtapeStage {...props} />
      <PulledtapePanel {...props} />
    </>,
  )
  return engine
}

describe('the pulled tape', () => {
  test('opens on strips that slip by themselves with her face whole', () => {
    expect(open().getControls()).toMatchObject({
      looseOn: 1,
      loosePull: 14,
      looseUnevenUs: 34,
      looseAt: 0.42,
      looseSlip: 0,
      looseTint: 0,
    })
  })

  test('a link opens on everything it was shared with', () => {
    const engine = open('&pull=chunks&pad=7,20.16&slip=kick&tint=0.5&whole=0.8')
    expect(engine.getControls()).toMatchObject({
      loosePull: 7,
      looseUnevenUs: 20.16,
      looseSlip: 1,
      looseTint: 0.5,
      looseAt: 0.8,
    })
  })

  test('a preset brings its tint and leaves the kick and the whole part', () => {
    const engine = open('&slip=kick&whole=0.8')
    fireEvent.click(screen.getByRole('radio', { name: 'tinted strips' }))
    expect(engine.getControls()).toMatchObject({
      looseTint: 0.3,
      looseSlip: 1,
      looseAt: 0.8,
    })
    fireEvent.click(screen.getByRole('radio', { name: 'threads' }))
    expect(engine.getControls()).toMatchObject({ looseTint: 0, loosePull: 40 })
  })

  test('the strips can be slipped by hand once they wait for the kick', () => {
    const engine = open()
    expect(screen.queryByRole('button', { name: 'Slip now' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'on the kick' }))
    fireEvent.click(screen.getByRole('button', { name: 'Slip now' }))
    expect(engine.audioState.strikeByHand).toHaveBeenCalledOnce()
  })

  test.each([
    ['its own portrait', true, 1],
    ['any other picture, which could flash', false, 0.2],
  ])(
    'tinting every strip clips the guns on %s',
    (_on, portrait, matrixClip) => {
      const engine = open('', portrait)
      fireEvent.keyDown(window, { key: 's' })
      expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
        held: true,
        peak: { looseTint: 1, chromaGain: 8, crtSat: 3, matrixClip },
      })
    },
  )

  test('putting it back together lines the strips up in their own colours', () => {
    const engine = open('&pull=tinted')
    fireEvent.keyDown(window, { key: 'd' })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      held: true,
      peak: { looseUnevenUs: 0, looseTint: 0 },
    })
  })

  test('the drawing of the tape follows the presets, and a drag on it pulls', () => {
    const engine = open()
    const tape = () => screen.getByRole('img', { name: /tracks of the tape/ })
    expect(tape().getAttribute('aria-label')).toContain('crosses 14 tracks')
    fireEvent.click(screen.getByRole('radio', { name: 'big chunks' }))
    expect(tape().getAttribute('aria-label')).toContain('crosses 5 tracks')
    Object.defineProperty(tape(), 'clientWidth', { value: 400 })
    fireEvent.pointerDown(tape(), { pointerId: 1, clientX: 0, button: 0 })
    fireEvent.pointerMove(tape(), { pointerId: 1, clientX: 100, buttons: 1 })
    expect(engine.getControls().loosePull).toBe(17)
  })

  test('the arrow keys move the part that stays whole', () => {
    const engine = open()
    fireEvent.keyDown(screen.getByRole('slider', { name: /stays whole/ }), {
      key: 'ArrowDown',
    })
    expect(engine.getControls().looseAt).toBeCloseTo(0.44)
  })

  test('only the wandering preset moves it by itself', () => {
    const engine = open('&pull=wander')
    expect(engine.getModSlots()).toMatchObject([{ target: 'looseAt' }])
    fireEvent.click(screen.getByRole('radio', { name: 'big chunks' }))
    expect(engine.getModSlots()).toEqual([])
  })
})
