import { describe, expect, test } from 'vitest'

import { STORIES } from './stories'
import { resolveStory } from './storyAliases'

describe('lab story aliases', () => {
  test('old ids open the merged stories', () => {
    expect(resolveStory('huewheel').id).toBe('feedback')
    expect(resolveStory('booth').id).toBe('feedback')
    expect(resolveStory('loop').id).toBe('feedback')
    expect(resolveStory('jiggleplug').id).toBe('loosecable')
    expect(resolveStory('bellows').id).toBe('warble')
    expect(resolveStory('latecomer').id).toBe('clicker')
  })

  test('lumaslip preselects the S-video lead', () => {
    expect(resolveStory('lumaslip')).toEqual({
      id: 'loosecable',
      params: { lead: 'svideo' },
    })
  })

  test('current ids resolve to themselves and every alias lands on a story', () => {
    expect(resolveStory('warble').id).toBe('warble')
    for (const old of [
      'loop',
      'huewheel',
      'booth',
      'lumaslip',
      'jiggleplug',
      'bellows',
      'latecomer',
    ])
      expect(STORIES.map(s => s.id)).toContain(resolveStory(old).id)
  })
})
