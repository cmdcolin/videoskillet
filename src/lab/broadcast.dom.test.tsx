import { expect, test } from 'vitest'

import { CUTS, showOfCut } from './broadcast'

test('names the show on every cut a station plays', () => {
  const untitled = [...CUTS.values()]
    .flat()
    .filter(url => showOfCut(url)?.title === undefined)
  expect(untitled).toEqual([])
})
