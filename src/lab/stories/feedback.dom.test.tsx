import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { CONTROL_KEYS } from '../../core/controls'
import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams, readParam } from '../hashParams'
import { MoreContext } from '../moreContext'
import { FeedbackPanel } from './feedback'
import { LOOP_NAMES, LOOP_SLUGS } from './feedbackPresets'

import { readFileSync } from 'node:fs'

vi.mock('../broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  flushParams()
  cleanup()
  location.hash = ''
})

const JOYSTICKS = ['Echo', 'Bite', 'Howl', 'Aim', 'Spin and zoom', 'Stripes']

const open = (hash: string, more = true) => {
  location.hash = `#story=feedback${hash}`
  const engine = fakeEngine()
  render(
    <MoreContext value={more}>
      <FeedbackPanel {...storyProps(engine)} />
    </MoreContext>,
  )
  return engine
}

const joystick = (name: string) =>
  screen.getByRole('slider', { name: `${name} joystick` })
const reading = (name: string) =>
  joystick(name).getAttribute('aria-valuetext') ?? ''
const words = (name: string) => reading(name).match(/\([^)]+\)/g)

const reset = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: `Reset ${name} joystick`,
    hidden: true,
  })

describe('a joystick’s reset', () => {
  test('puts that joystick back and leaves the others where they are', () => {
    const engine = open('')
    const { cfbLines, cfbFilterBoost } = engine.getControls()
    expect(reset('Echo').disabled).toBe(true)
    fireEvent.keyDown(joystick('Echo'), { key: 'ArrowUp', shiftKey: true })
    fireEvent.keyDown(joystick('Howl'), { key: 'ArrowUp', shiftKey: true })
    fireEvent.click(reset('Echo'))
    expect(engine.getControls().cfbLines).toBe(cfbLines)
    expect(engine.getControls().cfbFilterBoost).not.toBe(cfbFilterBoost)
    expect(reset('Echo').disabled).toBe(true)
    expect(reset('Howl').disabled).toBe(false)
  })

  test('turns a loop off again with the last joystick that brought it up', () => {
    const engine = open('&loop=echoes')
    expect(engine.getControls().fbMix).toBe(0)
    fireEvent.keyDown(joystick('Aim'), { key: 'ArrowUp', shiftKey: true })
    fireEvent.keyDown(joystick('Stripes'), { key: 'ArrowUp', shiftKey: true })
    expect(engine.getControls().fbMix).toBeGreaterThan(0.5)
    fireEvent.click(reset('Aim'))
    expect(engine.getControls().fbMix).toBeGreaterThan(0.5)
    fireEvent.click(reset('Stripes'))
    expect(engine.getControls().fbMix).toBe(0)
  })
})

describe('the joysticks', () => {
  test('three show until the rest are asked for', () => {
    open('', false)
    const shown = () =>
      screen
        .getAllByRole('slider', { name: / joystick$/ })
        .map(pad => pad.getAttribute('aria-label'))
    expect(shown()).toEqual([
      'Echo joystick',
      'Howl joystick',
      'Spin and zoom joystick',
    ])
    cleanup()
    open('')
    expect(shown()).toEqual(JOYSTICKS.map(name => `${name} joystick`))
  })

  test('all of them show under every preset, and none changes its job', () => {
    open('')
    const jobs = JOYSTICKS.map(words)
    for (const name of LOOP_NAMES) {
      fireEvent.click(screen.getByRole('radio', { name }))
      expect(JOYSTICKS.map(words)).toEqual(jobs)
    }
  })

  test.each([
    ['Echo', 'cfbLines'],
    ['Bite', 'cfbClockPct'],
    ['Howl', 'cfbFilterBoost'],
    ['Aim', 'fbShiftY'],
    ['Spin and zoom', 'fbZoom'],
    ['Stripes', 'fbHalo'],
  ] as const)('%s moves its own control', (name, key) => {
    const engine = open('')
    const before = engine.getControls()
    fireEvent.keyDown(joystick(name), { key: 'ArrowUp', shiftKey: true })
    const after = engine.getControls()
    expect(after[key]).not.toBe(before[key])
    const moved = CONTROL_KEYS.filter(
      k => Math.abs(after[k] - before[k]) > 1e-6,
    )
    expect(moved).toEqual([key])
  })

  test('one on a loop that is down brings the loop up', () => {
    const engine = open('&loop=echoes')
    expect(engine.getControls().fbMix).toBe(0)
    fireEvent.keyDown(joystick('Aim'), { key: 'ArrowRight' })
    expect(engine.getControls().fbMix).toBeGreaterThan(0.5)
  })

  test('the address brings back where they stand', () => {
    const engine = open('&loop=echoes')
    fireEvent.keyDown(joystick('Echo'), { key: 'ArrowUp', shiftKey: true })
    const { cfbLines } = engine.getControls()
    flushParams()
    const knobs = readParam('knobs')
    cleanup()
    const again = open(`&loop=echoes&knobs=${knobs}`)
    expect(again.getControls().cfbLines).toBe(cfbLines)
  })
})

test('Randomize throws the joysticks and leaves both loops up', () => {
  const engine = open('')
  const before = JOYSTICKS.map(reading)
  fireEvent.click(screen.getByRole('button', { name: 'Randomize' }))
  expect(JOYSTICKS.map(reading)).not.toEqual(before)
  const { cfbMix, fbMix } = engine.getControls()
  expect(cfbMix).toBeGreaterThan(0.4)
  expect(fbMix).toBeGreaterThan(0.3)
})

describe('the loops', () => {
  test.each(LOOP_SLUGS)('%s runs moving video round, never a held frame', s => {
    const { cfbMix, fbMix, cfbHold, cfbTrail } = open(
      `&loop=${s}`,
    ).getControls()
    expect(cfbMix + fbMix).toBeGreaterThan(0.5)
    expect([cfbHold, cfbTrail]).toEqual([0, 0])
  })

  test('a kick drives them while a sound plays', () => {
    const slots = open('').getModSlots()
    expect(slots.map(slot => slot.source)).toEqual(['hit', 'hit'])
  })
})

test('every held button brings up the loop it wrecks', () => {
  const engine = open('')
  const held = screen
    .getByRole('group', { name: 'Hold to wreck it' })
    .querySelectorAll('button')
  expect(held.length).toBe(6)
  for (const button of held) {
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 })
    const plan = engine.startFault.mock.lastCall?.[0]
    expect(plan?.held).toBe(true)
    expect(plan?.peak.cfbMix ?? plan?.peak.fbMix).toBeGreaterThan(0.6)
    fireEvent.pointerUp(button, { pointerId: 1 })
  }
})

test('the code example lists every preset the panel offers', () => {
  const html = readFileSync('public/lab/examples/feedback.html', 'utf8')
  const presets = html.slice(
    html.indexOf('const PRESETS'),
    html.indexOf('const THROWS'),
  )
  const listed = [...presets.matchAll(/^ {10}name: '([^']+)'/gm)].map(m => m[1])
  expect(listed).toEqual(LOOP_NAMES)
})
