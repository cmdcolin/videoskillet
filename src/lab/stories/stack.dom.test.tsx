import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DeckBContext } from '../deck'
import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { MoreContext } from '../moreContext'
import { anyOn, boardOf, CIRCUITS, onCodec, STACKS } from '../stacks'
import { CLIPS } from './chromakeyClips'
import { StackPanel, StackStage } from './stack'

import type { DeckBSpec } from '../deck'
import type * as SlowTape from '../slowTape'

const asks = vi.hoisted(() => ({ lessMotion: false }))

vi.mock('../slowTape', async importOriginal => ({
  ...(await importOriginal<typeof SlowTape>()),
  useSlowTape: () => asks.lessMotion,
}))

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

afterEach(() => {
  asks.lessMotion = false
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

const preset = (name: string) => screen.getByRole('radio', { name })

const behind = (name: string) => screen.getByRole('radio', { name })

const clip = (label: string) => CLIPS.findIndex(c => c.label === label)

// The dancer shredded over black, by an address of its own.
const TORN = '#story=stack&preset=eaten&on=black;tape;torn'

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
      expect(drawn.length).toBeGreaterThanOrEqual(1)
      expect(drawn.some(c => c.breaks)).toBe(true)
      expect(drawn.filter(c => c.sync).length).toBeLessThanOrEqual(1)
      expect(drawn.filter(c => c.fill).length).toBeLessThanOrEqual(1)
      expect(drawn.some(c => c.byHand)).toBe(false)
      if ('torn' in on) expect(on).toHaveProperty('black')
      if ('dish' in on) expect(on).not.toHaveProperty('ghosts')
      expect(drawn.some(c => c.loops)).toBe(true)
    }
  })

  test('put the camera loop behind the dancer in place of the black matte', () => {
    expect(boardOf({ black: {} })).toMatchObject({ bKeyFill: 1, fbMix: 0 })
    expect(boardOf({ black: {}, camera: {} })).toMatchObject({
      bKeyFill: 0,
      fbMix: 1,
    })
  })
})

test('opens on a preset, with its dancer and a joystick for each circuit', () => {
  const { engine, set } = open('#story=stack&preset=static')
  expect(set).toHaveBeenCalledWith({ kind: 'clip', clip: clip('skater') })
  expect(engine.getControls()).toMatchObject({ bKey: 1, dishOn: 1 })
  expect(pads()).toEqual(['Camera loop joystick', 'Bad dish joystick'])
})

test('switches one circuit out and another in, and leaves the rest', () => {
  const { engine } = open(TORN)
  fireEvent.click(screen.getByRole('button', { name: 'Chewed tape' }))
  expect(lit('Chewed tape')).toBe('false')
  expect(engine.getControls().tbWowNs).toBe(500)
  fireEvent.click(screen.getByRole('button', { name: 'Magnet' }))
  expect(engine.getControls()).toMatchObject({ magField: 1.2, misfireMode: 1 })
  expect(pads()).toHaveLength(3)
  flushParams()
  expect(
    new URLSearchParams(location.hash.slice(1))
      .get('on')
      ?.split(';')
      .map(part => part.split('=')[0]),
  ).toEqual(['black', 'torn', 'magnet'])
})

test('puts a camera loop in the ghosts that shows', () => {
  const { engine } = open('#story=stack&preset=eaten')
  // These ghosts take in none of picture A, which is where the loop runs.
  expect(engine.getControls().bKeyFillMixA).toBe(0)
  expect(lit('Camera loop')).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: 'Camera loop' }))
  expect(engine.getControls()).toMatchObject({ bKeyFillMixA: 0.3, fbMix: 1 })
})

test('plays a chewed tape slowly for a reader who asks for less motion', () => {
  asks.lessMotion = true
  const { engine } = open('#story=stack&preset=eaten')
  expect(engine.getControls().timeScale).toBe(0.2)
  fireEvent.click(screen.getByRole('button', { name: 'Chewed tape' }))
  expect(engine.getControls().timeScale).toBe(1)
})

test('puts a circuit back as it was when it goes off and on again', () => {
  const { engine } = open('#story=stack&preset=eaten')
  const asPicked = engine.getControls()
  const tape = () => screen.getByRole('button', { name: 'Chewed tape' })
  fireEvent.click(tape())
  fireEvent.click(tape())
  expect(engine.getControls()).toEqual(asPicked)
  expect(
    screen
      .getByRole('radio', { name: 'Eaten tape' })
      .getAttribute('aria-checked'),
  ).toBe('true')
  fireEvent.keyDown(
    screen.getByRole('slider', { name: 'Chewed tape joystick' }),
    { key: 'ArrowUp' },
  )
  const moved = engine.getControls().tbStickNs
  expect(moved).not.toBe(asPicked.tbStickNs)
  fireEvent.click(tape())
  fireEvent.click(tape())
  expect(engine.getControls().tbStickNs).toBe(moved)
})

