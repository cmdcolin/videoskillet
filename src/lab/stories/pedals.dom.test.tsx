import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../../core/controls'
import { BENDER, DrumsContext, useDrumMachine } from '../drumMachine'
import { asEngine, fakeContext, fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { labApi } from '../labApi'
import { NoticeContext } from '../notice'
import { PICTURE_PEDALS, SOCKETS } from '../picturePedals'
import { formatAt, samplesIn } from '../soundPicture'
import { watchPicture } from '../watch'
import { STORIES } from './index'
import { NoinputPanel } from './noinput'
import { PedalsPanel } from './pedals'
import { RecordPanel } from './record'
import { TapeloopPanel } from './tapeloop'

import type { Player, Report } from '../bender/player'
import type { Drums } from '../drumMachine'
import type { FakeEngine } from '../fakeEngine'
import type { PicturePedal } from '../picturePedals'
import type { StoryProps } from '../story'

type TakeSound = (l: Float32Array, r: Float32Array) => void

const player = vi.hoisted(() => ({
  node: { connect: vi.fn() },
  load: vi.fn(),
  move: vi.fn(),
  put: vi.fn<(patch: Record<string, number>) => void>(),
  film: vi.fn<(length: number, fill: unknown) => void>(),
  turn: vi.fn(),
  hand: vi.fn<(by: number | null) => void>(),
  noFilm: vi.fn(),
  listen: vi.fn(),
  run: vi.fn(),
  strike: vi.fn(),
  release: vi.fn(),
  hold: vi.fn(),
  kicks: () => false,
  hash: () => 'p=abc',
}))

let hear: (report: Report) => void = () => {}
let ear: TakeSound = () => {}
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

const [FIRST, SECOND] = PICTURE_PEDALS as readonly [PicturePedal, PicturePedal]
const TRACK = 0

const bitmap = { width: 400, height: 300 } as ImageBitmap
let keptBack = false

beforeEach(() => {
  vi.clearAllMocks()
  keptBack = false
  player.hold.mockReturnValue(player.release)
  player.listen.mockImplementation((take: TakeSound) => {
    ear = take
    return () => {}
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        drawImage: () => {},
        putImageData: () => {},
        beginPath: () => {},
        arc: () => {},
        fill: () => {},
        stroke: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
        getImageData: (_x: number, _y: number, w: number, h: number) => {
          if (keptBack) throw new DOMException('', 'SecurityError')
          return { data: new Uint8ClampedArray(w * h * 4).fill(128) }
        },
      }) as never,
  )
  vi.stubGlobal(
    'ImageData',
    class {
      constructor(
        readonly data: Uint8ClampedArray,
        readonly width: number,
        readonly height: number,
      ) {}
    },
  )
  URL.revokeObjectURL = vi.fn()
  watchPicture({ kind: 'image', bitmap })
})

