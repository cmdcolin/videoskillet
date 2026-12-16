import { expect, test } from 'vitest'

import guide from './tvGuide.json'

test('names the show on every cut a station plays', () => {
  const shows: Record<string, { title?: string }> = guide.shows
  const untitled = guide.channels
    .flatMap(c => c.cuts)
    .filter(cut => shows[cut.show]?.title === undefined)
  expect(untitled).toEqual([])
})
