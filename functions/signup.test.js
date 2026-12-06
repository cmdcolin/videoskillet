import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  countAccounts,
  signInMail,
  signupAlert,
  returning,
  signupMail,
  summarizeReturns,
  traffic,
} from './signup.js'

const returns = {
  accounts: 43,
  returned: 25,
  weekLater: 10,
  active: 29,
  activeReturned: 16,
}

describe('countAccounts', () => {
  it('counts each apps collection', async () => {
    const sizes = { users: 7, benderUsers: 2 }
    const db = {
      collection: name => ({
        count: () => ({
          get: () => Promise.resolve({ data: () => ({ count: sizes[name] }) }),
        }),
      }),
    }
    expect(await countAccounts(db)).toEqual({ videoskillet: 7, bender: 2 })
  })
})

describe('signupMail', () => {
  const user = { displayName: 'Ada', email: 'ada@example.com' }

  it('names the signup, the total and the traffic', () => {
    const { subject, text } = signupMail(
      'bender',
      user,
      { videoskillet: 7, bender: 42 },
      {
        today: 3,
        week: 20,
        month: 90,
        top: [{ path: '/', count: 15 }],
      },
      returns,
    )
    expect(subject).toBe('bender: Ada saved for the first time (42 accounts)')
    expect(text).toContain('videoskillet accounts: 7')
    expect(text).toContain('last 7 days    20')
    expect(text).toContain('15  /')
    expect(text).toContain('came back on another day           25 (58%)')
  })

  it('names a user with no profile by uid', () => {
    const { subject } = signupMail(
      'bender',
      { uid: 'u1' },
      {},
      { failed: 'x' },
      returns,
    )
    expect(subject).toBe('bender: u1 saved for the first time (? accounts)')
  })

  it('still reports the signup and says why traffic is missing', () => {
    const { text } = signupMail(
      'bender',
      { uid: 'u1' },
      { bender: 1 },
      { failed: 'GoatCounter /stats/total answered 429' },
      returns,
    )
    expect(text).toContain('unavailable: GoatCounter /stats/total answered 429')
  })

  it('links the apps GoatCounter dashboard', () => {
    const { text } = signupMail(
      'bender',
      { uid: 'u1' },
      {},
      { failed: 'x' },
      returns,
    )
    expect(text).toContain('https://bender.goatcounter.com')
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const answer = body =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(body) })

describe('traffic', () => {
  it('asks for whole hours and maps the answers', async () => {
    const calls = []
    vi.stubGlobal('fetch', (url, init) => {
      calls.push([url, init.headers.Authorization])
      return url.includes('/stats/hits')
        ? answer({ hits: [{ path: '/', count: 4, extra: 1 }] })
        : answer({ total: 9 })
    })
    const stats = await traffic(
      'bender',
      't0k',
      new Date('2026-11-11T10:42:31.500Z'),
    )
    expect(stats).toEqual({
      today: 9,
      week: 9,
      month: 9,
      top: [{ path: '/', count: 4 }],
    })
    expect(calls[0][1]).toBe('Bearer t0k')
    expect(calls[0][0]).toContain('https://bender.goatcounter.com/api/v0/')
    expect(calls[0][0]).toContain('end=2026-11-11T10%3A00%3A00.000Z')
  })

  it('waits and asks again when GoatCounter answers 429', async () => {
    vi.useFakeTimers()
    let hits = 0
    vi.stubGlobal('fetch', url => {
      hits += 1
      return hits === 1
        ? Promise.resolve({ ok: false, status: 429 })
        : url.includes('/stats/hits')
          ? answer({ hits: [] })
          : answer({ total: 2 })
    })
    const pending = traffic('bender', 't', new Date())
    await vi.runAllTimersAsync()
    expect((await pending).today).toBe(2)
    vi.useRealTimers()
  })

  it('throws when GoatCounter refuses', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 401 }))
    await expect(traffic('bender', 'bad', new Date())).rejects.toThrow('401')
  })
})

const setup = (create = () => Promise.resolve()) => {
  const marker = {
    create: vi.fn(create),
    delete: vi.fn(() => Promise.resolve()),
  }
  const sizes = { users: 3, benderUsers: 1 }
  const db = {
    doc: vi.fn(() => marker),
    collection: name => ({
      count: () => ({
        get: () => Promise.resolve({ data: () => ({ count: sizes[name] }) }),
      }),
    }),
  }
  const mail = vi.fn(() => Promise.resolve())
  const deps = {
    db,
    auth: { getUser: uid => Promise.resolve({ uid, email: 'a@b.c' }) },
    mail,
    token: 't',
    collection: 'users',
    app: 'videoskillet',
    uid: 'u1',
  }
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 500 }))
  return { marker, mail, deps }
}

