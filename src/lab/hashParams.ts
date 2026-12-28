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

// The session's own keys: the page's, and each experiment's settings (`s.`)
// and modulation (`m.`) carried for the experiments not on screen.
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

export const writeParam = (name: string, value: string) =>
  history.replaceState(null, '', hashWith(name, value))

// What each experiment last left in the address bar, so going back to it puts
// its settings back: the experiment then shows what it set up on the board.
const remembered = new Map<string, URLSearchParams>()

// Called with the address the page is leaving. `keep` names the page's own keys
// that belong to this experiment too, and `drop` the settings to forget.
export const rememberStory = (
  url: string,
  keep: readonly string[] = [],
  drop: readonly string[] = [],
) => {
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
  params.delete('story')
  for (const key of pageKeysOf(params))
    if (!keep.includes(key)) params.delete(key)
  for (const key of drop) params.delete(key)
  remembered.set(story, params)
}

export const forgetStories = () => remembered.clear()

// The settings each experiment not on screen last showed, as `s.<id>` params.
export const rememberedParams = (onScreen: string) =>
  [...remembered]
    .filter(([id]) => id !== onScreen)
    .map(([id, params]) => [`s.${id}`, `${params}`] as const)

// Fills the remembered settings from a link's `s.<id>` params.
export const recallStories = (hash: string) => {
  for (const [key, value] of paramsOf(hash))
    if (key.startsWith('s.'))
      remembered.set(key.slice(2), new URLSearchParams(value))
}

export const storyHash = (id: string) => {
  const kept = paramsOf(location.hash)
  const params = new URLSearchParams({ story: id })
  for (const [key, value] of remembered.get(id) ?? []) params.set(key, value)
  for (const key of pageKeysOf(kept)) params.set(key, kept.get(key)!)
  return `#${params}`
}

// An experiment on a board of its own, with the settings it last showed. `open` is
// what its link on the home page sets, which names a clip that suits it.
export const cleanStoryHash = (id: string, open = '') => {
  const kept = paramsOf(location.hash)
  const settings = remembered.get(id)
  const params = new URLSearchParams({ story: id })
  for (const [key, value] of new URLSearchParams(open))
    if (settings === undefined || pageKey(key)) params.set(key, value)
  for (const [key, value] of settings ?? []) params.set(key, value)
  for (const [key, value] of kept)
    if (['set', 'code', 'sound', 'beat', 'vurl'].includes(key))
      params.set(key, value)
    else if (key.startsWith('s.')) params.set(key, value)
  return `#${params}`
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
    history.replaceState(null, '', `#${params}`)
  }
  queued.clear()
}

addEventListener('pagehide', flush)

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
  for (const key of ['set', 'code', 'show', 'clip', 'sound', 'more']) {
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
  history.replaceState(null, '', `#${params}`)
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
