// The caption decoder's memory, as one buffer: a font ROM baked once at
// construction and the page RAM the decoder writes a character at a time.
//
// They share a binding for two reasons. `decode` already carries seven storage
// buffers and eight is the floor WebGPU guarantees, so a ninth would be a
// device that works here and refuses somewhere else. And on the chip this is
// modelling they genuinely are one memory — which is why bending an address
// line reaches the glyphs and the page alike.
//
// A cell is a glyph index with a flag above it. Odd parity is what line 21
// protects each character with, and a decoder that caught a failure drew a
// solid block rather than guessing, so the flag has to survive as far as the
// painter.

import { CC_COLS, wrapCaption } from '../signal/captionwrap'
import { CAPTION_FONT } from './captionfont'

// Cells on the wire per line: seven of run-in, two blank, three start bits and
// two eight-bit characters. Both ends index the same grid off this.
export const CC_CELLS = 28

export { CC_COLS }
export const CC_ROWS = 4 // roll-up depth: the rows that scroll as one
export const GLYPH_W = 8
export const GLYPH_H = 12
export const GLYPH_FIRST = 0x20
export const GLYPH_COUNT = 96 // 0x20..0x7f, the printable half

export const CC_BLOCK = 1 << 8 // parity failed: draw the block, not a guess
// A cell the decoder has actually written. Glyph 0 is a space, so without this
// an untouched cell and a received space would be the same value — and they
// are not, because the caption's black box only covers what arrived.
export const CC_SET = 1 << 9
// A cell of the switcher's generator that holds a block graphic in place of a
// character: its low six bits are the lit blocks of a grid two across and three
// down, from the top left. A teletext chip made these from the code itself, so
// they come from no font.
export const CC_MOSAIC = 1 << 10

const FONT_LEN = GLYPH_COUNT * GLYPH_H
export const CC_PAGE = FONT_LEN // first cell of page RAM
export const CC_CURSOR = CC_PAGE + CC_ROWS * CC_COLS

// The switcher's generator has a page of its own, which takes a drawing as well as
// a caption. After it comes how many of its cells are in use: a caption's four
// rows or the whole page.
export const CG_ROWS = 16
export const CG_CELLS = CC_PAGE + CG_ROWS * CC_COLS
export const CG_BUF_LEN = CG_CELLS + 1

// The set's own channel and volume readout. Sets built after the decoder
// mandate ran captions and the readout off one chip, so it shares this memory
// and its font: the channel in the corner, and one line along the bottom.
export const TV_CORNER_COLS = 3
export const TV_LINE_COLS = 24
export const TV_CORNER = CC_CURSOR + 1
export const TV_LINE = TV_CORNER + TV_CORNER_COLS
export const CC_BUF_LEN = TV_LINE + TV_LINE_COLS

export interface TvDisplay {
  corner: string
  line: string
}

export const TV_DARK: TvDisplay = { corner: '', line: '' }

// One u32 per glyph row, low bit leftmost. Wasteful against packing seven rows
// into two words, and worth it: every read of this buffer is a row lookup, and
// the packed form would put a shift and a mask in the painter's inner loop for
// 2 KiB.
//
// The font is committed data (`captionfont.ts`), so a Linux tab, a Mac tab
// and the headless renderer all decode the same glyphs.
export function buildCaptionRom(): Uint32Array {
  const rom = new Uint32Array(CC_BUF_LEN)
  rom.set(CAPTION_FONT)
  return rom
}

const cellOf = (ch: string) => {
  const code = ch.codePointAt(0) ?? 0x20
  return ch === '█'
    ? CC_BLOCK | CC_SET
    : code >= GLYPH_FIRST && code < GLYPH_FIRST + GLYPH_COUNT
      ? (code - GLYPH_FIRST) | CC_SET
      : CC_SET
}

