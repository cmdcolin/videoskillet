import { SINGLES } from './singles'

import type { Page } from './singles'

const PAGE_KEYS = [
  'set',
  'code',
  'show',
  'clip',
  'sound',
  'beat',
  'board',
  'a',
  'b',
  'vurl',
  'up',
]

// The page's own keys, beside the settings of the experiment on screen. A link
// from before each experiment had a set to itself also has `up`, and settings
// (`s.`) and modulation (`m.`) of others.
const pageKey = (key: string) =>
  PAGE_KEYS.includes(key) || key.startsWith('s.') || key.startsWith('m.')

const pageKeysOf = (params: URLSearchParams) =>
  [...params.keys()].filter(pageKey)

const paramsOf = (hash: string) => new URLSearchParams(hash.slice(1))

// The lab's home page has an empty address. Any setting in it, even one with no
// experiment named, opens an experiment.
export const atHome = () => location.hash.length < 2

export const readParam = (name: string) => paramsOf(location.hash).get(name)

export const hashWith = (name: string, value: string) => {
  const params = paramsOf(location.hash)
  params.set(name, value)
  return `#${params}`
}

// What an address the page has written its settings to carries in the history, so
// a Back or a reload can be told from a link.
const WRITTEN = 'lab-written'

export const replaceHash = (hash: string) =>
  history.replaceState(history.state, '', hash)

export const writeParam = (name: string, value: string) =>
  replaceHash(hashWith(name, value))

// The keys that stay in the address from one experiment to the next.
const STAYS = ['set', 'code', 'sound', 'beat', 'vurl']

// Where each experiment was left, as the address it had, so going back to it
// opens it as it was. A reload keeps it too.
const LEFT = 'lab-left'
// A browser that blocks storage, or has none left, forgets on a reload.
const leftBefore = (): [string, string][] => {
  try {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return JSON.parse(sessionStorage.getItem(LEFT) ?? '[]') as [
      string,
      string,
    ][]
  } catch {
    return []
  }
}
const left = new Map(leftBefore())
const saveLeft = () => {
  try {
    sessionStorage.setItem(LEFT, JSON.stringify([...left]))
  } catch {
    // Kept until the reload.
  }
}

// The address the reader went to the home page from. That page's own is empty, and
// the next experiment takes from this what stays.
let before = ''

const rememberStory = (url: string) => {
  const params = paramsOf(new URL(url).hash)
  const story = params.get('story')
  if (story === null) return
  // Writes still queued for the story being left belong to it.
  if (queuedFor === story) {
    for (const [name, value] of queued) {
      if (value === null) params.delete(name)
      else params.set(name, value)
    }
    queued.clear()
    clearTimeout(timer)
    timer = undefined
  }
  before = `#${params}`
  const own = new URLSearchParams(
    [...params].filter(
      ([key]) =>
        !['story', 'up', ...STAYS].includes(key) && !key.startsWith('s.'),
    ),
  )
  // The last one left goes to the end.
  left.delete(story)
  if (!SINGLES.some(s => s.id === story && s.opensFresh === true))
    left.set(story, `${own}`)
  saveLeft()
}

// For a test, which starts as a new visit does.
export const forgetStories = () => {
  before = ''
  left.clear()
  saveLeft()
}

// The address that opens an experiment as the reader left it, or on the clip that
// suits it where they have not been to it.
export const storyHash = (
  id: string,
  open = SINGLES.find(s => s.id === id)?.open ?? '',
) => {
  const params = new URLSearchParams({ story: id })
  for (const [key, value] of new URLSearchParams(left.get(id) ?? open))
    params.set(key, value)
  for (const [key, value] of paramsOf(atHome() ? before : location.hash))
    if (STAYS.includes(key)) params.set(key, value)
  return `#${params}`
}

// A page of several kinds opens on the one the reader was on last.
export const pageHash = ({ id, kinds }: Page) =>
  storyHash(
    [...left.keys()].findLast(last => kinds.some(kind => kind.id === last)) ??
      id,
  )

// An experiment that opens fresh does so by Back and by a reload too. A link that
// has it as someone else set it up shows that.
export const openFresh = () => {
  const story = SINGLES.find(s => s.id === readParam('story'))
  if (story?.opensFresh === true && history.state === WRITTEN)
    replaceHash(storyHash(story.id))
}

