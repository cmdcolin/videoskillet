import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { tuner } from './tuner'

const STATIONS = new Map([[2, ['a', 'b', 'c']]])

const response = () => new Response(new Blob(['clip']))

describe('tuner', () => {
  const fetched: string[] = []

  beforeEach(() => {
    fetched.length = 0
    vi.stubGlobal('fetch', (url: string) => {
      fetched.push(url)
      return Promise.resolve(response())
    })
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:clip',
      revokeObjectURL: () => {},
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('fetches one clip for once, and no spare', async () => {
    const tapes = tuner(STATIONS)
    await tapes.once(2)
    await Promise.resolve()
    expect(fetched).toHaveLength(1)
    tapes.dispose()
  })

  it('fetches a spare clip of the same channel after take', async () => {
    const tapes = tuner(STATIONS)
    await tapes.take(2)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(fetched).toHaveLength(2)
    expect(new Set(fetched).size).toBe(2)
    tapes.dispose()
  })

  it('has nothing to fetch on a channel without cuts', () => {
    const tapes = tuner(STATIONS)
    expect(tapes.once(9)).toBeUndefined()
    tapes.dispose()
  })
})
