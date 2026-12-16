import { describe, expect, test } from 'vitest'

import {
  buildPage,
  CC_COLS,
  CC_ROWS,
  CC_SET,
  GLYPH_W,
} from '../../core/gpu/captionrom'
import { ACTIVE_WIDTH } from '../../core/signal/constants'
import { pageRows } from './chyronPage'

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
  const page = buildPage(pageRows('SATURDAY MORNING').join('\n'))
  const rest = onScreen(page, null)

  test('shows the caption once at rest', () => {
    expect(rest.match(/SATURDAY/g)).toHaveLength(1)
    expect(rest.match(/MORNING/g)).toHaveLength(1)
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
