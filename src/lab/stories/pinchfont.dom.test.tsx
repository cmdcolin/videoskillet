import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import {
  buildPage,
  CC_COLS,
  CC_ROWS,
  CC_SET,
  GLYPH_W,
} from '../../core/gpu/captionrom'
import { ACTIVE_WIDTH } from '../../core/signal/constants'
import { fakeEngine, storyProps } from '../fakeEngine'
import { flushParams, readParam } from '../hashParams'
import { pageRows } from './chyronPage'
import { PinchfontPanel, PinchfontStage } from './pinchfont'

const SCALE = 6
const SHOWN_COLS = Math.ceil(ACTIVE_WIDTH / (GLYPH_W * SCALE))
const SPACE = 0

// The letters on screen with one page address line held, the way the shader's
// pageAddr ORs the held line into each cell's address.
const onScreen = (page: Uint32Array, line: number | null) =>
  Array.from({ length: CC_ROWS }, (_, row) =>
    Array.from({ length: SHOWN_COLS }, (_cell, col) => {
      const at = row * CC_COLS + col
      const cell = page[line === null ? at : at | (1 << line)] ?? 0
      return (cell & CC_SET) === 0 || (cell & 0xff) === SPACE
        ? ' '
        : String.fromCharCode(0x20 + (cell & 0xff))
    }).join(''),
  ).join('\n')

describe('the character generator page', () => {
  const page = buildPage(pageRows('TONIGHT AT ELEVEN').join('\n'))
  const rest = onScreen(page, null)

  test('shows the caption once at rest', () => {
    expect(rest.match(/TONIGHT/g)).toHaveLength(1)
    expect(rest.match(/ELEVEN/g)).toHaveLength(1)
  })

  test.each([0, 1, 2, 3, 4, 5, 6])(
    'holding A%i moves letters without emptying the caption',
    line => {
      const held = onScreen(page, line)
      expect(held.trim()).not.toBe('')
      expect(held).not.toBe(rest)
    },
  )
})

afterEach(() => {
  flushParams()
  cleanup()
  vi.unstubAllGlobals()
  // An address set through location.hash is announced later, in the next test.
  history.replaceState(null, '', '#')
})