afterEach(() => {
  flushParams()
  cleanup()
  location.hash = ''
  watchPicture(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

let drums: Drums
const warn = vi.fn<(message: string | null) => void>()

// The lab's drum machine outlives the page's panel, as it does in the lab.
function Lab({
  engine,
  here = true,
  Panel = PedalsPanel,
  ...props
}: {
  engine: FakeEngine
  here?: boolean
  Panel?: typeof PedalsPanel
} & Partial<Omit<StoryProps, 'engine'>>) {
  const own = useDrumMachine(asEngine(engine), 1)
  useEffect(() => {
    drums = own
  })
  return (
    <NoticeContext value={warn}>
      <DrumsContext value={own}>
        {here ? <Panel {...storyProps(engine)} {...props} /> : null}
      </DrumsContext>
    </NoticeContext>
  )
}

const settle = () => act(() => new Promise(done => setTimeout(done, 0)))

const open = async (hash = '') => {
  location.hash = `#story=pedals${hash}`
  const engine = fakeEngine()
  engine.audioState.context.mockReturnValue(fakeContext())
  const view = render(<Lab engine={engine} />)
  await settle()
  return { engine, view }
}

const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await settle()
}

const boxOf = (pedal: PicturePedal) =>
  screen.getByRole('button', { name: `${pedal.name}${pedal.kind}` })
const stomp = async (pedal: PicturePedal) => {
  fireEvent.click(boxOf(pedal))
  await settle()
}
const on = () =>
  PICTURE_PEDALS.filter(
    pedal => boxOf(pedal).getAttribute('aria-pressed') === 'true',
  ).map(pedal => pedal.id)
const pad = (pedal: PicturePedal) =>
  screen.getByRole('slider', { name: `${pedal.name} pad` })

const patchOf = (pedal: PicturePedal, [x, y] = pedal.start) => pedal.patch(x, y)
const board = () => player.put.mock.lastCall![0]

const report = (over: Partial<Report> = {}): Report => ({
  at: 0,
  hits: [],
  steps: 0,
  stepSecs: 0.12,
  note: null,
  rail: 1,
  laps: 0,
  lapSecs: 0,
  ...over,
})

// Starts the picture, up to where it has gone in.
const play = async (engine: FakeEngine) => {
  player.film.mockClear()
  vi.spyOn(engine.audioState, 'nodeTime').mockReturnValue(1)
  await press('Play')
  act(() => hear(report()))
  await screen.findByRole('button', { name: 'Stop' })
  await waitFor(() => expect(player.film).toHaveBeenCalled())
}

// A piece of sound, which puts what it draws on A.
const sound = async (engine: FakeEngine) => {
  engine.setImagePixels.mockClear()
  const loud = new Float32Array(1024).fill(-0.5)
  ear(loud, loud)
  await waitFor(() => expect(engine.setImagePixels).toHaveBeenCalled())
}

describe('Picture through pedals', () => {
  test('turns only controls it owns', async () => {
    const { engine } = await open()
    const { owns } = STORIES.find(s => s.id === 'pedals')!
    const now = engine.getControls()
    for (const key of CONTROL_KEYS)
      if (now[key] !== DEFAULT_CONTROLS[key]) expect(owns).toContain(key)
  })

  test('opens with one pedal on and the picture as it was', async () => {
    const { engine } = await open()
    expect(on()).toEqual([FIRST.id])
    expect(pad(FIRST)).toBeTruthy()
    expect(engine.setImagePixels).not.toHaveBeenCalled()
    expect(engine.audioState.playNode).not.toHaveBeenCalled()
  })

  test('plays the picture through the pedal, and puts it back on a stop', async () => {
    const { engine } = await open()
    await play(engine)
    expect(drums.playing).toBe(BENDER)
    expect(player.run).toHaveBeenLastCalledWith(true)
    expect(board()).toMatchObject({ ...SOCKETS, ...patchOf(FIRST) })
    expect(player.film.mock.lastCall![0]).toBe(samplesIn(formatAt(48_000)))
    await sound(engine)
    await press('Stop')
    expect(drums.playing).toBe(null)
    expect(player.noFilm).toHaveBeenCalled()
    expect(player.run).toHaveBeenLastCalledWith(false)
    expect(engine.setImageSource).toHaveBeenLastCalledWith(bitmap, 4 / 3)
  })

  test('has several pedals on at once, and says which in the address', async () => {
    await open()
    await press('Play')
    await stomp(SECOND)
    expect(on()).toEqual([FIRST.id, SECOND.id])
    expect(board()).toMatchObject({ ...patchOf(FIRST), ...patchOf(SECOND) })
    flushParams()
    const link = new URLSearchParams(location.hash.slice(1))
    expect(link.get('on')).toBe(`${FIRST.id},${SECOND.id}`)
    await stomp(FIRST)
    await stomp(SECOND)
    expect(on()).toEqual([])
    expect(board()).toEqual({ ...SOCKETS, drumBpm: 126 })
  })

  test('shows the pad of the pedal last touched', async () => {
    await open()
    await stomp(SECOND)
    expect(pad(SECOND)).toBeTruthy()
    expect(screen.queryByRole('slider', { name: `${FIRST.name} pad` })).toBe(
      null,
    )
    await stomp(FIRST)
    expect(pad(FIRST)).toBeTruthy()
  })

  test('a pad turns its pedal’s knobs, and puts one that is off on', async () => {
    await open()
    await press('Play')
    await stomp(FIRST)
    expect(on()).toEqual([])
    fireEvent.keyDown(pad(FIRST), { key: 'ArrowRight', shiftKey: true })
    const [x, y] = FIRST.start
    expect(on()).toEqual([FIRST.id])
    for (const [key, value] of Object.entries(FIRST.patch(x + 0.1, y)))
      expect(board()[key]).toBeCloseTo(value)
    flushParams()
    expect(new URLSearchParams(location.hash.slice(1)).get('pads')).toBe(
      `${FIRST.id}:${+(x + 0.1).toFixed(2)},${y}`,
    )
  })

  test('a move recorded on one pad plays on while another is in view', async () => {
    await open()
    await press('Play')
    const step = () => {
      fireEvent.keyDown(pad(FIRST), { key: 'ArrowUp' })
      return act(() => new Promise(done => setTimeout(done, 30)))
    }
    await press(`Record a move on the ${FIRST.name} pad`)
    await step()
    await step()
    await step()
    await press(`Stop recording on the ${FIRST.name} pad`)
    await stomp(SECOND)
    player.put.mockClear()
    await waitFor(() => expect(player.put.mock.calls.length).toBeGreaterThan(3))
    expect(pad(SECOND)).toBeTruthy()
    // Stomping its pedal off ends the move, which would put it on again.
    await stomp(FIRST)
    await act(() => new Promise(done => setTimeout(done, 60)))
    expect(on()).toEqual([SECOND.id])
  })

  test('a number key stomps the pedal it is on', async () => {
    await open()
    fireEvent.keyDown(window, { key: '2' })
    expect(on()).toEqual([FIRST.id, SECOND.id])
    fireEvent.keyDown(window, { key: '2', repeat: true })
    fireEvent.keyDown(window, { key: '0' })
    fireEvent.keyDown(window, { key: '1', ctrlKey: true })
    expect(on()).toEqual([FIRST.id, SECOND.id])
    fireEvent.keyDown(window, { key: '1' })
    expect(on()).toEqual([SECOND.id])
  })

  test('opens on the pedals and the pads its address names', async () => {
    await open(`&on=${SECOND.id},theremin&pads=${SECOND.id}:1,0.5;theremin:0,0`)
    await press('Play')
    expect(on()).toEqual([SECOND.id])
    expect(board()).toMatchObject(patchOf(SECOND, [1, 0.5]))
    expect(pad(SECOND)).toBeTruthy()
  })

  test('opens with every pedal off from an address that says so', async () => {
    await open('&on=')
    expect(on()).toEqual([])
  })
})

describe('what plays along with the picture', () => {
  test('a drum struck in silence starts the picture', async () => {
    await open()
    await press('Kick')
    expect(drums.playing).toBe(BENDER)
    expect(player.strike.mock.calls).toEqual([['kick']])
    await press('Clap')
    expect(player.strike).toHaveBeenLastCalledWith('clap')
  })

  test('the beat is a kick on every beat, hats between and a clap on two and four', async () => {
    await open()
    await press('Play')
    expect(board()).not.toHaveProperty('drumKick')
    await press('Beat')
    const steps = (key: string) =>
      Array.from({ length: 16 }, (_, i) => i).filter(
        i => (board()[key]! & (0x8000 >> i)) !== 0,
      )
    expect(steps('drumKick')).toEqual([0, 4, 8, 12])
    expect(steps('drumHat')).toEqual([2, 6, 10, 14])
    expect(steps('drumClap')).toEqual([4, 12])
    await press('Beat')
    expect(board()).not.toHaveProperty('drumKick')
  })

  test.each([
    ['Stutter', 'a', 'stutter'],
    ['Brake', 's', 'stop'],
    ['Spin', 'd', 'spin'],
    ['Crash', 'g', 'crash'],
  ])(
    '%s holds bender’s own throw while its key is down',
    async (_, key, name) => {
      await open()
      await press('Play')
      fireEvent.keyDown(window, { key })
      expect(player.hold.mock.calls).toEqual([[name]])
      expect(player.release).not.toHaveBeenCalled()
      fireEvent.keyUp(window, { key })
      await waitFor(() => expect(player.release).toHaveBeenCalledTimes(1))
    },
  )

  test('starts quiet, turns up, and leaves bender as loud as it was', async () => {
    const { engine, view } = await open()
    await press('Play')
    const { createGain } = engine.audioState.context() as ReturnType<
      typeof fakeContext
    >
    const { gain } = createGain.mock.results[0]!.value as ReturnType<
      typeof createGain
    >
    expect(gain.value).toBe(0.3)
    const loudness = screen.getByRole('slider', { name: 'Loudness' })
    fireEvent.change(loudness, { target: { value: '0.6' } })
    expect(gain.setTargetAtTime.mock.lastCall![0]).toBe(0.6)
    location.hash = '#story=vhs'
    view.rerender(<Lab engine={engine} here={false} />)
    expect(gain.setTargetAtTime.mock.lastCall![0]).toBe(1)
  })

  test('opens the pedals in bender with a beat to play through them', async () => {
    const { engine } = await open()
    await play(engine)
    const opened = vi.spyOn(window, 'open').mockReturnValue(null)
    player.put.mockClear()
    await press('Open these pedals in Bender')
    expect(opened.mock.lastCall![0]).toBe(
      'https://cmdcolin.github.io/bender/app/#p=abc',
    )
    const [linked, after] = player.put.mock.calls.map(([patch]) => patch)
    expect(linked).toMatchObject({ ...patchOf(FIRST), drumKick: 0x8888 })
    expect(after).not.toHaveProperty('drumKick')
  })
})

describe('Portrait on a tape loop', () => {
  test('prints one frame, shows its laps, and goes back to one', async () => {
    location.hash = '#story=tapeloop'
    const engine = fakeEngine()
    engine.audioState.context.mockReturnValue(fakeContext())
    render(<Lab engine={engine} Panel={TapeloopPanel} />)
    await settle()
    await play(engine)
    expect(board()).toMatchObject({ loopHold: 1 })
    const [length, , print] = player.film.mock.lastCall as unknown[]
    expect(print).toBe(true)
    const loud = new Float32Array(Number(length)).fill(-0.5)
    act(() => {
      ear(loud, loud)
      ear(loud, loud)
    })
    expect(await screen.findByText('Lap 2')).toBeTruthy()
    player.film.mockClear()
    await press('Go back to lap 1')
    expect(player.film).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Lap 2')).toBe(null)
    act(() => labApi.pedals!.take!())
    await waitFor(() => expect(player.film).toHaveBeenCalledTimes(2))
  })
})

describe('No-input television', () => {
  const openCamera = async (hash = '') => {
    location.hash = `#story=noinput${hash}`
    const engine = fakeEngine()
    engine.audioState.context.mockReturnValue(fakeContext())
    render(<Lab engine={engine} Panel={NoinputPanel} />)
    await settle()
    return engine
  }
  // The frame bender was last handed, as the level of each sample.
  const lastFrame = () => {
    const [length, fill] = player.film.mock.lastCall as unknown as [
      number,
      TakeSound,
    ]
    const l = new Float32Array(length)
    const r = new Float32Array(length)
    fill(l, r)
    return l
  }
  // Plays the last frame back to the page for `laps` laps.
  const goRound = async (laps: number) => {
    for (let lap = 0; lap < laps; lap++) {
      const l = lastFrame()
      const { length } = player.film.mock.calls
      act(() => ear(l, new Float32Array(l.length)))
      await waitFor(() => expect(player.film).toHaveBeenCalledTimes(length + 1))
    }
  }
  const mean = (l: Float32Array) => l.reduce((sum, v) => sum + v, 0) / l.length

  test('starts with no picture on A, and feeds each lap to the next', async () => {
    watchPicture(null)
    const engine = await openCamera()
    await play(engine)
    const black = mean(lastFrame())
    const [, , print] = player.film.mock.lastCall as unknown[]
    expect(print).toBe(false)
    await goRound(6)
    expect(mean(lastFrame())).toBeGreaterThan(black + 0.1)
    fireEvent.click(
      screen.getByRole('button', { name: 'Start again from black' }),
    )
    await waitFor(() => expect(mean(lastFrame())).toBeCloseTo(black))
  })

  test('reads the picture on A only once its fader is up', async () => {
    const engine = await openCamera()
    keptBack = true
    await play(engine)
    await goRound(2)
    expect(warn).not.toHaveBeenCalled()
    fireEvent.change(
      screen.getByRole('slider', { name: 'Let the picture on A in' }),
      { target: { value: '0.5' } },
    )
    await goRound(1)
    expect(warn).toHaveBeenCalledTimes(1)
    flushParams()
    expect(location.hash).toContain('leak=0.5')
  })

  test('opens as its link has it', async () => {
    await openCamera('&aim=0.5,0.25&wire=1,0&negative=1&mirror=1')
    expect(
      screen
        .getByRole('button', { name: 'Negative' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    expect(
      screen.getByRole('slider', { name: 'Camera pad' }).getAttribute('style'),
    ).toContain('50%')
  })
})

describe('Picture on a record', () => {
  const openRecord = async (hash = '') => {
    location.hash = `#story=record${hash}`
    const engine = fakeEngine()
    engine.audioState.context.mockReturnValue(fakeContext())
    render(<Lab engine={engine} Panel={RecordPanel} />)
    await settle()
    return engine
  }
  const disc = () => screen.getByRole('application')

  test('turns at the speed its link has, and at another when one is picked', async () => {
    const engine = await openRecord('&speed=back')
    await play(engine)
    expect(player.turn).toHaveBeenLastCalledWith(-1)
    fireEvent.click(screen.getByRole('radio', { name: '45' }))
    expect(player.turn).toHaveBeenLastCalledWith(expect.closeTo(1.35, 2))
    flushParams()
    expect(location.hash).toContain('speed=45')
  })

  test('loops by its buttons and keys, in time with the beat', async () => {
    const engine = await openRecord('&loop=2&bounce=1')
    await play(engine)
    const loops = (name: string) => screen.getByRole('radio', { name })
    const picked = (name: string) =>
      screen.getByRole('radio', { name, checked: true })
    picked('2 beats')
    expect(board().drumBpm).toBeCloseTo(147.06, 1)
    fireEvent.click(loops('Still'))
    picked('Still')
    fireEvent.keyDown(window, { key: 't' })
    picked('1 beat')
    flushParams()
    expect(location.hash).toContain('loop=1')
    // W swings the mallet. A fader that was just dragged still has the focus.
    fireEvent.keyDown(window, { key: 'w' })
    picked('1 beat')
    const belt = screen.getByRole('slider', { name: 'Loosen the belt' })
    fireEvent.keyDown(belt, { key: 'u' })
    picked('All')
    expect(loops('All').getAttribute('aria-keyshortcuts')).toBe('U')
    fireEvent.keyDown(belt, { key: 'u' })
    picked('No loop')
    expect(screen.getByRole('button', { name: 'Layer' })).toHaveProperty(
      'disabled',
      true,
    )
  })

  test('loops by a script, which leaves the record on', async () => {
    const engine = await openRecord()
    await play(engine)
    const picked = (name: string) =>
      screen.getByRole('radio', { name, checked: true })
    const layered = () =>
      screen.getByRole('button', { name: 'Layer' }).getAttribute('aria-pressed')
    act(() => labApi.pedals!.loop!(4, { layer: true }))
    picked('4 beats')
    expect(layered()).toBe('true')
    act(() => labApi.pedals!.loop!('still'))
    picked('Still')
    expect(layered()).toBe('true')
    act(() => labApi.pedals!.loop!(4, { layer: false }))
    expect(layered()).toBe('false')
    expect(player.noFilm).not.toHaveBeenCalled()
    act(() => labApi.pedals!.loop!(null))
    picked('No loop')
    expect(() => labApi.pedals!.loop!(3)).toThrow('No loop "3"')
  })

  test('is scratched by a mouse, the arrow keys and a script', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn()
    const engine = await openRecord()
    await play(engine)
    vi.spyOn(disc(), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 200, 200),
    )
    fireEvent.pointerDown(disc(), { clientX: 100, clientY: 10 })
    expect(player.hand).toHaveBeenLastCalledWith(0)
    // A quarter of a turn, clockwise.
    fireEvent.pointerMove(disc(), { clientX: 190, clientY: 100 })
    const turn = samplesIn(formatAt(48_000)) * 12
    await waitFor(() =>
      expect(player.hand).toHaveBeenLastCalledWith(expect.closeTo(turn / 4, 0)),
    )
    fireEvent.pointerUp(disc())
    expect(player.hand).toHaveBeenLastCalledWith(null)

    fireEvent.keyDown(disc(), { key: 'ArrowLeft' })
    await waitFor(() =>
      expect(player.hand).toHaveBeenCalledWith(expect.closeTo(-turn / 12, 0)),
    )
    await waitFor(() => expect(player.hand).toHaveBeenLastCalledWith(null))

    // A scratch that is looped goes on by itself, until a hand is on again.
    fireEvent.click(
      screen.getByRole('button', { name: 'Loop a scratch on the record' }),
    )
    fireEvent.pointerDown(disc(), { clientX: 100, clientY: 10 })
    fireEvent.pointerMove(disc(), { clientX: 190, clientY: 100 })
    // Playback looks once a frame, so the hand stays on for several.
    await new Promise(done => setTimeout(done, 120))
    fireEvent.pointerUp(disc())
    fireEvent.click(
      screen.getByRole('button', { name: 'Stop recording on the record' }),
    )
    player.hand.mockClear()
    await waitFor(() => expect(player.hand).toHaveBeenLastCalledWith(null))
    await waitFor(
      () =>
        expect(
          player.hand.mock.calls.filter(([by]) => by === null).length,
        ).toBeGreaterThan(1),
      { timeout: 3000 },
    )
    fireEvent.pointerDown(disc(), { clientX: 100, clientY: 10 })
    screen.getByRole('button', { name: 'Loop a scratch on the record' })
    fireEvent.pointerUp(disc())
    expect(player.hand).toHaveBeenLastCalledWith(null)

    act(() => labApi.pedals!.scratch!(0))
    act(() => labApi.pedals!.scratch!(0.5))
    await waitFor(() =>
      expect(player.hand).toHaveBeenLastCalledWith(expect.closeTo(turn / 2, 0)),
    )
  })
})

describe('coming and going', () => {
  const TUNE = { tune: 'station', at: { x: 0.2, y: 0.3 } }

  test('stops a tune bender was playing, and leaves it the tune', async () => {
    const { engine, view } = await open()
    view.rerender(<Lab engine={engine} here={false} />)
    location.hash = '#story=bender'
    act(() => {
      drums.bender.put(TUNE)
      drums.toggleTrack(BENDER)
    })
    await settle()
    expect(drums.playing).toBe(BENDER)
    location.hash = '#story=pedals'
    view.rerender(<Lab engine={engine} />)
    await settle()
    expect(drums.playing).toBe(null)
    await press('Play')
    location.hash = '#story=vhs'
    view.rerender(<Lab engine={engine} here={false} />)
    await settle()
    expect(drums.playing).toBe(null)
    expect(drums.bender.board()).toBe(TUNE)
  })

  test('leaves another sound that is playing alone', async () => {
    const { engine, view } = await open()
    act(() => drums.toggleTrack(TRACK))
    location.hash = '#story=vhs'
    view.rerender(<Lab engine={engine} here={false} />)
    await settle()
    expect(drums.playing).toBe(TRACK)
  })

  test('puts the picture back as the reader leaves, or picks another sound', async () => {
    const { engine, view } = await open()
    await play(engine)
    await sound(engine)
    act(() => drums.toggleTrack(TRACK))
    expect(engine.setImageSource).toHaveBeenCalledTimes(1)
    expect(drums.playing).toBe(TRACK)
    await play(engine)
    await sound(engine)
    location.hash = '#story=vhs'
    view.rerender(<Lab engine={engine} here={false} />)
    expect(engine.setImageSource).toHaveBeenCalledTimes(2)
  })

  test('plays on when an edited address opens the page again', async () => {
    const { engine, view } = await open()
    await play(engine)
    player.film.mockClear()
    location.hash = `#story=pedals&on=${SECOND.id}`
    view.rerender(<Lab engine={engine} here={false} />)
    view.rerender(<Lab engine={engine} />)
    await settle()
    expect(drums.playing).toBe(BENDER)
    expect(player.run).not.toHaveBeenCalledWith(false)
    expect(on()).toEqual([SECOND.id])
    expect(board()).toMatchObject(patchOf(SECOND))
    await waitFor(() => expect(player.film).toHaveBeenCalled())
  })

  test('puts the picture back while the effect is off, until a pedal is touched', async () => {
    const { engine, view } = await open()
    await play(engine)
    await sound(engine)
    const wrote = vi.fn()
    engine.subscribeControls(wrote)
    view.rerender(<Lab engine={engine} plain />)
    expect(engine.setImageSource).toHaveBeenLastCalledWith(bitmap, 4 / 3)
    expect(wrote).not.toHaveBeenCalled()
    await stomp(SECOND)
    expect(wrote).toHaveBeenCalled()
    player.film.mockClear()
    view.rerender(<Lab engine={engine} />)
    await waitFor(() => expect(player.film).toHaveBeenCalled())
  })

  test('says so when the browser keeps the picture’s pixels back', async () => {
    const { engine } = await open()
    vi.spyOn(engine.audioState, 'nodeTime').mockReturnValue(1)
    keptBack = true
    await press('Play')
    act(() => hear(report()))
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('does not let this page read it'),
      ),
    )
    expect(player.film).not.toHaveBeenCalled()
  })
})

describe('the pedals for a script', () => {
  test('lists them, stomps, moves a pad, strikes and plays', async () => {
    await open()
    act(() => labApi.pedals!.play())
    await settle()
    expect(drums.playing).toBe(BENDER)
    act(() => {
      labApi.pedals!.stomp(FIRST.id)
      labApi.pedals!.pad(SECOND.id, 2, 0.4)
    })
    expect(on()).toEqual([SECOND.id])
    expect(pad(SECOND)).toBeTruthy()
    const { pedals, playing, link } = labApi.pedals!.describe()
    expect(playing).toBe(true)
    expect(link).toBe('https://cmdcolin.github.io/bender/app/#p=abc')
    expect(pedals.map(p => p.id)).toEqual(PICTURE_PEDALS.map(p => p.id))
    expect(pedals[1]).toMatchObject({
      name: SECOND.name,
      kind: SECOND.kind,
      on: true,
      pad: { x: 1, y: 0.4 },
    })
    act(() => labApi.pedals!.stomp(SECOND.id, true))
    expect(on()).toEqual([SECOND.id])
    act(() => labApi.pedals!.strike('clap'))
    expect(player.strike).toHaveBeenLastCalledWith('clap')
    act(() => labApi.pedals!.stop())
    expect(drums.playing).toBe(null)
    expect(() => labApi.pedals!.stomp('theremin')).toThrow(
      'No pedal "theremin"',
    )
  })
})
