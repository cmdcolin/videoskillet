import { useSyncExternalStore } from 'react'

import { CG_ROWS, mosaicChar } from '../../core/gpu/captionrom'
import { CC_COLS } from '../../core/signal/captionwrap'

import type { Engine } from '../../core/gpu/pipeline'
import type { Codec } from '../hashParams'

// A drawing on the generator's page. A cell holds a grid of blocks two across and
// three down, so the page is a grid of 64 by 48.
export const BLOCKS_ACROSS = CC_COLS * 2
export const BLOCKS_DOWN = CG_ROWS * 3

// The six blocks of every cell, as the bits of a number.
export type Drawing = readonly number[]

export const BLANK: Drawing = Array.from({ length: CC_COLS * CG_ROWS }, () => 0)

export interface Block {
  x: number
  y: number
}

export const TOOLS = ['pen', 'fat pen', 'eraser', 'move'] as const
export type Tool = (typeof TOOLS)[number]

// The blocks between two that a hand passed. A browser reports a fast hand only
// every few blocks.
const between = (from: Block, to: Block): Block[] => {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1)
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: Math.round(from.x + ((to.x - from.x) * i) / steps),
    y: Math.round(from.y + ((to.y - from.y) * i) / steps),
  }))
}

const FAT = [-1, 0, 1]

// The drawing after a stroke from one block to another. A stroke that lights
// nothing new hands back the same drawing.
export const stroked = (
  drawing: Drawing,
  from: Block,
  to: Block,
  tool: Exclude<Tool, 'move'>,
): Drawing => {
  const next = [...drawing]
  const round = tool === 'pen' ? [0] : FAT
  for (const { x, y } of between(from, to))
    for (const dy of round)
      for (const dx of round) {
        const [bx, by] = [x + dx, y + dy]
        if (bx < 0 || by < 0 || bx >= BLOCKS_ACROSS || by >= BLOCKS_DOWN)
          continue
        const cell = Math.floor(by / 3) * CC_COLS + Math.floor(bx / 2)
        const bit = 1 << ((by % 3) * 2 + (bx % 2))
        next[cell] = tool === 'eraser' ? next[cell]! & ~bit : next[cell]! | bit
      }
  return next.every((cell, i) => cell === drawing[i]) ? drawing : next
}

export const fromRows = (rows: readonly string[], at: Block): Drawing =>
  rows.reduce(
    (drawing, row, y) =>
      Array.from(row).reduce(
        (so, ch, x) =>
          ch === '#'
            ? stroked(
                so,
                { x: at.x + x, y: at.y + y },
                { x: at.x + x, y: at.y + y },
                'pen',
              )
            : so,
        drawing,
      ),
    BLANK,
  )

const rowsOf = (drawing: Drawing) =>
  Array.from({ length: CG_ROWS }, (_, r) =>
    drawing.slice(r * CC_COLS, (r + 1) * CC_COLS),
  )

// The page the generator is given.
export const pageOf = (drawing: Drawing) =>
  rowsOf(drawing)
    .map(row => row.map(mosaicChar).join('').trimEnd())
    .join('\n')

const SIXES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

// A drawing in the address: a letter for each cell, and a row up to its last lit
// one.
export const DRAWING: Codec<Drawing> = {
  read: text => {
    const rows = text.split('.')
    if (rows.length > CG_ROWS || rows.some(row => row.length > CC_COLS))
      return null
    const drawing = [...BLANK]
    for (const [r, row] of rows.entries())
      for (const [c, letter] of Array.from(row).entries()) {
        const cell = SIXES.indexOf(letter)
        if (cell < 0) return null
        drawing[r * CC_COLS + c] = cell
      }
    return drawing
  },
  write: drawing =>
    rowsOf(drawing)
      .map(row =>
        row
          .map(cell => SIXES[cell]!)
          .join('')
          .replace(/A+$/, ''),
      )
      .join('.')
      .replace(/\.+$/, ''),
}

// Sunglasses, where her eyes are.
export const GLASSES = fromRows(
  [
    '######################',
    '..#######..#######....',
    '..#######..#######....',
    '...#####....#####.....',
    '....###......###......',
  ],
  { x: 14, y: 25 },
)

// What the picture and the panel share while a hand draws: the picture takes the
// strokes and the panel has the tools.
interface Shared {
  on: boolean
  tool: Tool
  // How far the drawing has been moved, as a share of the picture.
  at: { x: number; y: number }
  // Whether a hand is on it, which holds a drifting one still.
  held: boolean
}

interface Corner {
  cgX: number
  cgY: number
}

const undrawn = (_start: Block, _to: Block, _first: boolean) => {}

const makeBoard = () => {
  let corner: Corner = { cgX: 0, cgY: 0 }
  let draw = undrawn
  let now: Shared = {
    on: false,
    tool: 'pen',
    at: { x: 0, y: 0 },
    held: false,
  }
  const heard = new Set<() => void>()
  return {
    get: () => now,
    set: (patch: Partial<Shared>) => {
      now = { ...now, ...patch }
      for (const hear of heard) hear()
    },
    subscribe: (hear: () => void) => {
      heard.add(hear)
      return () => {
        heard.delete(hear)
      }
    },
    // Where the page's top left corner is, which a drifting drawing carries along.
    corner: () => corner,
    place: (at: Corner) => {
      corner = at
    },
    // The picture hands each stretch of a stroke to the panel, which has the
    // drawing.
    stroke: (start: Block, to: Block, first: boolean) => draw(start, to, first),
    onStroke: (to: typeof draw) => {
      draw = to
      return () => {
        draw = undrawn
      }
    },
  }
}

export type DrawingBoard = ReturnType<typeof makeBoard>

const boards = new WeakMap<Engine, DrawingBoard>()

export const drawingBoardFor = (engine: Engine) => {
  const found = boards.get(engine)
  if (found !== undefined) return found
  const made = makeBoard()
  boards.set(engine, made)
  return made
}

export const useDrawingBoard = (board: DrawingBoard) =>
  useSyncExternalStore(board.subscribe, board.get, board.get)
