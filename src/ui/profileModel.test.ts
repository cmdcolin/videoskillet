import { describe, expect, it } from 'vitest'

import {
  PROFILE_MAX,
  PROFILE_NAME_MAX,
  QUERY_MAX,
  PROFILE_SLOTS,
  RECENT_MAX,
  cleanProfileName,
  profileAtSlot,
  pushRecent,
  readCurrent,
  readProfiles,
  readRecent,
  removeProfile,
  removeRecent,
  renameProfile,
  suggestProfileName,
  upsertProfile,
} from './profileModel'

const p = (name: string, query = 'set=') => ({ name, query })

describe('profile names', () => {
  it('collapses the whitespace a paste brings with it', () => {
    expect(cleanProfileName('  worn   tape\n')).toBe('worn tape')
  })

  it('caps the length rather than refusing a long one', () => {
    const long = cleanProfileName('x'.repeat(200))
    expect(long).toHaveLength(PROFILE_NAME_MAX)
  })

  it('reads a name of nothing but spaces as no name', () => {
    expect(cleanProfileName('   ')).toBe('')
  })
})

describe('profile store', () => {
  it('drops stored entries of the wrong shape rather than throwing', () => {
    expect(
      readProfiles([
        p('keep'),
        null,
        'nope',
        { name: 'no query' },
        { name: 7, query: 'set=' },
        { name: '  ', query: 'set=' },
      ]),
    ).toEqual([p('keep')])
  })

  it('appends a new look and overwrites an existing name in place', () => {
    const looks = [p('a'), p('b'), p('c')]
    expect(upsertProfile(looks, 'd', 'set=x').map(l => l.name)).toEqual([
      'a',
      'b',
      'c',
      'd',
    ])
    const over = upsertProfile(looks, 'b', 'set=x')
    expect(over.map(l => l.name)).toEqual(['a', 'b', 'c'])
    expect(over[1]!.query).toBe('set=x')
  })

  it('matches an overwrite against the cleaned name', () => {
    expect(upsertProfile([p('worn tape')], ' worn  tape ', 'set=x')).toEqual([
      p('worn tape', 'set=x'),
    ])
  })

  it('declines to save under no name at all', () => {
    expect(upsertProfile([p('a')], '  ', 'set=x')).toEqual([p('a')])
  })

  it('removes by name', () => {
    expect(removeProfile([p('a'), p('b')], 'a')).toEqual([p('b')])
  })

  it('renames in place and keeps the id and the stamp', () => {
    const looks = [
      { name: 'a', query: 'q1', id: 'x1', savedAt: 5 },
      { name: 'b', query: 'q2' },
    ]
    expect(renameProfile(looks, 'a', '  worn   tape ')).toEqual([
      { name: 'worn tape', query: 'q1', id: 'x1', savedAt: 5 },
      { name: 'b', query: 'q2' },
    ])
  })

  it('refuses a rename onto a name in use, or onto no name', () => {
    const looks = [p('a'), p('b')]
    expect(renameProfile(looks, 'a', 'b')).toEqual(looks)
    expect(renameProfile(looks, 'a', '   ')).toEqual(looks)
  })
})

describe('profile metadata', () => {
  it('mints an id on the first stamped save and keeps it on an overwrite', () => {
    const first = upsertProfile([], 'a', 'set=1', 1000)
    expect(first[0]!.id).toMatch(/^[a-z0-9]+$/)
    expect(first[0]!.savedAt).toBe(1000)
    const again = upsertProfile(first, 'a', 'set=2', 2000)
    expect(again[0]!.id).toBe(first[0]!.id)
    expect(again[0]!.savedAt).toBe(2000)
  })

  it('gives two profiles ids of their own', () => {
    const two = upsertProfile(upsertProfile([], 'a', 'q', 1), 'b', 'q', 2)
    expect(two[0]!.id).not.toBe(two[1]!.id)
  })

  it('stamps nothing when the caller has no clock', () => {
    expect(upsertProfile([], 'a', 'set=1')[0]).toEqual(p('a', 'set=1'))
  })

  it('keeps the metadata a stored entry carries and drops the rest', () => {
    expect(
      readProfiles([
        { name: 'a', query: 'q', id: 'x1', savedAt: 5, openedAt: 6 },
        { name: 'b', query: 'q', id: 7, savedAt: 'soon' },
      ]),
    ).toEqual([{ name: 'a', query: 'q', id: 'x1', savedAt: 5 }, p('b', 'q')])
  })
})

describe('the current session', () => {
  it('reads a session with both fields', () => {
    expect(readCurrent({ query: 'set=1', at: 9 })).toEqual({
      query: 'set=1',
      at: 9,
    })
  })

  it('reads anything else as no session', () => {
    expect(readCurrent(null)).toBeNull()
    expect(readCurrent('set=1')).toBeNull()
    expect(readCurrent({ query: 'set=1' })).toBeNull()
    expect(readCurrent({ query: 7, at: 9 })).toBeNull()
    expect(readCurrent({ query: 'set=1', at: Number.NaN })).toBeNull()
  })
})

