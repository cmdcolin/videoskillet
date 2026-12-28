import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { fakeEngine, storyProps } from './fakeEngine'
import { flushParams } from './hashParams'
import { Reopened } from './reopened'
import { Session } from './session'
import { STORIES } from './stories'
import { WithDeckB } from './testDeck'

vi.mock('./broadcast', async importOriginal => ({
  ...(await importOriginal()),
  useBroadcast: () => {},
  useSecondPicture: () => {},
  useForeground: () => null,
  usePictureOnB: () => {},
  useBackdrop: () => {},
  SUFFIX: '.h264.mp4',
}))

vi.mock('./techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  location.hash = ''
})

// One experiment on the lab's session, left and come back to as the page does it,
// with whatever a script wrote in between.
const bench = (id: string, hash = '') => {
  location.hash = `#story=${id}${hash}`
  const story = STORIES.find(s => s.id === id)!
  const fake = fakeEngine()
  const session = new Session()
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  session.attach(fake as never)
  const show = () => {
    session.open(story, 0)
    const editor = session.editorFor(story)
    const Panel = story.Panel!
    const Stage = story.Stage
    const props = {
      ...storyProps(fake, { bay: session.bayFor(id) }),
      engine: editor,
    }
    const view = render(
      <Reopened value={session.reopening(id)}>
        <WithDeckB engine={editor}>
          {Stage === undefined ? null : <Stage {...props} />}
          <Panel {...props} />
        </WithDeckB>
      </Reopened>,
    )
    session.settle()
    return view
  }
  let view = show()
  return {
    fake,
    reopen: (between: () => void = () => {}) => {
      const board = fake.getControls()
      const mods = session.modsByExperiment()
      view.unmount()
      session.startOver()
      session.restore(id, mods, board)
      between()
      view = show()
    },
  }
}

const putBack = () => screen.queryByRole('button', { name: 'Put it back' })
const checked = () =>
  [
    ...screen.queryAllByRole('radio', { checked: true }),
    ...screen.queryAllByRole('button', { pressed: true }),
  ].map(choice => choice.textContent)

const CASES = [
  ...['both', 'echoes', 'zebra', 'howl', 'burn', 'colour'].map(
    slug => ['feedback', `&loop=${slug}`] as const,
  ),
  ...['ringing', 'sync', 'snapping'].map(
    slug => ['enhancer', `&bend=${slug}`] as const,
  ),
  ...['slabs', 'bands', 'lostsync', 'bars', 'slant', 'oilslick'].map(
    slug => ['joystick', `&patch=${slug}`] as const,
  ),
  ...[
    'supply',
    'deflection',
    'subcarrier',
    'scrambler',
    'loop',
    'cable',
    'height',
    'ghost',
    'camera',
    'mixer',
    'patcher',
    'enhancer',
    'sticky',
    'supply&wobble=1',
    'enhancer&wobble=1',
  ].map(slug => ['audioglitch', `&patch=${slug}`] as const),
  ...['bare', 'swirl', 'stripes'].map(
    slug => ['magnet', `&over=${slug}`] as const,
  ),
  ...['curls', 'wander', 'chunks', 'threads', 'tinted&slip=kick'].map(
    slug => ['pulledtape', `&pull=${slug}`] as const,
  ),
  ...['mistuned', 'drifting', 'loop'].map(
    slug => ['dish', `&dish=${slug}`] as const,
  ),
  ...['outline', 'grain', 'paper'].map(
    slug => ['torn', `&tear=${slug}`] as const,
  ),
  ...['tornacid', 'station&pad=0.7,0.4'].map(
    slug => ['bender', `&tune=${slug}`] as const,
  ),
  ['shortcircuit', ''],
  ['shortcircuit', '&wire=160,176'],
  ['camera', ''],
  ['pinchfont', '&fill=windows'],
  ['pinmatrix', ''],
] as const

