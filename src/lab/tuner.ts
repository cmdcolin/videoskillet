export interface Tape {
  url: string
  blob: string
}

const nextCut = (cuts: readonly string[], last: string | undefined) => {
  const fresh = cuts.filter(c => c !== last)
  return fresh[Math.floor(Math.random() * fresh.length)] ?? cuts[0]
}

export function tuner(stations: ReadonlyMap<number, readonly string[]>) {
  const abort = new AbortController()
  const last = new Map<number, string>()
  const ready = new Map<number, Promise<Tape>>()
  const blobs = new Set<string>()
  let queue = Promise.resolve()

  const load = async (url: string): Promise<Tape> => {
    const r = await fetch(url, { signal: abort.signal })
    if (!r.ok) throw new Error(`${r.status} for ${url}`)
    const blob = URL.createObjectURL(await r.blob())
    blobs.add(blob)
    return { url, blob }
  }

  const fill = (channel: number) => {
    const pending = ready.get(channel)
    const url = nextCut(stations.get(channel) ?? [], last.get(channel))
    if (pending === undefined && url !== undefined) {
      last.set(channel, url)
      const tape = load(url)
      tape.catch(() => ready.delete(channel))
      ready.set(channel, tape)
      return tape
    }
    return pending
  }

  const prime = (channels: readonly number[]) => {
    for (const channel of channels) {
      queue = queue.then(
        () => fill(channel)?.then(() => {}),
        () => {},
      )
    }
  }

  const once = (channel: number) => {
    const tape = fill(channel)
    ready.delete(channel)
    return tape
  }

  const take = (channel: number) => {
    const tape = once(channel)
    prime([channel])
    return tape
  }

  const release = (tape: Tape) => {
    URL.revokeObjectURL(tape.blob)
    blobs.delete(tape.blob)
  }

  const dispose = () => {
    abort.abort()
    for (const blob of blobs) URL.revokeObjectURL(blob)
    blobs.clear()
  }

  return { once, take, prime, release, dispose }
}
