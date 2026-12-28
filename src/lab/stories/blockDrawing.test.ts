import { describe, expect, test } from 'vitest'

import { mosaicOf } from '../../core/gpu/captionrom'
import {
  BLANK,
  BLOCKS_ACROSS,
  BLOCKS_DOWN,
  DRAWING,
  GLASSES,
  pageOf,
  stroked,
} from './blockDrawing'

import type { Drawing } from './blockDrawing'

const lit = (drawing: Drawing) =>
  drawing.reduce(
    (sum, cell) => sum + [0, 1, 2, 3, 4, 5].filter(b => cell & (1 << b)).length,
    0,
  )

describe('a drawing', () => {
  test('takes one block from the pen, and nine from the fat one', () => {
    const at = { x: 10, y: 10 }
    expect(lit(stroked(BLANK, at, at, 'pen'))).toBe(1)
    expect(lit(stroked(BLANK, at, at, 'fat pen'))).toBe(9)
  })

  test('joins two places a fast hand was seen at', () => {
    const line = stroked(BLANK, { x: 3, y: 5 }, { x: 40, y: 20 }, 'pen')
    expect(lit(line)).toBe(38)
  })

  test('is rubbed out by the eraser, and is the same one where nothing changes', () => {
    const at = { x: 8, y: 8 }
    const dot = stroked(BLANK, at, at, 'pen')
    expect(stroked(dot, at, at, 'pen')).toBe(dot)
    expect(lit(stroked(dot, at, at, 'eraser'))).toBe(0)
  })

  test('loses what runs off the page', () => {
    const corner = { x: BLOCKS_ACROSS - 1, y: BLOCKS_DOWN - 1 }
    expect(lit(stroked(BLANK, corner, corner, 'fat pen'))).toBe(4)
    expect(stroked(BLANK, { x: -9, y: -9 }, { x: -5, y: 60 }, 'pen')).toBe(
      BLANK,
    )
  })

  test('comes back whole from an address', () => {
    const drawing = stroked(GLASSES, { x: 0, y: 0 }, { x: 63, y: 47 }, 'pen')
    expect(DRAWING.read(DRAWING.write(drawing))).toEqual(drawing)
    expect(DRAWING.read(DRAWING.write(BLANK))).toEqual(BLANK)
    expect(DRAWING.read('not a drawing!')).toBeNull()
    expect(DRAWING.read('A'.repeat(33))).toBeNull()
  })

  test('is a page of block graphics', () => {
    const page = pageOf(GLASSES)
    expect(page.split('\n')).toHaveLength(16)
    for (const ch of page.replaceAll('\n', ''))
      expect(mosaicOf(ch)).not.toBeNull()
  })
})
