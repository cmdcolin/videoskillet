import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { MoreContext } from '../moreContext'
import { JoystickPanel, JoystickStage } from './joystick'

vi.mock('../techno', () => ({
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
  vi.useRealTimers()
  cleanup()
  location.hash = ''
})

const open = (more = true, hash = '#story=joystick') => {
  location.hash = hash
  const engine = fakeEngine()
  const props = storyProps(engine)
  render(
    <MoreContext value={more}>
      <JoystickStage {...props} />
      <JoystickPanel {...props} />
    </MoreContext>,
  )
  return engine
}

const stick = () => screen.getByRole('slider', { name: 'Joystick' })

// An event takes its `timeStamp` from the clock, and a throw reads the hand's
// speed off it, so these set it.
// React reads a `timeStamp` of 0 as none, so the times start from a second in.
const at = (event: Event, el: Element, timeStamp: number) => {
  Object.defineProperty(event, 'timeStamp', { value: 1000 + timeStamp })
  fireEvent(el, event)
}

const grab = (x: number, y: number, timeStamp = 0) => {
  const el = stick()
  el.setPointerCapture = vi.fn()
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect
  at(
    createEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1 }),
    el,
    timeStamp,
  )
}

const release = (timeStamp: number) => {
  const el = stick()
  at(createEvent.pointerUp(el, { pointerId: 1 }), el, timeStamp)
}

const frames = (n: number) => {
  for (let i = 0; i < n; i++)
    act(() => {
      vi.advanceTimersByTime(16)
    })
}

const fakeFrames = () =>
  vi.useFakeTimers({
    toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
  })

describe('the video synth joystick', () => {
  test('opens on the torn slabs with the stick in the middle of both knobs', () => {
    const c = open().getControls()
    expect(c.synthAHz).toBeCloseTo(4 * 59.94)
    expect(c.synthDelayUs).toBeCloseTo(9)
    expect(c.synthBSrc).toBe(0)
    expect(c.hvSagUs).toBeGreaterThan(0)
  })

  test('turns the two knobs wherever the picture is grabbed and dragged', () => {
    const engine = open()
    grab(0, 300)
    expect(engine.getControls().synthAHz).toBeCloseTo(3 * 59.94)
    expect(engine.getControls().synthDelayUs).toBeCloseTo(4)
    fireEvent.pointerMove(stick(), { clientX: 400, clientY: 0, pointerId: 1 })
    expect(engine.getControls().synthAHz).toBeCloseTo(6 * 59.94)
    expect(engine.getControls().synthDelayUs).toBeCloseTo(14)
    fireEvent.pointerUp(stick(), { pointerId: 1 })
    fireEvent.pointerMove(stick(), { clientX: 200, clientY: 150, pointerId: 1 })
    expect(engine.getControls().synthAHz).toBeCloseTo(6 * 59.94)
  })

  test('Reset stops a thrown stick and puts it back in the middle', () => {
    fakeFrames()
    const engine = open()
    const home = engine.getControls()
    grab(200, 150)
    at(
      createEvent.pointerMove(stick(), {
        clientX: 300,
        clientY: 100,
        pointerId: 1,
      }),
      stick(),
      40,
    )
    release(50)
    frames(3)
    expect(engine.getControls().synthAHz).not.toBeCloseTo(home.synthAHz)
    fireEvent.click(
      screen.getByRole('button', { name: 'Reset torn slabs stick' }),
    )
    frames(5)
    expect(engine.getControls().synthAHz).toBeCloseTo(home.synthAHz)
    expect(engine.getControls().synthDelayUs).toBeCloseTo(home.synthDelayUs)
  })

  test('plays the next patch from where the stick is and lets go of the last', () => {
    const engine = open()
    grab(400, 0)
    release(1000)
    fireEvent.click(screen.getByRole('button', { name: 'oil slick' }))
    const c = engine.getControls()
    expect(c.synthDelayUs).toBeCloseTo(8)
    expect(c.synthVca).toBeCloseTo(0.5)
    expect(c.synthAHz).toBe(15834)
    expect(c.cfbMix).toBe(0)
    expect(screen.queryByText(/how far the bright parts slide/)).not.toBe(null)
  })

  test('moves the stick with the arrow keys', () => {
    const engine = open()
    fireEvent.keyDown(stick(), { key: 'ArrowUp' })
    expect(engine.getControls().synthDelayUs).toBeCloseTo(9.25)
  })

  test('throws the stick when the hand lets go mid-move', () => {
    fakeFrames()
    const engine = open()
    grab(200, 150, 0)
    const el = stick()
    at(
      createEvent.pointerMove(el, { clientX: 200, clientY: 110, pointerId: 1 }),
      el,
      40,
    )
    release(40)
    const letGo = engine.getControls().synthDelayUs
    frames(10)
    expect(engine.getControls().synthDelayUs).toBeGreaterThan(letGo * 1.1)
    expect(stick().dataset.flying).toBe('true')
  })

  test('leaves the stick where a still hand lets go', () => {
    fakeFrames()
    const engine = open()
    grab(200, 150, 0)
    release(500)
    frames(10)
    expect(engine.getControls().synthAHz).toBeCloseTo(4 * 59.94)
  })

  test('throws the stick on each kick once the beat is on', () => {
    fakeFrames()
    const engine = open()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    fireEvent.click(screen.getByRole('button', { name: 'Throw on the beat' }))
    expect(play).toHaveBeenCalled()
    const audio = engine.audioState as { hit: number }
    const still = engine.getControls().synthDelayUs
    frames(5)
    expect(engine.getControls().synthDelayUs).toBe(still)
    // A quarter turn, so the kick throws the stick along the knob read here.
    vi.spyOn(Math, 'random').mockReturnValue(0.25)
    audio.hit = 1
    frames(10)
    expect(engine.getControls().synthDelayUs).not.toBeCloseTo(still)
    expect(stick().dataset.flying).toBe('true')
  })

  test('leaves the stick alone on a kick while the beat is off', () => {
    fakeFrames()
    const engine = open()
    const still = engine.getControls().synthDelayUs
    ;(engine.audioState as { hit: number }).hit = 1
    frames(10)
    expect(engine.getControls().synthDelayUs).toBe(still)
  })

  test('cuts into sync on lost sync and lets go of it on the next patch', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('button', { name: 'lost sync' }))
    expect(engine.getControls().synthSyncIre).toBeCloseTo(41)
    fireEvent.click(screen.getByRole('button', { name: 'oil slick' }))
    const c = engine.getControls()
    expect(c.synthSyncIre).toBe(0)
    expect(c.synthCvSrc).toBe(1)
    expect(c.synthVca).toBeCloseTo(0.25)
  })
})