describe('the recent sessions', () => {
  const r = (id: string, query = `set=${id}`, at = 1) => ({ id, query, at })

  it('reads the list in stored order and drops entries of the wrong shape', () => {
    expect(
      readRecent([r('a'), { query: 'set=1', at: 2 }, r('b'), null, r('a')]),
    ).toEqual([r('a'), r('b')])
  })

  it('reads the single session an older build wrote as one entry', () => {
    expect(readRecent(undefined, { query: 'set=1', at: 9 })).toEqual([
      { id: '', query: 'set=1', at: 9 },
    ])
    expect(readRecent(undefined, null)).toEqual([])
    // A list, even an empty one, is newer than `current`.
    expect(readRecent([], { query: 'set=1', at: 9 })).toEqual([])
  })

  it('moves the session a page load continues to the front', () => {
    const { recent, dropped } = pushRecent(
      [r('a'), r('b'), r('c')],
      r('c', 'set=moved', 5),
    )
    expect(recent).toEqual([r('c', 'set=moved', 5), r('a'), r('b')])
    expect(dropped).toEqual([])
  })

  it('replaces another session holding the same board', () => {
    const { recent, dropped } = pushRecent([r('a'), r('b')], r('c', 'set=b'))
    expect(recent.map(s => s.id)).toEqual(['c', 'a'])
    expect(dropped).toEqual(['b'])
  })

  it('keeps the newest sessions and reports the ones that fell off', () => {
    const full = Array.from({ length: RECENT_MAX }, (_, i) => r(`s${i}`))
    const { recent, dropped } = pushRecent(full, r('new'))
    expect(recent).toHaveLength(RECENT_MAX)
    expect(recent[0]!.id).toBe('new')
    expect(dropped).toEqual([`s${RECENT_MAX - 1}`])
  })

  it('drops one session by id and leaves the rest in place', () => {
    expect(removeRecent([r('a'), r('b'), r('c')], 'b')).toEqual([
      r('a'),
      r('c'),
    ])
  })

  it('leaves the list as it was when the id is not there', () => {
    const list = [r('a'), r('b')]
    expect(removeRecent(list, 'z')).toEqual(list)
  })
})

describe('name suggestions', () => {
  it('offers the board’s own name while it is free', () => {
    expect(suggestProfileName([p('vhs')], 'betamax')).toBe('betamax')
  })

  it('counts up only once the name is taken', () => {
    expect(suggestProfileName([p('vhs')], 'vhs')).toBe('vhs 2')
    expect(suggestProfileName([p('vhs'), p('vhs 2')], 'vhs')).toBe('vhs 3')
  })

  it('falls back to a plain word for a board with no name', () => {
    expect(suggestProfileName([], '')).toBe('my preset')
    expect(suggestProfileName([p('my preset')], '')).toBe('my preset 2')
  })
})

describe('number-key slots', () => {
  const many = Array.from({ length: 12 }, (_, i) => p(`look ${i + 1}`))

  it('reads the slot off the position in the list, 1-based', () => {
    expect(profileAtSlot(many, 1)).toEqual(p('look 1'))
    expect(profileAtSlot(many, 9)).toEqual(p('look 9'))
  })

  it('stops at the ninth, because there is no tenth digit', () => {
    expect(profileAtSlot(many, PROFILE_SLOTS + 1)).toBeUndefined()
  })

  it('has nothing on a slot the library has not reached', () => {
    expect(profileAtSlot([p('a')], 2)).toBeUndefined()
    expect(profileAtSlot([], 1)).toBeUndefined()
  })

  it('refuses a slot below the first, so key 0 finds nothing', () => {
    expect(profileAtSlot(many, 0)).toBeUndefined()
  })

  // The drift the guide promises: position is the binding, so a delete moves
  // every profile under it up one key. A re-save must not, which is what
  // upsertProfile's in-place overwrite is for.
  it('shifts bindings up on a delete and holds them across a re-save', () => {
    const three = [p('a'), p('b'), p('c')]
    expect(profileAtSlot(removeProfile(three, 'b'), 2)).toEqual(p('c'))
    const resaved = upsertProfile(three, 'a', 'set=hHold%3A0.4')
    expect(profileAtSlot(resaved, 1)?.query).toBe('set=hHold%3A0.4')
    expect(profileAtSlot(resaved, 2)).toEqual(p('b'))
  })
})

describe('the caps the rules enforce', () => {
  it('reads at most PROFILE_MAX entries', () => {
    const many = Array.from({ length: PROFILE_MAX + 5 }, (_, i) => p(`${i}`))
    expect(readProfiles(many)).toHaveLength(PROFILE_MAX)
  })

  it('drops an entry whose query is longer than the rules accept', () => {
    expect(
      readProfiles([p('long', 'x'.repeat(QUERY_MAX + 1)), p('ok')]),
    ).toEqual([p('ok')])
    expect(readCurrent({ query: 'x'.repeat(QUERY_MAX + 1), at: 1 })).toBeNull()
  })

  it('drops the oldest entry when a new name would pass the cap', () => {
    const full = Array.from({ length: PROFILE_MAX }, (_, i) => p(`${i}`))
    const next = upsertProfile(full, 'new', 'set=')
    expect(next).toHaveLength(PROFILE_MAX)
    expect(next[0]).toEqual(p('1'))
    expect(next.at(-1)).toEqual(p('new'))
  })
})
