export const readParam = (name: string) =>
  new URLSearchParams(location.hash.slice(1)).get(name)

export const hashWith = (name: string, value: string) => {
  const params = new URLSearchParams(location.hash.slice(1))
  params.set(name, value)
  return `#${params}`
}

export const writeParam = (name: string, value: string) =>
  history.replaceState(null, '', hashWith(name, value))
