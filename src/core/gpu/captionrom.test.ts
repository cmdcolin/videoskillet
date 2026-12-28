import { describe, expect, it } from 'vitest'

import { CAPTION_FONT } from './captionfont'
import {
  buildCaptionRom,
  buildFullPage,
  buildTvPage,
  CC_BLOCK,
  CC_BUF_LEN,
  CC_COLS,
  CC_MOSAIC,
  CC_PAGE,
  CC_SET,
  CG_ROWS,
  GLYPH_COUNT,
  GLYPH_FIRST,
  GLYPH_H,
  mosaicChar,
  mosaicOf,
  TV_CORNER_COLS,
  TV_LINE_COLS,
} from './captionrom'

const glyph = (rom: Uint32Array, ch: string) => {
  const i = ch.codePointAt(0)! - GLYPH_FIRST
  return Array.from(rom.subarray(i * GLYPH_H, (i + 1) * GLYPH_H))
}

describe('buildCaptionRom', () => {
  it('fills the font half from the committed font, without a canvas', () => {
    expect(CAPTION_FONT.length).toBe(GLYPH_COUNT * GLYPH_H)
    const rom = buildCaptionRom()
    expect(rom.length).toBe(CC_BUF_LEN)
    expect(glyph(rom, ' ').every(r => r === 0)).toBe(true)
    for (const ch of 'AZaz09#') {
      expect(glyph(rom, ch).some(r => r !== 0)).toBe(true)
    }
    expect(glyph(rom, 'A')).not.toEqual(glyph(rom, 'B'))
    expect(rom.subarray(CC_PAGE).every(v => v === 0)).toBe(true)
  })
})

describe('buildTvPage', () => {
  const glyphOf = (ch: string) => (ch.codePointAt(0)! - GLYPH_FIRST) | CC_SET

  it('sets the channel against the right of its corner', () => {
    const page = buildTvPage({ corner: '7', line: '' })
    expect(Array.from(page.subarray(0, TV_CORNER_COLS))).toEqual([
      0,
      0,
      glyphOf('7'),
    ])
  })

  it('centres the line and draws a block for each full block', () => {
    const page = buildTvPage({ corner: '', line: 'V██-' })
    const line = Array.from(page.subarray(TV_CORNER_COLS))
    const at = (TV_LINE_COLS - 4) / 2
    expect(line.slice(at, at + 4)).toEqual([
      glyphOf('V'),
      CC_BLOCK | CC_SET,
      CC_BLOCK | CC_SET,
      glyphOf('-'),
    ])
    expect(line.filter(c => c !== 0)).toHaveLength(4)
  })

  it('cuts a line longer than the row', () => {
    const page = buildTvPage({ corner: '', line: 'x'.repeat(40) })
    expect(page).toHaveLength(TV_CORNER_COLS + TV_LINE_COLS)
    expect(Array.from(page.subarray(TV_CORNER_COLS)).every(c => c !== 0)).toBe(
      true,
    )
  })
})

describe('the generator’s page', () => {
  it('holds every pattern of blocks under a character of its own', () => {
    const chars = Array.from({ length: 64 }, (_, blocks) => mosaicChar(blocks))
    expect(new Set(chars).size).toBe(64)
    chars.forEach((ch, blocks) => expect(mosaicOf(ch)).toBe(blocks))
    expect(mosaicOf('A')).toBeNull()
  })

  it('writes letters and blocks from the top left, and cuts what runs off', () => {
    const rows = ['A█', '', `${'B'.repeat(CC_COLS)}C`]
    const page = buildFullPage(
      [...rows, ...Array.from({ length: 20 }, () => 'D')].join('\n'),
    )
    expect(page.length).toBe(CG_ROWS * CC_COLS)
    expect(page[0]).toBe((0x41 - 0x20) | CC_SET)
    expect(page[1]).toBe(0b111111 | CC_MOSAIC | CC_SET)
    expect(page[2]).toBe(0)
    expect(page[CC_COLS]).toBe(0)
    expect(page[2 * CC_COLS + CC_COLS - 1]).toBe((0x42 - 0x20) | CC_SET)
    expect(page[3 * CC_COLS]).toBe((0x44 - 0x20) | CC_SET)
  })
})