describe("the joystick's sticks in the panel", () => {
  const panelStick = (patch = 'torn slabs') =>
    screen.getByRole('slider', { name: `${patch} stick` })

  const press = (patch: string, x: number, y: number) => {
    const el = panelStick(patch)
    el.setPointerCapture = vi.fn()
    el.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
    fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1 })
  }

  const lit = () =>
    screen
      .getAllByRole('button', { pressed: true })
      .map(button => button.textContent)

  test('opens on three, beside the one that is playing', () => {
    open(false, '#story=joystick&patch=lostsync')
    const shown = () =>
      screen
        .getAllByRole('slider', { name: / stick$/ })
        .map(pad => pad.getAttribute('aria-label'))
    expect(shown()).toEqual([
      'torn slabs stick',
      'torn bands stick',
      'lost sync stick',
      'slant stick',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'slant' }))
    expect(shown()).toEqual([
      'torn slabs stick',
      'torn bands stick',
      'slant stick',
    ])
  })

  test('shows all six at once with their knobs named, the playing one lit', () => {
    open()
    expect(screen.getAllByRole('slider', { name: / stick$/ })).toHaveLength(6)
    expect(screen.getByText('shove')).not.toBe(null)
    expect(screen.getByText('roll')).not.toBe(null)
    expect(lit()).toEqual(['torn slabs'])
  })

  test('turns the same two knobs as the picture', () => {
    const engine = open()
    press('torn slabs', 100, 0)
    expect(engine.getControls().synthAHz).toBeCloseTo(6 * 59.94)
    expect(engine.getControls().synthDelayUs).toBeCloseTo(14)
  })

  test('puts a stick’s patch on when it is grabbed, and plays it there', () => {
    const engine = open()
    press('slant', 100, 0)
    const c = engine.getControls()
    expect(c.synthAHz).toBeCloseTo(70)
    expect(c.synthDelayUs).toBeCloseTo(20)
    expect(c.hvSagUs).toBe(0)
    expect(lit()).toEqual(['slant'])
  })

  test('puts a stick’s patch on from the arrow keys', () => {
    const engine = open()
    fireEvent.keyDown(panelStick('lost sync'), { key: 'ArrowUp' })
    expect(engine.getControls().synthSyncIre).toBeCloseTo(41.35)
    expect(lit()).toEqual(['lost sync'])
  })

  test('follows the stick when the picture moves it, and rests the others', () => {
    open()
    grab(0, 300)
    expect(panelStick().getAttribute('aria-valuenow')).toBe('-1')
    const ball = (patch: string) =>
      panelStick(patch).querySelector('circle:last-child')!.getAttribute('cx')
    expect(ball('torn slabs')).toBe('-1')
    expect(ball('slant')).toBe('0')
  })
})
