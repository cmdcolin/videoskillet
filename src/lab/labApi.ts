// The lab for a script running in the page, beside `window.vf`: an agent or a
// console reads what is on screen and plays it. Each experiment's settings
// live in the hash, so `apply` takes the same links the address bar shows.
// An experiment that has more to say registers its own verbs while it is on
// screen, as the pin matrix does under `pins`.

export interface PinsApi {
  describe: () => {
    sources: { slug: string; name: string; rate: [number, number] | null }[]
    knobs: { slug: string; name: string }[]
    pins: string[]
    rates: Record<string, number>
    depth: number
  }
  set: (pins: readonly string[]) => void
  toggle: (pin: string) => void
  rate: (source: string, hz: number) => void
  depth: (depth: number) => void
  strike: () => void
}

export interface LabApi {
  stories: () => { id: string; name: string }[]
  story: () => string
  read: () => string
  apply: (link: string) => void
  help: () => string
  pins?: PinsApi
}

declare global {
  interface Window {
    vfLab?: LabApi
  }
}

const HELP = `window.vfLab plays the videoskillet lab.
- stories() lists the experiments; story() names the one on screen.
- read() returns the address of what is on screen; apply(link) opens one. A link with story= replaces the address; a link without it changes only the settings it names, such as apply('#depth=0.6').
- window.vf is the engine: vf.getControls() reads every control, vf.applyControls({...}) writes some.
- On the pin matrix, vfLab.pins plays the board without reopening it: describe(), set(['walk-camera', 'chaos-turn']), toggle('hold-field'), rate('walk', 1.5), depth(0.8), strike().`

// Merges a link's settings into the address, or replaces the address when the
// link names an experiment.
export const linkedHash = (current: string, link: string) => {
  const asked = new URLSearchParams(
    link.replace(/^.*?#/, '').replace(/^\?/, ''),
  )
  if (asked.has('story')) return `#${asked}`
  const params = new URLSearchParams(current.replace(/^#/, ''))
  for (const [k, v] of asked) params.set(k, v)
  return `#${params}`
}

export const labApi: LabApi = {
  stories: () => [],
  story: () => new URLSearchParams(location.hash.slice(1)).get('story') ?? '',
  read: () => location.href,
  apply: link => {
    location.hash = linkedHash(location.hash, link)
  },
  help: () => HELP,
}