export const storyParams = (url: string) => {
  const params = paramsOf(new URL(url).hash)
  for (const key of pageKeysOf(params)) params.delete(key)
  return `${params}`
}

// Settings write to the hash at most once per FLUSH_MS, because browsers stop
// honouring replaceState when a drag calls it on every pointer move. Safari
// refuses the call past 100 in 30 seconds, which a control that moves by itself
// would reach at a shorter wait. A write
// that was queued under one story is dropped if the page has moved to another.
const FLUSH_MS = 350

const queued = new Map<string, string | null>()
let timer: ReturnType<typeof setTimeout> | undefined
let queuedFor: string | null = null

const flush = () => {
  clearTimeout(timer)
  timer = undefined
  if (queued.size === 0) return
  const params = paramsOf(location.hash)
  if (params.get('story') === queuedFor) {
    for (const [name, value] of queued) {
      if (value === null) params.delete(name)
      else params.set(name, value)
    }
    history.replaceState(WRITTEN, '', `#${params}`)
  }
  queued.clear()
}

addEventListener('pagehide', flush)

// Here, so it is heard before anything on the page that follows the address, and
// a write still queued goes to the experiment it was made on.
addEventListener('hashchange', e => {
  // An event a script makes up names no addresses.
  if (e.oldURL === e.newURL) return
  if (storyParams(e.oldURL) === storyParams(e.newURL)) return
  rememberStory(e.oldURL)
  openFresh()
})
openFresh()

// Writes what is queued now, so the address the page leaves has it.
export const flushParams = () => flush()

// The address keeps the session, so Back from the home page returns to it.
export const goHome = () => {
  flush()
  location.hash = ''
}

// The experiment with none of its own settings, for starting over.
export const bareStoryHash = (id: string) => {
  const kept = paramsOf(location.hash)
  const params = new URLSearchParams({ story: id })
  for (const key of ['set', 'code', 'show', 'clip', 'sound', 'beat', 'more']) {
    const value = kept.get(key)
    if (value !== null) params.set(key, value)
  }
  return `#${params}`
}

export const keepParam = (name: string, value: string | null) => {
  if (timer === undefined) {
    queuedFor = readParam('story')
    timer = setTimeout(flush, FLUSH_MS)
  }
  queued.set(name, value)
}

export const dropParam = (name: string) => {
  queued.delete(name)
  const params = paramsOf(location.hash)
  params.delete(name)
  replaceHash(`#${params}`)
}

export interface Codec<T> {
  read: (text: string) => T | null
  write: (value: T) => string
}

export const numberCodec = (min: number, max: number): Codec<number> => ({
  read: text => {
    const value = Number(text)
    return text !== '' && value >= min && value <= max ? value : null
  },
  write: value => `${+value.toFixed(4)}`,
})

export const flagCodec: Codec<boolean> = {
  read: text => (text === '1' ? true : text === '0' ? false : null),
  write: value => (value ? '1' : '0'),
}

export const slugCodec = (slugs: readonly string[]): Codec<number> => ({
  read: text => {
    const found = slugs.indexOf(text)
    return found < 0 ? null : found
  },
  write: index => slugs[index]!,
})

export const pointCodec = (
  x: Codec<number>,
  y: Codec<number>,
): Codec<{ x: number; y: number }> => ({
  read: text => {
    const [a, b, ...rest] = text.split(',')
    const at = { x: x.read(a ?? ''), y: y.read(b ?? '') }
    return rest.length === 0 && at.x !== null && at.y !== null
      ? { x: at.x, y: at.y }
      : null
  },
  write: ({ x: a, y: b }) => `${x.write(a)},${y.write(b)}`,
})

export const readParamAs = <T>(name: string, codec: Codec<T>, fallback: T) => {
  const text = readParam(name)
  return (text === null ? null : codec.read(text)) ?? fallback
}

// The value under `name` in the hash, written back on every change and left
// out of the hash while it equals `fallback`.
export const keepParamAs = <T>(
  name: string,
  codec: Codec<T>,
  fallback: T,
  value: T,
) => {
  const text = codec.write(value)
  keepParam(name, text === codec.write(fallback) ? null : text)
}