test('steps back through the boards before', () => {
  const { engine, set } = open(TORN)
  const undo = () => screen.queryByRole('button', { name: 'Undo' })
  expect(undo()).toBeNull()
  const first = engine.getControls()
  fireEvent.click(screen.getByRole('button', { name: 'Randomize' }))
  expect(engine.getControls()).not.toEqual(first)
  fireEvent.click(preset('Eaten tape'))
  fireEvent.click(undo()!)
  fireEvent.click(undo()!)
  expect(engine.getControls()).toEqual(first)
  expect(set).toHaveBeenCalled()
  expect((undo() as HTMLButtonElement).disabled).toBe(true)
})

test('puts one thing round the dancer at a time', () => {
  const { engine } = open(TORN)
  fireEvent.click(behind('Freeze frames'))
  expect(engine.getControls().bKeyFill).toBe(2)
  // The torn lines lose the dancer over anything but black.
  expect(lit('Torn lines')).toBe('false')
  fireEvent.click(behind('Black backdrop'))
  expect(engine.getControls().bKeyFill).toBe(1)
  fireEvent.click(behind('Picture'))
  expect(engine.getControls().bKeyFill).toBe(0)
  expect(behind('Picture').getAttribute('aria-checked')).toBe('true')
})

test('clears what covers the picture for the mixer loop', () => {
  const { engine } = open('#story=stack&preset=eaten')
  fireEvent.click(screen.getByRole('button', { name: 'Mixer loop' }))
  expect(behind('Picture').getAttribute('aria-checked')).toBe('true')
  expect(engine.getControls()).toMatchObject({ bKeyFill: 0, cfbMix: 1 })
  fireEvent.click(behind('Freeze frames'))
  expect(lit('Mixer loop')).toBe('false')
  expect(engine.getControls()).toMatchObject({ bKeyFill: 2, cfbMix: 0 })
})

test('keeps the magnet where a hand left it while circuits change', () => {
  const { engine } = open('#story=stack&preset=eaten')
  fireEvent.click(screen.getByRole('button', { name: 'Magnet' }))
  act(() => void engine.applyControls({ magX: 0.2, magY: 0.8 }))
  fireEvent.click(screen.getByRole('button', { name: 'Camera loop' }))
  expect(engine.getControls()).toMatchObject({ magX: 0.2, magY: 0.8 })
  fireEvent.click(preset('Skater in static'))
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
  expect(preset('Skater in static').getAttribute('aria-checked')).toBe('false')
  fireEvent.click(screen.getByRole('button', { name }))
  expect(engine.getControls()).toEqual(before)
  expect(preset('Skater in static').getAttribute('aria-checked')).toBe('true')
})

test('Reset position brings a dragged dancer back', () => {
  const { engine } = open('#story=stack&preset=static')
  const before = engine.getControls()
  fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight' })
  fireEvent.click(screen.getByRole('button', { name: 'Reset position' }))
  expect(engine.getControls()).toEqual(before)
})

describe('with the further controls folded', () => {
  const FOUR = '#story=stack&preset=eaten&on=ghosts;tape;enhancer;slabs'
  const fold = (hash: string) => {
    location.hash = hash
    const engine = fakeEngine()
    const props = storyProps(engine)
    const page = (more: boolean) => (
      <MoreContext value={more}>
        <StackPanel {...props} />
      </MoreContext>
    )
    const view = render(page(false))
    return { engine, unfold: (more: boolean) => view.rerender(page(more)) }
  }

  test('keeps a fourth joystick that is moving by itself, and only while it is', () => {
    const { unfold } = fold(FOUR)
    expect(pads()).toHaveLength(3)
    unfold(true)
    expect(pads()).toHaveLength(4)
    const last = pads().at(-1)!
    fireEvent.click(
      screen.getByRole('button', { name: `Cycle on the ${last}` }),
    )
    unfold(false)
    expect(pads()).toContain(last)
    fireEvent.click(
      screen.getByRole('button', { name: `Stop cycling on the ${last}` }),
    )
    expect(pads()).toHaveLength(3)
  })

  test('shows the way back once the dancer has been dragged', () => {
    const { engine } = fold('#story=stack&preset=eaten')
    const back = () => screen.queryByRole('button', { name: 'Reset position' })
    expect(back()).toBeNull()
    act(() => {
      engine.applyControls({ bHPosUs: 9 })
    })
    fireEvent.click(back()!)
    expect(engine.getControls().bHPosUs).toBe(0)
    expect(back()).toBeNull()
  })
})