describe('signupAlert', () => {
  it('mails once and claims the uid first', async () => {
    const { marker, mail, deps } = setup()
    await signupAlert(deps)
    expect(deps.db.doc).toHaveBeenCalledWith('signupAlerts/users_u1')
    expect(marker.create).toHaveBeenCalledOnce()
    expect(mail).toHaveBeenCalledOnce()
    expect(mail.mock.calls[0][0].text).toContain('a@b.c')
  })

  it('stays quiet when the uid was already claimed', async () => {
    const { mail, deps } = setup(() =>
      Promise.reject(Object.assign(new Error('exists'), { code: 6 })),
    )
    await signupAlert(deps)
    expect(mail).not.toHaveBeenCalled()
  })

  it('fails loudly when the marker cannot be written', async () => {
    const { mail, deps } = setup(() =>
      Promise.reject(Object.assign(new Error('unavailable'), { code: 14 })),
    )
    await expect(signupAlert(deps)).rejects.toThrow('unavailable')
    expect(mail).not.toHaveBeenCalled()
  })

  it('releases the claim when the mail fails so a retry can send it', async () => {
    const { marker, mail, deps } = setup()
    mail.mockRejectedValueOnce(new Error('454 too many logins'))
    await expect(signupAlert(deps)).rejects.toThrow('454')
    expect(marker.delete).toHaveBeenCalledOnce()
  })
})

describe('signInMail', () => {
  const stats = {
    today: 3,
    week: 20,
    month: 90,
    top: [{ path: '/', count: 15 }],
  }

  it('names the app, the person and the traffic', () => {
    const mail = signInMail(
      'bender',
      { uid: 'u1', displayName: 'Ada', email: 'a@x.org' },
      stats,
      returns,
    )
    expect(mail.subject).toBe('bender: Ada signed in for the first time')
    expect(mail.text).toContain('a@x.org')
    expect(mail.text).toContain('last 7 days    20')
    expect(mail.text).toContain('https://bender.goatcounter.com')
  })

  it('falls back to the uid and reports a traffic failure', () => {
    const mail = signInMail(
      'bender',
      { uid: 'u1' },
      { failed: 'down' },
      { failed: 'quota' },
    )
    expect(mail.subject).toContain('u1')
    expect(mail.text).toContain('unavailable: down')
    expect(mail.text).toContain('Returning accounts unavailable: quota')
  })
})

describe('summarizeReturns', () => {
  const DAY = 24 * 60 * 60 * 1000
  const now = Date.UTC(2026, 11, 6)
  const visit = daysAgo => ({ id: 'x', query: '', at: now - daysAgo * DAY })

  it('counts an account seen on two days as returning', () => {
    expect(
      summarizeReturns(
        [
          [visit(1), visit(2)],
          [visit(40), visit(40)],
          [visit(3), visit(12)],
        ],
        now,
      ),
    ).toEqual({
      accounts: 3,
      returned: 2,
      weekLater: 1,
      active: 2,
      activeReturned: 2,
    })
  })

  it('skips accounts with no sessions and entries with no time', () => {
    expect(
      summarizeReturns([undefined, [], [{ id: 'y' }], [visit(0)]], now),
    ).toEqual({
      accounts: 1,
      returned: 0,
      weekLater: 0,
      active: 1,
      activeReturned: 0,
    })
  })
})

describe('returning', () => {
  it('reads only the session lists of the given collection', async () => {
    const asked = []
    const now = new Date('2026-12-06T00:00:00Z')
    const db = {
      collection: name => ({
        select: field => {
          asked.push([name, field])
          return {
            get: () =>
              Promise.resolve({
                docs: [
                  {
                    get: () => [
                      { at: now.getTime() - 1000 },
                      { at: now.getTime() - 3 * 86_400_000 },
                    ],
                  },
                ],
              }),
          }
        },
      }),
    }
    const summary = await returning(db, 'benderUsers', now)
    expect(asked).toEqual([['benderUsers', 'recent']])
    expect(summary).toMatchObject({ accounts: 1, returned: 1 })
  })
})
