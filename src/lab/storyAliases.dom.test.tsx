import { describe, expect, test } from 'vitest'

import { STORIES } from './stories'
import { ALIASES, resolveStory } from './storyAliases'

describe('lab story aliases', () => {
  test('every alias lands on a story', () => {
    for (const [old, alias] of ALIASES) {
      expect(resolveStory(old)).toEqual(alias)
      expect(STORIES.map(s => s.id)).toContain(alias.id)
    }
  })

  test('lumaslip preselects the S-video lead', () => {
    expect(resolveStory('lumaslip')).toEqual({
      id: 'loosecable',
      params: { lead: 'svideo' },
    })
  })

  test('current ids resolve to themselves', () => {
    for (const { id } of STORIES) expect(resolveStory(id)).toEqual({ id })
  })

  test('names on the object prototype resolve to themselves', () => {
    for (const id of ['constructor', '__proto__', 'toString'])
      expect(resolveStory(id)).toEqual({ id })
  })
})
