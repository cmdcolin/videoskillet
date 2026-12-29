// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { keepProfileCopy, readProfileCopy } from './profileCopy'
import { LOAD_PATIENCE_MS, useSavedProfiles } from './useSavedProfiles'

import type { CloudUser, HomeDoc } from './cloud'

const cloud = vi.hoisted(() => ({
  watchAuth: vi.fn(),
  fetchHome: vi.fn(),
  wasSignedIn: vi.fn(() => true),
}))
vi.mock('./cloud', () => ({
  STILL_MAX: 1,
  deleteStill: vi.fn(),
  editProfiles: vi.fn(),
  putStill: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  ...cloud,
}))

const ann = { uid: 'ann' } as CloudUser
const list = (...names: string[]) => names.map(name => ({ name, query: 'p=1' }))
const home = (...names: string[]): HomeDoc => ({
  profiles: list(...names),
  recent: [],
})
let auth: (user: CloudUser | null) => void

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.clear()
  cloud.watchAuth.mockImplementation((heard: typeof auth) => {
    auth = heard
    return Promise.resolve(() => {})
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const mount = () => renderHook(() => useSavedProfiles()).result
const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
type Hook = ReturnType<typeof mount>
const names = (hook: Hook) => hook.current.profiles.map(p => p.name)

test('a fetched library is copied, and a failed fetch falls back to it', async () => {
  cloud.fetchHome.mockResolvedValueOnce(home('rig'))
  const first = mount()
  act(() => auth(ann))
  await settle()
  expect(first.current.status).toBe('ready')
  expect(readProfileCopy('ann')).toEqual(list('rig'))

  cloud.fetchHome.mockRejectedValueOnce(new Error('offline'))
  const second = mount()
  act(() => auth(ann))
  await settle()
  expect(names(second)).toEqual(['rig'])
  expect(second.current.error?.during).toBe('load-copy')
})

test('a fetch that hangs gives way to the copy, and wins when it lands', async () => {
  keepProfileCopy('ann', list('old'))
  let land: (h: HomeDoc) => void = () => {}
  cloud.fetchHome.mockReturnValueOnce(
    new Promise<HomeDoc>(resolve => {
      land = resolve
    }),
  )
  const hook = mount()
  act(() => auth(ann))
  await settle(LOAD_PATIENCE_MS)
  expect(names(hook)).toEqual(['old'])
  land(home('new'))
  await settle()
  expect(names(hook)).toEqual(['new'])
  expect(hook.current.status).toBe('ready')
  expect(hook.current.error).toBeNull()
})

test('the copy stands in when sign-in itself never loads', async () => {
  keepProfileCopy('ann', list('rig'))
  cloud.watchAuth.mockRejectedValueOnce(new Error('no network'))
  const refused = mount()
  await settle()
  expect(names(refused)).toEqual(['rig'])

  cloud.watchAuth.mockReturnValueOnce(new Promise(() => {}))
  const hung = mount()
  await settle(LOAD_PATIENCE_MS)
  expect(names(hung)).toEqual(['rig'])
})

test('one account never sees the copy of another', async () => {
  keepProfileCopy('bob', list('bobs'))
  cloud.fetchHome.mockRejectedValueOnce(new Error('offline'))
  const hook = mount()
  act(() => auth(ann))
  await settle()
  expect(names(hook)).toEqual([])
  expect(hook.current.error?.during).toBe('load')
})

test('signing out clears the copy', async () => {
  keepProfileCopy('ann', list('rig'))
  mount()
  act(() => auth(null))
  await settle()
  expect(readProfileCopy(null)).toBeNull()
})
