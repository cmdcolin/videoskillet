import { describe, expect, test } from 'vitest'

import { CC_ROWS, GLYPH_H, GLYPH_W } from '../../core/gpu/captionrom'
import { CC_COLS } from '../../core/signal/captionwrap'
import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../../core/signal/constants'
import { pageRows, programme, SIZE } from './chyronPage'

const WORDS =
  'GOOD EVENING. HERE IS THE NEWS, AND AFTER IT THE WEATHER FOR THE WEEKEND.'
const SIZES = [SIZE.min, 4.5, SIZE.home, 8, SIZE.max]

// Where each row that has words stands on the picture, in lines from its top.
const standing = (page: ReturnType<ReturnType<typeof programme>['at']>) =>
  page.text
    .split('\n')
    .map((row, i) => ({
      row,
      top: page.where.cgY * ACTIVE_HEIGHT + i * GLYPH_H * page.where.cgScale,
    }))
    .filter(({ row }) => row.trim() !== '')

describe('words that roll', () => {
  test.each(SIZES)('are always on the screen at size %s', size => {
    const { lap, at } = programme('roll', WORDS, size)
    for (let t = 0; t < lap; t += 0.05) {
      const seen = standing(at(t)).filter(
        ({ top }) => top > -1 && top < ACTIVE_HEIGHT - GLYPH_H * size * 0.5,
      )
      expect(seen.length).toBeGreaterThan(0)
    }
  })

  test.each(SIZES)('climb without a jump at size %s', size => {
    const { lap, at } = programme('roll', WORDS, size)
    let last = standing(at(0))
    for (let t = 0.02; t < lap * 1.5; t += 0.02) {
      const now = standing(at(t))
      // A row that has left the top may be the next to come in at the foot.
      const moved = now.flatMap(({ row, top }) => {
        const before = last.filter(l => l.row === row)
        return before.length === 1 && before[0]!.top > top - GLYPH_H * size
          ? [before[0]!.top - top]
          : []
      })
      expect(moved.length).toBeGreaterThan(0)
      for (const by of moved) {
        expect(by).toBeGreaterThan(0)
        expect(by).toBeLessThan(GLYPH_H * size * 0.1)
      }
      last = now
    }
  })

  test('are all read out in a lap', () => {
    const { lap, at } = programme('roll', WORDS, SIZE.home)
    const rows = new Set<string>()
    for (let t = 0; t < lap; t += 0.1)
      for (const { row } of standing(at(t))) rows.add(row)
    for (const word of WORDS.split(' '))
      expect([...rows].join(' ')).toContain(word)
  })
})

describe('words that crawl', () => {
  test.each(SIZES)('slide left without a jump at size %s', size => {
    const { lap, at } = programme('crawl', WORDS, size)
    const cell = GLYPH_W * size
    // How far the first letter of the words has gone, by the row it is in.
    const from = (t: number) => {
      const { text, where } = at(t)
      const row = text.split('\n').at(-1)!
      return { row, x: where.cgX * ACTIVE_WIDTH }
    }
    let last = from(0)
    for (let t = 0.02; t < lap; t += 0.02) {
      const now = from(t)
      const stepped = now.row !== last.row
      const by = last.x - now.x + (stepped ? cell : 0)
      expect(by).toBeGreaterThan(0)
      expect(by).toBeLessThan(cell * 0.5)
      if (stepped) expect(now.row.slice(0, 20)).toBe(last.row.slice(1, 21))
      last = now
    }
  })
})

describe('words at rest', () => {
  test.each(SIZES)('stand inside the picture at size %s', size => {
    const { text, where } = programme('still', WORDS, size).at(0)
    for (const row of text.split('\n')) {
      expect(row.length).toBeLessThanOrEqual(CC_COLS)
      const shown = row.slice(0, 17).trimEnd().length
      expect(
        where.cgX * ACTIVE_WIDTH + shown * GLYPH_W * size,
      ).toBeLessThanOrEqual(ACTIVE_WIDTH)
    }
    expect(text.split('\n').length).toBeLessThanOrEqual(CC_ROWS)
  })

  test('are the first sentence', () => {
    const { text } = programme('still', 'HELLO THERE. AND MORE.', 6).at(0)
    expect(text).toContain('HELLO')
    expect(text).not.toContain('MORE')
  })

  test('break a long word and keep every row on the page', () => {
    for (const row of pageRows('ELECTROMAGNETISM'))
      expect(row.slice(0, 17).trimEnd().length).toBeLessThanOrEqual(14)
  })
})
