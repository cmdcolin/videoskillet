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

import { ClipContact } from '../../core/signal/clip'
import { hitLeft } from '../../core/signal/onset'
import { DrumsContext, useDrumMachine } from '../drumMachine'
import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { PINS, VIEW } from './CircuitBoard'
import { ShortcircuitPanel } from './shortcircuit'

import type { Drums } from '../drumMachine'
import type { FakeEngine } from '../fakeEngine'

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

const motion = vi.hoisted(() => ({ less: false }))
vi.mock('../../ui/useMediaQuery', () => ({
  useMediaQuery: (query: string) =>
    motion.less && query.includes('reduced-motion'),
  useClickWord: () => 'click',
}))

beforeEach(() => {
  motion.less = false
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  SVGElement.prototype.setPointerCapture = () => {}
})

afterEach(() => {
  flushParams()
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

const open = (hash = '#story=shortcircuit') => {
  location.hash = hash
  const engine = fakeEngine()
  let whack = () => {}
  render(
    <ShortcircuitPanel
      {...storyProps(engine, {
        onWhack: heard => {
          whack = () => heard(false)
          return () => {}
        },
      })}
    />,
  )
  const board = screen.getByRole('application')
  board.getBoundingClientRect = () => new DOMRect(0, 0, VIEW.w, VIEW.h)
  return { engine, board, whack: () => whack() }
}

const at = (x: number, y: number) => ({
  clientX: x,
  clientY: y,
  button: 0,
  pointerId: 1,
})

let drums: Drums
function WithDrums({ engine }: { engine: FakeEngine }) {
  const own = useDrumMachine(asEngine(engine), 1)
  useEffect(() => {
    drums = own
  })
  return (
    <DrumsContext value={own}>
      <ShortcircuitPanel {...storyProps(engine)} />
    </DrumsContext>
  )
}

describe('the short circuit', () => {
  test('opens dangling on the sync', () => {
    const { engine } = open()
    expect(engine.getControls()).toMatchObject({ clipPoint: 0, clipHz: 3.2 })
  })

  test.each(PINS.map((p, i) => [p.name, i] as const))(
    'shorts the %s while it is held there, and dangles when let go',
    (_, i) => {
      const { engine, board } = open('#story=shortcircuit&wire=160,176')
      expect(engine.getControls().clipHz).toBe(0)
      fireEvent.pointerDown(board, at(PINS[i]!.x, PINS[i]!.y))
      expect(engine.getControls()).toMatchObject({
        clipPoint: i,
        clipHz: 12,
        clipBite: 1,
      })
      fireEvent.pointerUp(board, at(PINS[i]!.x, PINS[i]!.y))
      expect(engine.getControls()).toMatchObject({ clipPoint: i, clipHz: 3.2 })
    },
  )

  test('shorts less at the edge of a point, and not at all off it', () => {
    const { engine, board } = open()
    const { x, y } = PINS[0]
    fireEvent.pointerDown(board, at(x + 18, y))
    expect(engine.getControls().clipBite).toBeCloseTo(0.625)
    fireEvent.pointerMove(board, at(x + 40, y))
    expect(engine.getControls().clipHz).toBe(0)
  })

  test('a number key holds the wire on its point and puts it back after', () => {
    const { engine } = open()
    fireEvent.keyDown(window, { key: '4' })
    expect(engine.getControls()).toMatchObject({ clipPoint: 3, clipHz: 12 })
    fireEvent.keyUp(window, { key: '4' })
    expect(engine.getControls()).toMatchObject({ clipPoint: 0, clipHz: 3.2 })
  })

  test('comes off the board at a press', () => {
    const { engine } = open()
    fireEvent.click(screen.getByRole('button', { name: 'Take the wire off' }))
    expect(engine.getControls().clipHz).toBe(0)
  })

  test('a knock throws the wire onto another point', () => {
    const { engine, whack } = open()
    act(whack)
    expect(engine.getControls().clipPoint).not.toBe(0)
    expect(engine.getControls().clipHz).toBe(3.2)
  })
  test.each([60, 30, 20])(
    'each kick shorts the circuit, and the wire lets go before the next at %i frames a second',
    fps => {
      location.hash = '#story=shortcircuit'
      const engine = fakeEngine()
      render(<WithDrums engine={engine} />)
      act(() => drums.toggleTrack(0))
      const { clipHz, clipDwellMs, clipBite, clipChatter } =
        engine.getControls()
      const [slot] = engine.getModSlots()
      expect(slot).toMatchObject({ target: 'clipHz', source: 'hit' })
      const { depth, min, max } = slot!
      const clip = new ClipContact()
      const beat = Math.floor((60 / 128) * fps)
      for (let kick = 0; kick < 4; kick++) {
        const levels = Array.from(
          { length: beat },
          (_, n) =>
            clip.step(
              {
                hz: clipHz + depth * (max - min) * hitLeft(n / fps),
                dwellMs: clipDwellMs,
                bite: clipBite,
                chatter: clipChatter,
                point: 'sync',
              },
              () => 0.5,
            )?.depth ?? 0,
        )
        expect(Math.max(...levels)).toBeGreaterThan(0.85)
        expect(levels.at(-1)).toBeLessThan(0.25)
      }
    },
  )
})

test('Cycle visits every point in turn until a hand takes the wire', async () => {
  const { engine, board } = open()
  // The address's change is announced later, and would stop the cycle.
  await new Promise(done => setTimeout(done, 20))
  vi.useFakeTimers()
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Cycle on the wire' }))
    const visited = [engine.getControls().clipPoint]
    for (let i = 0; i < PINS.length - 1; i++) {
      act(() => {
        vi.advanceTimersByTime(1200)
      })
      visited.push(engine.getControls().clipPoint)
    }
    expect(visited).toEqual([1, 2, 3, 0])
    fireEvent.pointerDown(board, at(PINS[2].x, PINS[2].y))
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(engine.getControls().clipPoint).toBe(2)
  } finally {
    vi.useRealTimers()
  }
})

test('a linked cycle leaves the wire still for a reader who asks for less motion', () => {
  motion.less = true
  open('#story=shortcircuit&cycle.wire=1')
  const cycle = screen.getByRole('button', { name: 'Cycle on the wire' })
  expect(cycle.ariaPressed).toBe('false')
  fireEvent.click(cycle)
  expect(cycle.ariaPressed).toBe('true')
})

test('a kick carries a cycling wire to the next point', async () => {
  location.hash = '#story=shortcircuit'
  // The change is announced later, and would put the wire back.
  await new Promise(done => setTimeout(done, 20))
  const engine = fakeEngine()
  render(<WithDrums engine={engine} />)
  fireEvent.click(screen.getByRole('button', { name: 'Cycle on the wire' }))
  expect(engine.getControls().clipPoint).toBe(1)
  engine.audioState.hit = 1
  await waitFor(() => expect(engine.getControls().clipPoint).toBe(2), {
    timeout: 500,
  })
})
