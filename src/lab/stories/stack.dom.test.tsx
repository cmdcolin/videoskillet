import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DeckBContext } from '../deckB'
import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { anyOn, boardOf, CIRCUITS, onCodec, STACKS } from '../stacks'
import { CLIPS } from './chromakeyClips'
import { StackPanel, StackStage } from './stack'

import type { DeckBSpec } from '../deckB'

afterEach(() => {
  cleanup()
  flushParams()
  location.hash = ''
  vi.restoreAllMocks()
})

const open = (hash = '#story=stack', spec: DeckBSpec | null = null) => {
  location.hash = hash
  const engine = fakeEngine()
  const set = vi.fn<(spec: DeckBSpec | null) => void>()
  const props = storyProps(engine)
  render(
    <DeckBContext value={{ spec, set, video: null, cutout: 'loading' }}>
      <StackStage {...props} />
      <StackPanel {...props} />
    </DeckBContext>,
  )
  return { engine: asEngine(engine), set }
}

const lit = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-pressed')

const preset = (name: string) =>
  screen.getByRole('button', { name: new RegExp(name), hidden: true })

const clip = (label: string) => CLIPS.findIndex(c => c.label === label)

const pads = () =>
  screen.queryAllByRole('slider').map(p => p.getAttribute('aria-label'))

describe('the stacks', () => {
  test('name only circuits there are, and write only their controls', () => {
    for (const { slug, on } of STACKS)
      for (const name of Object.keys(on))
        expect(
          CIRCUITS.some(c => c.slug === name),
          `${slug}: ${name}`,
        ).toBe(true)
  })

  test('come back from an address as they went in', () => {
    for (const { on } of STACKS) {
      const again = onCodec.read(onCodec.write(on))
      expect(boardOf(again!)).toEqual(boardOf(on))
    }
  })

  test('turn down a circuit there is none of', () => {
    expect(onCodec.read('ghosts;degauss')).toBeNull()
  })

  test('draw one circuit that breaks the signal, and none that clash', () => {
    for (let i = 0; i < 200; i++) {
      const on = anyOn()
      const drawn = CIRCUITS.filter(c => c.slug in on)
      expect(drawn.length).toBeGreaterThanOrEqual(2)
      expect(drawn.some(c => c.breaks)).toBe(true)
      expect(drawn.filter(c => c.sync).length).toBeLessThanOrEqual(1)
      expect(drawn.filter(c => c.fill).length).toBeLessThanOrEqual(1)
      expect(drawn.some(c => c.byHand)).toBe(false)
    }
  })
})

test('opens on a preset, with its dancer and a joystick for each circuit', () => {
  const { engine, set } = open('#story=stack&preset=torn')
  expect(set).toHaveBeenCalledWith({ kind: 'clip', clip: clip('skeleton') })
  expect(engine.getControls()).toMatchObject({ bKey: 1, misfireMode: 1 })
  expect(pads()).toEqual([
    'Black backdrop joystick',
    'Camera loop joystick',
    'Chewed tape joystick',
    'Torn lines joystick',
  ])
})

test('switches one circuit out and another in, and leaves the rest', () => {
  const { engine } = open('#story=stack&preset=torn')
  fireEvent.click(screen.getByRole('button', { name: 'Chewed tape' }))
  expect(lit('Chewed tape')).toBe('false')
  expect(engine.getControls().tbWowNs).toBe(500)
  fireEvent.click(screen.getByRole('button', { name: 'Magnet' }))
  expect(engine.getControls()).toMatchObject({ magField: 1.2, misfireMode: 1 })
  expect(pads()).toHaveLength(4)
  flushParams()
  expect(
    new URLSearchParams(location.hash.slice(1))
      .get('on')
      ?.split(';')
      .map(part => part.split('=')[0]),
  ).toEqual(['black', 'camera', 'torn', 'magnet'])
})

test('puts one thing round the dancer at a time', () => {
  const { engine } = open('#story=stack&preset=torn')
  fireEvent.click(screen.getByRole('button', { name: 'Ghosts' }))
  expect(lit('Black backdrop')).toBe('false')
  expect(engine.getControls().bKeyFill).toBe(2)
  fireEvent.click(screen.getByRole('button', { name: 'Black backdrop' }))
  expect(lit('Ghosts')).toBe('false')
  expect(engine.getControls().bKeyFill).toBe(1)
})

test('keeps the magnet where a hand left it while circuits change', () => {
  const { engine } = open('#story=stack&preset=eaten')
  fireEvent.click(screen.getByRole('button', { name: 'Magnet' }))
  act(() => void engine.applyControls({ magX: 0.2, magY: 0.8 }))
  fireEvent.click(screen.getByRole('button', { name: 'Camera loop' }))
  expect(engine.getControls()).toMatchObject({ magX: 0.2, magY: 0.8 })
  fireEvent.click(preset('Torn skeleton'))
  expect(engine.getControls()).toMatchObject({ magX: 0.5, magY: 0.5 })
})

test('leaves a reader dancing in it when the preset changes', () => {
  const { engine, set } = open('#story=stack', {
    kind: 'camera',
    stream: new EventTarget() as MediaStream,
    cut: 'person',
  })
  expect(engine.getControls().bKeySource).toBe(1)
  fireEvent.click(preset('Skater in static'))
  expect(set).not.toHaveBeenCalled()
  expect(engine.getControls().bKeySource).toBe(1)
  fireEvent.click(screen.getByRole('button', { name: 'Bring back the dancer' }))
  expect(set).toHaveBeenCalledWith({ kind: 'clip', clip: clip('skater') })
})

test('moves the dancer with the arrow keys once the magnet is out', () => {
  const { engine } = open('#story=stack&preset=static')
  fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight' })
  expect(engine.getControls().bHPosUs).toBe(1)
})

test('a joystick’s reset brings the preset back whole', () => {
  const { engine } = open('#story=stack&preset=static')
  const before = engine.getControls()
  const pad = screen.getByRole('slider', { name: /dish/i })
  const name = `Reset ${pad.getAttribute('aria-label')}`
  fireEvent.keyDown(pad, { key: 'ArrowLeft', shiftKey: true })
  expect(engine.getControls()).not.toEqual(before)
  expect(screen.getAllByText('your own')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name }))
  expect(engine.getControls()).toEqual(before)
  expect(screen.queryByText('your own')).toBeNull()
})

test('Reset position brings a dragged dancer back', () => {
  const { engine } = open('#story=stack&preset=static')
  const before = engine.getControls()
  fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight' })
  fireEvent.click(screen.getByRole('button', { name: 'Reset position' }))
  expect(engine.getControls()).toEqual(before)
})
