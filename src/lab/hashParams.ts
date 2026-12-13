const PAGE_KEYS = ['set', 'code']

const paramsOf = (hash: string) => new URLSearchParams(hash.slice(1))

export const readParam = (name: string) => paramsOf(location.hash).get(name)

export const hashWith = (name: string, value: string) => {
  const params = paramsOf(location.hash)
  params.set(name, value)
  return `#${params}`
}

export const writeParam = (name: string, value: string) =>
  history.replaceState(null, '', hashWith(name, value))

export const storyHash = (id: string) => {
  const kept = paramsOf(location.hash)
  const params = new URLSearchParams({ story: id })
  for (const key of PAGE_KEYS) {
    const value = kept.get(key)
    if (value !== null) params.set(key, value)
  }
  return `#${params}`
}

export const storyParams = (url: string) => {
  const params = paramsOf(new URL(url).hash)
  for (const key of PAGE_KEYS) params.delete(key)
  return `${params}`
}
