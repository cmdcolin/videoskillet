import { afterEach, describe, expect, test, vi } from 'vitest'

import { articleUrl, passage, plainWords, randomArticle } from './wiki'

afterEach(() => vi.unstubAllGlobals())

const answering = (pages: unknown, ok = true) => {
  const fetched = vi.fn(() =>
    Promise.resolve({
      ok,
      status: ok ? 200 : 503,
      json: () => Promise.resolve({ query: { pages } }),
    }),
  )
  vi.stubGlobal('fetch', fetched)
  return fetched
}

describe('words from Wikipedia', () => {
  test('are spelled in the letters the generator has', () => {
    expect(plainWords('Kodály körönd (Hungarian: tér) – a “square”.\n')).toBe(
      'Kodaly korond - a "square".',
    )
  })

  test('stop at the end of a sentence, or of a word', () => {
    expect(passage('One two. Three four. Five six.', 22)).toBe(
      'One two. Three four.',
    )
    expect(passage('One two three four five', 12)).toBe('One two')
    expect(passage('Short.', 22)).toBe('Short.')
  })

  test('come from the first article with something to say, in one request', async () => {
    const long = 'A sentence of some length. '.repeat(12)
    const fetched = answering([
      { title: 'Stub', extract: 'A stub.' },
      { title: 'Broken' },
      { title: 'Fu-Go balloon bomb', extract: long },
    ])
    const { title, text } = await randomArticle(100)
    expect(title).toBe('Fu-Go balloon bomb')
    expect(text.length).toBeLessThanOrEqual(100)
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(articleUrl(title)).toBe(
      'https://en.wikipedia.org/wiki/Fu-Go_balloon_bomb',
    )
  })

  test('fail out loud when there are none', async () => {
    answering([])
    await expect(randomArticle(100)).rejects.toThrow('no words')
    answering([], false)
    await expect(randomArticle(100)).rejects.toThrow('503')
  })
})
