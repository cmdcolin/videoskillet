import { describe, expect, it } from 'vitest'

import { CaptionState, CC_CR, CC_EDM } from './captionstate'

// Everything the encoder does is arithmetic over character codes and a frame
// counter, which is exactly the kind of thing node can check every case of. What
// it cannot check is the other end — the slicer lives in WGSL and reads a
// waveform — so this pins what goes onto line 21 and nothing about what comes
// back off it.

// Codes the encoder actually put on the wire over `frames`, nulls dropped: a
// null is the encoder having nothing to say, which is most frames.
const sent = (cc: CaptionState, frames: number, vbi = 1): number[] => {
  const out: number[] = []
  for (let i = 0; i < frames; i++) {
    const { ccChar0, ccChar1 } = cc.update({ vbi })
    if (ccChar0 !== 0) out.push(ccChar0)
    if (ccChar1 !== 0) out.push(ccChar1)
  }
  return out
}

const text = (codes: number[]): string =>
  codes
    .map(c =>
      c === CC_CR ? '\n' : c === CC_EDM ? '<erase>' : String.fromCodePoint(c),
    )
    .join('')

describe('the caption encoder', () => {
  it('says nothing when it has nothing to say', () => {
    const cc = new CaptionState()
    expect(sent(cc, 120)).toEqual([])
    cc.setText('')
    expect(sent(cc, 120)).toEqual([])
  })

  it('is silent while the vertical interval carries no furniture', () => {
    const cc = new CaptionState()
    cc.setText('HELLO')
    expect(sent(cc, 120, 0)).toEqual([])
  })

  it('sends the text a character at a time, in order', () => {
    const cc = new CaptionState()
    cc.setText('BE KIND')
    expect(text(sent(cc, 60)).startsWith('BE KIND')).toBe(true)
  })

  it('ends every line with the code that rolls the page', () => {
    const cc = new CaptionState()
    cc.setText('ONE\nTWO')
    expect(text(sent(cc, 150))).toBe('ONE\nTWO\n')
  })

  it('leaves a row up before it rolls the next one in', () => {
    const cc = new CaptionState()
    cc.setText('ONE\nTWO')
    expect(text(sent(cc, 30))).toBe('ONE\n')
    expect(sent(cc, 40)).toEqual([])
    expect(text(sent(cc, 40))).toBe('TWO\n')
  })

  // A decoder's row stops taking characters at thirty-two, so a long string has
  // to reach it as several rows or the page never rolls and the first row plays
  // over and over.
  it('rolls the page between the rows of a string longer than one', () => {
    const cc = new CaptionState()
    cc.setText('the quick brown fox jumps over the lazy dog and runs away')
    const rows = text(sent(cc, 300)).split('\n')
    expect(rows.length).toBeGreaterThan(2)
    expect(rows.every(r => r.length <= 32)).toBe(true)
    expect(rows.join(' ').trim()).toBe(
      'the quick brown fox jumps over the lazy dog and runs away',
    )
  })

  // A caption is written far faster than it is read, so the gap after the last
  // character is not padding — it is what leaves the page up long enough to read.
  it('holds before it starts over', () => {
    const cc = new CaptionState()
    cc.setText('HI')
    const first = sent(cc, 30)
    expect(text(first)).toBe('HI\n')
    expect(sent(cc, 60)).toEqual([])
  })

  it('spends the wire at the rate it claims, not per frame', () => {
    const cc = new CaptionState()
    cc.setText('X'.repeat(30))
    // 30 characters a second at 60 frames, so a second of frames buys about 30.
    const n = sent(cc, 60).length
    expect(n).toBeGreaterThan(24)
    expect(n).toBeLessThan(36)
  })

  it('cuts what a seven-bit encoder cannot carry down to a space', () => {
    const cc = new CaptionState()
    cc.setText('A█B')
    expect(text(sent(cc, 60))).toBe('A B\n')
  })

  it('starts the new text over rather than partway through the old', () => {
    const cc = new CaptionState()
    cc.setText('AAAA')
    sent(cc, 12)
    cc.setText('BBBB')
    expect(text(sent(cc, 30))).toBe('BBBB\n')
  })

  it('sends a live feed once, in order, and then falls silent', () => {
    const cc = new CaptionState()
    cc.send('HELLO')
    cc.send('THERE')
    expect(text(sent(cc, 60 * 10))).toBe('<erase>HELLO\nTHERE\n')
  })

  it('drops a static page when a live feed starts', () => {
    const cc = new CaptionState()
    cc.setText('7')
    cc.send('NEWS')
    expect(text(sent(cc, 60 * 10))).toBe('<erase>NEWS\n')
  })

  it('goes back to a looping page on setText', () => {
    const cc = new CaptionState()
    cc.send('LIVE')
    cc.setText('AB')
    expect(text(sent(cc, 60 * 8))).toMatch(/^AB\nAB\n/)
  })
})
