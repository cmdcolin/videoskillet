import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { CONTROL_KEYS } from '../../core/controls'
import { BENDER_TUNES } from '../benderTunes'
import { BENDER, DrumsContext, useDrumMachine } from '../drumMachine'
import { asEngine, fakeContext, fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { labApi } from '../labApi'
import { BenderPanel } from './bender'
import { STORIES } from './index'

import type { Player, Report } from '../bender/player'
import type { Drums } from '../drumMachine'
import type { FakeEngine } from '../fakeEngine'

const player = vi.hoisted(() => ({
  node: { connect: vi.fn() },
  load: vi.fn(),
  move: vi.fn(),
  run: vi.fn(),
  strike: vi.fn(),
  release: vi.fn(),
  hold: vi.fn(),
  kicks: () => true,
  hash: () => 'p=abc',
}))

let hear: (report: Report) => void = () => {}
vi.mock('../bender/player.js', () => ({
  createPlayer: (_ctx: unknown, to: (report: Report) => void) => {
    hear = to
    return player as unknown as Player
  },
}))

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

beforeEach(() => {
  vi.clearAllMocks()
  player.hold.mockReturnValue(player.release)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
  flushParams()
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

let drums: Drums
function Booth({ engine }: { engine: FakeEngine }) {
  const own = useDrumMachine(asEngine(engine), 1)
  useEffect(() => {
    drums = own
  })
  return (
    <DrumsContext value={own}>
      <BenderPanel {...storyProps(engine)} />
    </DrumsContext>
  )
}

const settle = () => act(() => new Promise(done => setTimeout(done, 0)))

const open = async (hash = '') => {
  location.hash = `#story=bender${hash}`
  const engine = fakeEngine()
  engine.audioState.context.mockReturnValue(fakeContext())
  const view = render(<Booth engine={engine} />)
  await settle()
  return { engine, view }
}

const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await settle()
}

const depthOf = (engine: FakeEngine, id: number) =>
  engine.getModSlots().find(m => m.id === id)?.depth

describe('Bender and the TV', () => {
  test.each(BENDER_TUNES)('$id turns only controls it owns', ({ look }) => {
    const { owns } = STORIES.find(s => s.id === 'bender')!
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const)
      for (const key of Object.keys(look(x, y).patch)) {
        expect(CONTROL_KEYS).toContain(key)
        expect(
          owns.some(o =>
            o.endsWith('*') ? key.startsWith(o.slice(0, -1)) : key === o,
          ),
          key,
        ).toBe(true)
      }
  })

  test('plays bender through the page, and stops it', async () => {
    const { engine } = await open()
    await press('Play')
    expect(drums.playing).toBe(BENDER)
    expect(engine.audioState.playNode).toHaveBeenCalledTimes(1)
    expect(player.load).toHaveBeenLastCalledWith('tornacid', 0.15, 0.2)
    expect(player.run).toHaveBeenLastCalledWith(true)
    expect(screen.getByText('Loading the sound…')).toBeTruthy()
    vi.spyOn(engine.audioState, 'nodeTime').mockReturnValue(1)
    hear({
      at: 1,
      hits: ['kick'],
      steps: 0,
      stepSecs: 0.12,
      note: null,
      rail: 1,
      laps: 0,
      lapSecs: 0,
    })
    await screen.findByText('Stop the sound')
    expect(engine.audioState.strike).toHaveBeenCalledTimes(1)
    await press('Stop the sound')
    expect(drums.playing).toBe(null)
    expect(player.run).toHaveBeenLastCalledWith(false)
  })

  test('one pad bends the sound and the picture', async () => {
    const { engine } = await open()
    await press('Play')
    const before = depthOf(engine, 1)!
    const pad = screen.getByRole('slider', {
      name: 'Bend the sound and the picture',
    })
    fireEvent.keyDown(pad, { key: 'ArrowRight', shiftKey: true })
    expect(player.move.mock.lastCall![0]).toBeCloseTo(0.25)
    expect(player.move.mock.lastCall![1]).toBeCloseTo(0.2)
    expect(depthOf(engine, 1)).toBeGreaterThan(before)
  })

  test('opens on the tune and the pad its address names', async () => {
    const { engine } = await open('&tune=station&pad=1,0.5')
    await press('Play')
    expect(player.load).toHaveBeenLastCalledWith('station', 1, 0.5)
    expect(engine.getControls().dishOn).toBe(1)
  })

  test('another tune takes both over from its own start', async () => {
    const { engine } = await open('&pad=1,1')
    await press('Play')
    fireEvent.click(screen.getByRole('radio', { name: 'The echo takes over' }))
    expect(player.load).toHaveBeenLastCalledWith('echotakesover', 0.2, 0.05)
    expect(engine.getControls().misfireMode).toBe(0)
    expect(engine.getControls().ghostGain).toBeGreaterThan(0)
  })

  test('a throw holds the sound and the picture, and lets both go', async () => {
    const { engine } = await open()
    await press('Play')
    vi.useFakeTimers()
    const stutter = screen.getByRole('button', { name: /Stutter/ })
    stutter.setPointerCapture = () => {}
    fireEvent.pointerDown(stutter, { button: 0 })
    expect(player.hold).toHaveBeenCalledWith('stutter')
    expect(engine.rewind.mock.lastCall![0]).toMatchObject({ repeats: 200 })
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(player.release).not.toHaveBeenCalled()
    fireEvent.pointerUp(stutter)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(player.release).toHaveBeenCalledTimes(1)
    expect(engine.rewind.mock.lastCall![0].seconds).toBeLessThan(0.04)
  })

  test.each(BENDER_TUNES)('$id keeps frames for the first Stutter', async t => {
    const { engine } = await open(`&tune=${t.id}`)
    expect(engine.armRewind).toHaveBeenCalled()
  })

  test('a drum struck in silence starts the sound and is heard in it', async () => {
    await open()
    await press('Clap')
    expect(drums.playing).toBe(BENDER)
    expect(player.strike.mock.calls).toEqual([['clap']])
    const [struck] = player.strike.mock.invocationCallOrder
    expect(struck).toBeGreaterThan(player.run.mock.invocationCallOrder.at(-1)!)
  })

  test('says so when bender does not load', async () => {
    const { engine } = await open()
    engine.audioState.context.mockReturnValue({
      ...fakeContext(),
      audioWorklet: { addModule: () => Promise.reject(new Error('offline')) },
    })
    await press('Play')
    expect(drums.playing).toBe(null)
    expect(engine.audioState.playNode).not.toHaveBeenCalled()
  })

  test('a script plays a tune and moves the pad', async () => {
    await open()
    act(() => labApi.bender!.play('eatsitself'))
    await settle()
    act(() => labApi.bender!.pad(2, 0.4))
    expect(player.move).toHaveBeenLastCalledWith(1, 0.4)
    expect(labApi.bender!.describe()).toMatchObject({
      tune: 'eatsitself',
      pad: { x: 1, y: 0.4 },
      playing: true,
      link: 'https://cmdcolin.github.io/bender/app/#p=abc',
    })
    expect(() => labApi.bender!.play('nope')).toThrow('No tune "nope"')
  })
})
