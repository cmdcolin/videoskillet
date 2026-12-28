import { CC_ROWS, GLYPH_H, GLYPH_W } from '../../core/gpu/captionrom'
import { clamp } from '../../core/math'
import { CC_COLS, wrapText } from '../../core/signal/captionwrap'
import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../../core/signal/constants'

import type { Controls } from '../../core/controls'

// How the words move: up the screen a row at a time, along the foot of it, or
// not at all.
export const SCROLLS = ['roll', 'crawl', 'still'] as const
export type Scroll = (typeof SCROLLS)[number]

export const SIZE = { min: 3, max: 10, step: 0.25, home: 6 } as const

// The cells of a row that fit between the edges of the tube.
const cellsAcross = (size: number) =>
  clamp(Math.floor((0.9 * ACTIVE_WIDTH) / (GLYPH_W * size)), 4, CC_COLS)

// The height of one row, and the width of one cell, as shares of the picture.
const rowOf = (size: number) => (GLYPH_H * size) / ACTIVE_HEIGHT
const cellOf = (size: number) => (GLYPH_W * size) / ACTIVE_WIDTH

// Words at rest. At the opening size column line A3 is worth eight cells, so a row
// centred on cell 8 has letters on both sides of it, and holding A3 moves the
// right-hand letters over the left-hand ones.
const MIDDLE = 4 / 7
// Column line A4 is worth sixteen cells. Where a row shows no more than that, the
// generator keeps a second copy of it one cell into the second half, past the
// right edge, where only a held A4 reads it. The cell's margin keeps the copy
// clear of the edge of the tube.
const HIDDEN_COPY = 17

export const pageRows = (words: string, size: number = SIZE.home) => {
  const across = cellsAcross(size)
  const longest = across < 10 ? across : across - 3
  return wrapText(words, longest).map(row => {
    const long = Array.from(row).length
    const before = clamp(
      Math.round(across * MIDDLE) - Math.ceil(long / 2),
      0,
      across - long,
    )
    const shown = `${' '.repeat(before)}${row}`
    return across < HIDDEN_COPY ? shown.padEnd(HIDDEN_COPY) + row : shown
  })
}

// Where the generator's block of rows stands, and what is written in it.
export interface Page {
  text: string
  where: Pick<Controls, 'cgScale' | 'cgX' | 'cgY'>
}

export interface Programme {
  // How many seconds pass before it starts again.
  lap: number
  at: (seconds: number) => Page
}

// A comfortable pace to read at, in letters a second.
const ROLL_PACE = 13
const CRAWL_PACE = 7

// The rows climb without a stop. The page RAM has only four, so each time the
// block has climbed by one it drops back and every row moves up a place, with the
// next coming in under the foot of the picture.
const rolled = (words: string, size: number): Programme => {
  const across = Math.min(cellsAcross(size), CC_COLS)
  // One empty row parts the end from the beginning, so words are always up.
  const rows = [...wrapText(words, across), '']
  const rowSeconds = across / ROLL_PACE
  return {
    lap: rows.length * rowSeconds,
    at: seconds => {
      // It opens with two rows up, so there is something to read at once.
      const climbed = 2 + seconds / rowSeconds
      const top = Math.floor(climbed) - (CC_ROWS - 1)
      return {
        text: Array.from(
          { length: CC_ROWS },
          (_, r) => rows[(top + r + CC_ROWS * rows.length) % rows.length]!,
        ).join('\n'),
        where: {
          cgScale: size,
          cgX: 0.06,
          cgY: 1 - (CC_ROWS - 1 + (climbed % 1)) * rowOf(size),
        },
      }
    },
  }
}

// One row that slides left by less than a cell, and then drops back as every
// letter moves along a place.
const crawled = (words: string, size: number): Programme => {
  const line = Array.from(`${words}${' '.repeat(cellsAcross(size))}`)
  return {
    lap: line.length / CRAWL_PACE,
    at: seconds => {
      const gone = seconds * CRAWL_PACE
      const first = Math.floor(gone)
      const row = Array.from(
        { length: CC_COLS },
        (_, c) => line[(first + c) % line.length]!,
      )
      return {
        text: [
          ...Array.from({ length: CC_ROWS - 1 }, () => ''),
          row.join(''),
        ].join('\n'),
        where: {
          cgScale: size,
          cgX: -(gone % 1) * cellOf(size),
          cgY: Math.max(0, 0.94 - CC_ROWS * rowOf(size)),
        },
      }
    },
  }
}

// The first sentence, because the page holds four rows.
const FIRST_SENTENCE = /^.*?[.!?](?=\s|$)/

const held = (words: string, size: number): Programme => {
  const first = FIRST_SENTENCE.exec(words)?.[0] ?? words
  const page = {
    text: pageRows(first, size).slice(0, CC_ROWS).join('\n'),
    where: {
      cgScale: size,
      cgX: 0.08,
      cgY: Math.max(0, 1.02 - CC_ROWS * rowOf(size)),
    },
  }
  return { lap: 1, at: () => page }
}

// A drawing covers the picture. Left to drift, it wanders over it on two waves whose
// periods never line up.
const DRAWN = { cgScale: 2.6, cgX: 0.06, cgY: 0 }
export const DRAWN_BLOCK = {
  across: (DRAWN.cgScale * GLYPH_W) / 2 / ACTIVE_WIDTH,
  down: (DRAWN.cgScale * GLYPH_H) / 3 / ACTIVE_HEIGHT,
}
export const drawnAt = (
  moved: { x: number; y: number },
  seconds: number,
): Page['where'] => ({
  cgScale: DRAWN.cgScale,
  cgX: DRAWN.cgX + moved.x + 0.18 * Math.sin(seconds * 1.1),
  cgY: DRAWN.cgY + moved.y + 0.12 * Math.sin(seconds * 1.43),
})

const HOW = { roll: rolled, crawl: crawled, still: held }

export const programme = (how: Scroll, words: string, size: number) =>
  HOW[how](words, size)