const cellsOf = (text: string, cols: number, start: number) => {
  const row = new Uint32Array(cols)
  Array.from(text)
    .slice(0, cols - start)
    .forEach((ch, c) => {
      row[start + c] = cellOf(ch)
    })
  return row
}

// The readout's two pages, a full block drawn for each '█'. The channel sits
// against the right of its corner and the line is centred.
export function buildTvPage({ corner, line }: TvDisplay): Uint32Array {
  const n = Math.min(Array.from(line).length, TV_LINE_COLS)
  const page = new Uint32Array(TV_CORNER_COLS + TV_LINE_COLS)
  page.set(
    cellsOf(
      corner,
      TV_CORNER_COLS,
      Math.max(0, TV_CORNER_COLS - Array.from(corner).length),
    ),
  )
  page.set(
    cellsOf(line, TV_LINE_COLS, Math.floor((TV_LINE_COLS - n) / 2)),
    TV_CORNER_COLS,
  )
  return page
}

// The same memory laid out for a character generator that is *not* decoding
// anything: the page written straight from the text, because a box standing at
// the switcher has the words in hand rather than recovering them off a wire.
//
// The rows come from the same wrap the encoder rolls the page by, so the open
// and closed caption show the same words.
export function buildPage(text: string): Uint32Array<ArrayBuffer> {
  const page = new Uint32Array(CC_ROWS * CC_COLS)
  // The last rows rather than the first: a lower third that overran should show
  // where the text got to, the same way the roll-up page does.
  const shown = wrapCaption(text).slice(-CC_ROWS)
  shown.forEach((line, r) => {
    const row = r + CC_ROWS - shown.length
    Array.from(line).forEach((ch, c) => {
      page[row * CC_COLS + c] = pageCell(ch)
    })
  })
  return page
}

// Unicode's sextants, in the order of their patterns. Four patterns had characters
// of their own already, so the range leaves them out.
const SEXTANTS = 0x1fb00
const LEFT_HALF = 0b010101
const RIGHT_HALF = 0b101010
const FULL = 0b111111
const OWN: Readonly<Record<string, number>> = {
  ' ': 0,
  '▌': LEFT_HALF,
  '▐': RIGHT_HALF,
  '█': FULL,
}

// The lit blocks of a block graphic, or null for any other character.
export const mosaicOf = (ch: string): number | null => {
  const own = OWN[ch]
  if (own !== undefined) return own
  const nth = (ch.codePointAt(0) ?? 0) - SEXTANTS + 1
  if (nth < 1 || nth > FULL - 3) return null
  const past = nth >= LEFT_HALF ? nth + 1 : nth
  return past >= RIGHT_HALF ? past + 1 : past
}

export const mosaicChar = (blocks: number): string => {
  const own = Object.keys(OWN).find(ch => OWN[ch] === blocks)
  if (own !== undefined) return own
  const skipped = (blocks > LEFT_HALF ? 1 : 0) + (blocks > RIGHT_HALF ? 1 : 0)
  return String.fromCodePoint(SEXTANTS + blocks - skipped - 1)
}

const pageCell = (ch: string) => {
  const blocks = ch === ' ' ? null : mosaicOf(ch)
  if (blocks !== null) return blocks | CC_MOSAIC | CC_SET
  const code = ch.codePointAt(0) ?? GLYPH_FIRST
  return code >= GLYPH_FIRST && code < GLYPH_FIRST + GLYPH_COUNT
    ? (code - GLYPH_FIRST) | CC_SET
    : CC_SET
}

// A whole page for the switcher's generator, its rows as they are typed from the
// top. What runs past the page is cut off.
export function buildFullPage(text: string): Uint32Array<ArrayBuffer> {
  const page = new Uint32Array(CG_ROWS * CC_COLS)
  text
    .split('\n')
    .slice(0, CG_ROWS)
    .forEach((line, r) => {
      Array.from(line)
        .slice(0, CC_COLS)
        .forEach((ch, c) => {
          page[r * CC_COLS + c] = pageCell(ch)
        })
    })
  return page
}
