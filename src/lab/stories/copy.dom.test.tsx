import { describe, expect, test } from 'vitest'

import { STORIES } from '.'

const words = (text: string) => text.split(/\s+/).filter(w => w !== '').length

const SAYS_WORDS = 300
const PARAGRAPH_WORDS = 100

describe('the copy of each lab story', () => {
  for (const { id, says } of STORIES) {
    describe(id, () => {
      test(`keeps "How it works" to ${SAYS_WORDS} words`, () => {
        expect(words(says)).toBeLessThanOrEqual(SAYS_WORDS)
      })

      test(`breaks "How it works" into paragraphs of at most ${PARAGRAPH_WORDS} words`, () => {
        for (const paragraph of says.split('\n\n')) {
          expect(words(paragraph)).toBeGreaterThan(0)
          expect(words(paragraph)).toBeLessThanOrEqual(PARAGRAPH_WORDS)
        }
      })
    })
  }
})
