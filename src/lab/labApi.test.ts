import { describe, expect, test } from 'vitest'

import { linkedHash } from './labApi'

describe('the lab for a script', () => {
  test('changes only the settings a link names', () => {
    expect(
      linkedHash('#story=pinmatrix&depth=1&pins=walk-camera', '#depth=0.5'),
    ).toBe('#story=pinmatrix&depth=0.5&pins=walk-camera')
  })

  test('replaces the address when a link names an experiment', () => {
    expect(
      linkedHash(
        '#story=pinmatrix&depth=1',
        'https://x.test/lab/#story=camera&head=locked',
      ),
    ).toBe('#story=camera&head=locked')
  })
})