describe('an experiment nothing else touched', () => {
  test.each(CASES)('%s%s reopens with nothing to put back', (id, hash) => {
    const { reopen } = bench(id, hash)
    reopen()
    expect(putBack()).toBe(null)
  })
})

describe('an experiment a script changed', () => {
  // The enhancer's fader reads its fault off the board, so it has nothing to
  // put back.
  test.each(CASES.filter(([id]) => id !== 'enhancer'))(
    '%s%s says so and puts itself back',
    (id, hash) => {
      const { fake, reopen } = bench(id, hash)
      reopen(() => fake.applyControls(DEFAULT_CONTROLS))
      expect(putBack()).not.toBe(null)
      fireEvent.click(putBack()!)
      expect(putBack()).toBe(null)
      reopen()
      expect(putBack()).toBe(null)
    },
  )

  test.each(CASES)('%s%s keeps its preset over a new trim', (id, hash) => {
    const { fake, reopen } = bench(id, hash)
    reopen(() => fake.applyControls({ chromaGain: 0.3, crtSat: 0.4 }))
    expect(putBack()).toBe(null)
  })
})

describe('a script taking the frame store', () => {
  test.each([
    ['feedback', '&loop=colour'],
    ['joystick', '&patch=bars'],
    ['audioglitch', '&patch=loop'],
  ])('%s%s says so and takes the whole store back', (id, hash) => {
    const { fake, reopen } = bench(id, hash)
    const { cfbMix } = fake.getControls()
    reopen(() => fake.applyControls({ cfbMix: 0, cfbHold: 29 }))
    expect(putBack()).not.toBe(null)
    fireEvent.click(putBack()!)
    expect(fake.getControls().cfbHold).toBe(0)
    expect(fake.getControls().cfbMix).toBeCloseTo(cfbMix, 3)
  })

  test('a fader the reader turned down is not a loss', () => {
    const { reopen } = bench('feedback', '&loop=colour')
    fireEvent.change(screen.getByRole('slider', { name: 'Mixer loop' }), {
      target: { value: '0' },
    })
    flushParams()
    reopen()
    expect(putBack()).toBe(null)
  })
})

describe('a reopened panel reads the board', () => {
  const value = (name: RegExp | string) =>
    screen.getByRole<HTMLInputElement>('slider', { name }).value

  test('the feedback faders and joysticks', () => {
    const { fake, reopen } = bench('feedback', '&loop=colour')
    reopen(() => fake.applyControls({ cfbMix: 0, cfbLines: -6 }))
    expect(value('Mixer loop')).toBe('0')
    expect(
      screen
        .getByRole('slider', { name: 'Echo joystick' })
        .getAttribute('aria-valuetext'),
    ).toContain('-6')
  })

  test('the enhancer fault fader', () => {
    const { fake, reopen } = bench('enhancer', '&bend=snapping')
    reopen(() => fake.applyControls({ enhLoopGain: 0.81 }))
    expect(value(/Fault/)).toBe('0.5')
    expect(screen.getByRole('status').textContent).toBe('bent 50%')
  })

  test('the magnet strength', () => {
    const { fake, reopen } = bench('magnet')
    reopen(() => fake.applyControls({ magField: 0.25 }))
    expect(value('Strength')).toBe('0.25')
  })

  test('the joystick stick', () => {
    const { fake, reopen } = bench('joystick', '&patch=bars')
    reopen(() => fake.applyControls({ synthVca: 1 }))
    expect(
      screen
        .getByRole('slider', { name: 'crushed bars stick' })
        .getAttribute('aria-valuetext'),
    ).toContain('up 1.00')
  })

  test('no preset stays lit once the frame store has moved on', () => {
    const { fake, reopen } = bench('joystick', '&patch=bars')
    reopen(() => fake.applyControls({ cfbMix: 0 }))
    expect(checked()).not.toContain('crushed bars')
    expect(putBack()).not.toBe(null)
  })
})