describe('the character generator panel', () => {
  const open = () => {
    const engine = fakeEngine()
    const props = storyProps(engine)
    render(
      <>
        <PinchfontStage {...props} />
        <PinchfontPanel {...props} />
      </>,
    )
    return engine
  }
  const choice = (group: string, name: string) =>
    within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', {
      name,
    })

  test('cuts windows, and keeps a held page line through a change of preset', () => {
    history.replaceState(null, '', '#story=pinchfont&bench=cgPageAddr:2')
    const engine = open()
    expect(engine.getControls()).toMatchObject({ cgInvert: 0, cgTrailS: 0 })
    fireEvent.click(choice('Preset', 'windows'))
    expect(engine.getControls()).toMatchObject({
      cgInvert: 1,
      cgEdgeX: 0,
      cgTrailS: 2.5,
      cgPageAddr: 2,
    })
    fireEvent.click(choice('Preset', 'torn letters'))
    expect(engine.getControls()).toMatchObject({ cgInvert: 0, cgTrailS: 0 })
    fireEvent.click(choice('Cut as', 'windows'))
    expect(engine.getControls().cgInvert).toBe(1)
  })

  test('opens on a set that holds its lines still, with the words whole', () => {
    const board = open().getControls()
    expect(board).toMatchObject({ hvSagUs: 0, abl: 0, cgPageAddr: 0 })
    expect(board).toMatchObject({ misfireMode: 1, fbMix: 0 })
  })

  test('films the letters in a mirror, and tears them, until the pad takes both out', () => {
    const engine = open()
    fireEvent.click(screen.getByRole('radio', { name: 'woven' }))
    expect(engine.getControls()).toMatchObject({ fbMirror: 1, misfireMode: 1 })
    expect(engine.getControls().fbMix).toBeGreaterThan(0.4)
    const pad = screen.getByRole('slider', { name: 'Texture' })
    for (let i = 0; i < 8; i++) {
      fireEvent.keyDown(pad, { key: 'ArrowLeft', shiftKey: true })
      fireEvent.keyDown(pad, { key: 'ArrowDown', shiftKey: true })
    }
    expect(engine.getControls()).toMatchObject({ fbMix: 0, misfireMode: 0 })
    fireEvent.click(screen.getByRole('radio', { name: 'torn letters' }))
    expect(engine.getControls()).toMatchObject({ fbMix: 0, misfireMode: 1 })
  })

  test('slips both address counters while the throw is held', () => {
    const engine = open()
    fireEvent.keyDown(window, { key: 'a' })
    const plan = engine.startFault.mock.calls.at(-1)?.[0]
    expect(plan?.held).toBe(true)
    expect(plan?.peak.cgRomSlip).toBeGreaterThan(0)
    expect(plan?.peak.cgScale).toBeGreaterThan(engine.getControls().cgScale)
  })

  test('rolls the words up the screen, and holds them where asked', async () => {
    const engine = open()
    const { cgY } = engine.getControls()
    await waitFor(() => expect(engine.getControls().cgY).toBeLessThan(cgY))
    fireEvent.click(screen.getByRole('radio', { name: 'still' }))
    const held = engine.getControls().cgY
    await new Promise(done => setTimeout(done, 60))
    expect(engine.getControls().cgY).toBe(held)
    expect(engine.getCaption()).toContain('TONIGHT')
  })

  test('letters the words at the size the slider has, and keeps them scrolling', () => {
    const engine = open()
    fireEvent.change(screen.getByRole('slider', { name: 'Text size' }), {
      target: { value: '9' },
    })
    expect(engine.getControls().cgScale).toBe(9)
    fireEvent.click(screen.getByRole('radio', { name: 'torn face' }))
    expect(engine.getControls().cgScale).toBe(9)
    flushParams()
    expect(readParam('size')).toBe('9')
  })

  test('plays a random article, and names it until the words are edited', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            query: {
              pages: [{ title: 'Stotting', extract: 'A gazelle jumps.' }],
            },
          }),
      }),
    )
    const engine = open()
    fireEvent.click(screen.getByRole('button', { name: 'Random Wikipedia' }))
    await waitFor(() => expect(engine.getCaption()).toContain('gazelle'))
    flushParams()
    expect(readParam('article')).toBe('Stotting')
    fireEvent.change(screen.getByRole('textbox', { name: 'Caption' }), {
      target: { value: 'MY OWN WORDS' },
    })
    expect(engine.getCaption()).toContain('MY OWN')
    flushParams()
    expect(readParam('article')).toBeNull()
  })

  describe('while a drawing is up', () => {
    const drawing = () => {
      HTMLElement.prototype.setPointerCapture = () => {}
      const engine = open()
      fireEvent.click(choice('Show', 'drawing'))
      const picture = screen.getByRole('application', {
        name: 'Draw on the picture',
      })
      picture.getBoundingClientRect = () => new DOMRect(0, 0, 754, 480)
      const page = () => engine.setPage.mock.lastCall![0]
      const drag = (...points: (readonly [number, number])[]) => {
        const at = ([x, y]: readonly [number, number]) => ({
          clientX: x * 754,
          clientY: y * 480,
          button: 0,
          pointerId: 1,
        })
        fireEvent.pointerDown(picture, at(points[0]!))
        for (const point of points.slice(1))
          fireEvent.pointerMove(picture, at(point))
        fireEvent.pointerUp(picture)
      }
      return { engine, page, drag }
    }

    test('it opens with something drawn, and the picture takes the pen', () => {
      const { page, drag } = drawing()
      expect(page().trim()).not.toBe('')
      fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
      expect(page().trim()).toBe('')
      drag([0.1, 0.5], [0.8, 0.5])
      const rows = page().split('\n')
      const drawn = rows.filter(row => row.trim() !== '')
      expect(drawn).toHaveLength(1)
      // One stroke without a gap, though the hand was seen at its two ends.
      expect(drawn[0]!.trim()).not.toContain(' ')
      expect(Array.from(drawn[0]!.trim()).length).toBeGreaterThan(22)
      fireEvent.click(choice('Draw with', 'eraser'))
      drag([0.1, 0.5], [0.8, 0.5])
      expect(page().trim()).toBe('')
    })

    test('Undo goes back a stroke at a time', () => {
      const { page, drag } = drawing()
      const before = page()
      drag([0.1, 0.1], [0.2, 0.1])
      const once = page()
      drag([0.1, 0.9], [0.2, 0.9])
      const undo = screen.getByRole('button', { name: 'Undo' })
      fireEvent.click(undo)
      expect(page()).toBe(once)
      fireEvent.click(undo)
      expect(page()).toBe(before)
      expect(undo).toHaveProperty('disabled', true)
    })

    test('the move tool carries it, and a link keeps the drawing and its place', async () => {
      const { engine, drag, page } = drawing()
      const { cgX } = engine.getControls()
      fireEvent.click(choice('Draw with', 'move'))
      const before = page()
      drag([0.5, 0.5], [0.7, 0.5])
      await waitFor(() =>
        expect(engine.getControls().cgX).toBeCloseTo(cgX + 0.2),
      )
      expect(page()).toBe(before)
      flushParams()
      expect(readParam('moved')).toBe('0.2,0')
      expect(readParam('show-on')).toBe('drawing')
    })

    test('going back to words takes the picture and the page back', () => {
      const { engine } = drawing()
      fireEvent.click(choice('Show', 'words'))
      expect(screen.queryByRole('application', { name: /Draw/ })).toBeNull()
      expect(engine.getCaption()).toContain('TONIGHT')
      expect(engine.getControls().cgScale).toBe(6)
    })
  })
})
