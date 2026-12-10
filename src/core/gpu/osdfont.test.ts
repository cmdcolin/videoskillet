import { describe, expect, it } from 'vitest'

import {
  OSD_CUE,
  OSD_PAUSE,
  OSD_PLAY,
  OSD_REV,
  OSD_SLOW,
} from '../signal/osdstate'
import {
  OSD_CELL_H,
  OSD_CELL_W,
  OSD_GLYPH_BASE,
  OSD_GLYPHS,
  OSD_LABEL_CELLS,
  OSD_LABEL_COUNT,
  OSD_TEXT,
  buildOsdRom,
} from './osdfont'

const rendered = (label: number) => {
  const rom = buildOsdRom()
  return Array.from({ length: OSD_CELL_H }, (_row, y) =>
    Array.from({ length: OSD_LABEL_CELLS * OSD_CELL_W }, (_dot, x) => {
      const glyph =
        rom[label * OSD_LABEL_CELLS + Math.floor(x / OSD_CELL_W)] ?? 0
      const bits = rom[OSD_GLYPH_BASE + glyph * OSD_CELL_H + y] ?? 0
      return (bits >> (x % OSD_CELL_W)) & 1 ? '#' : '.'
    })
      .join('')
      .replace(/\.+$/, ''),
  )
}

describe('the deck display font', () => {
  it('draws every glyph as 10 by 14 dots', () => {
    for (const [ch, rows] of Object.entries(OSD_GLYPHS)) {
      expect(rows, ch).toHaveLength(14)
      for (const row of rows) expect(row, ch).toMatch(/^[#.]{10}$/)
    }
  })

  it('has a glyph for every character of every label, within the cells', () => {
    for (const text of OSD_TEXT) {
      expect(text.length).toBeLessThanOrEqual(OSD_LABEL_CELLS)
      for (const ch of text) expect(OSD_GLYPHS).toHaveProperty(ch)
    }
  })

  it('names each transport state with its own word', () => {
    expect(OSD_TEXT).toHaveLength(OSD_LABEL_COUNT)
    expect(OSD_TEXT[OSD_PLAY]).toMatch(/^PLAY/)
    expect(OSD_TEXT[OSD_PAUSE]).toMatch(/^PAUSE/)
    expect(OSD_TEXT[OSD_SLOW]).toMatch(/^SLOW/)
    expect(OSD_TEXT[OSD_CUE]).toMatch(/^CUE/)
    expect(OSD_TEXT[OSD_REV]).toMatch(/^REV/)
  })

  it('keeps glyph 0 blank so unused cells draw nothing', () => {
    const rom = buildOsdRom()
    expect(
      rom
        .subarray(OSD_GLYPH_BASE, OSD_GLYPH_BASE + OSD_CELL_H)
        .every(r => r === 0),
    ).toBe(true)
  })

  it('lays PLAY out a dot from the cell edge, with the arrow as tall as the letters', () => {
    const rows = rendered(OSD_PLAY)
    expect(rows.slice(0, 2).join('')).toBe('')
    expect(rows.slice(16).join('')).toBe('')
    expect(rows[2]?.startsWith('.########')).toBe(true)
    expect(rows[2]?.[5 * OSD_CELL_W + 1]).toBe('#')
    expect(rows[15]?.[5 * OSD_CELL_W + 1]).toBe('#')
  })
})
