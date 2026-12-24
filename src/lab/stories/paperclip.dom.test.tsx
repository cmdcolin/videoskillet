import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { BOARD, PINS } from './CircuitBoard'
import { PaperclipPanel } from './paperclip'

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
  SVGElement.prototype.setPointerCapture = () => {}
})

afterEach(() => {
  flushParams()
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

const open = (hash = '#story=paperclip') => {
  location.hash = hash
  const engine = fakeEngine()
  let whack = () => {}
  render(
    <PaperclipPanel
      {...storyProps(engine, {
        onWhack: heard => {
          whack = heard
          return () => {}
        },
      })}
    />,
  )
  const board = screen.getByRole('application')
  board.getBoundingClientRect = () => new DOMRect(0, 0, BOARD.w, BOARD.h)
  return { engine, board, whack: () => whack() }
}

const at = (x: number, y: number) => ({
  clientX: x,
  clientY: y,
  button: 0,
  pointerId: 1,
})

describe('the paperclip', () => {
  test('opens dangling on the sync pin', () => {
    const { engine } = open()
    expect(engine.getControls()).toMatchObject({ clipPoint: 0, clipHz: 3.2 })
  })

  test.each(PINS.map((p, i) => [p.name, i] as const))(
    'shorts the %s pin while it is held there, and dangles when let go',
    (_, i) => {
      const { engine, board } = open('#story=paperclip&clip=160,176')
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

  test('bites less at the edge of a pin, and not at all off it', () => {
    const { engine, board } = open()
    const { x, y } = PINS[0]
    fireEvent.pointerDown(board, at(x + 18, y))
    expect(engine.getControls().clipBite).toBeCloseTo(0.625)
    fireEvent.pointerMove(board, at(x + 40, y))
    expect(engine.getControls().clipHz).toBe(0)
  })

  test('a number key holds the clip on its pin and puts it back after', () => {
    const { engine } = open()
    fireEvent.keyDown(window, { key: '4' })
    expect(engine.getControls()).toMatchObject({ clipPoint: 3, clipHz: 12 })
    fireEvent.keyUp(window, { key: '4' })
    expect(engine.getControls()).toMatchObject({ clipPoint: 0, clipHz: 3.2 })
  })

  test('comes off the board at a press', () => {
    const { engine } = open()
    fireEvent.click(screen.getByRole('button', { name: 'Take the clip off' }))
    expect(engine.getControls().clipHz).toBe(0)
  })

  test('a knock throws the clip onto another pin', () => {
    const { engine, whack } = open()
    act(whack)
    expect(engine.getControls().clipPoint).not.toBe(0)
    expect(engine.getControls().clipHz).toBe(3.2)
  })
})
