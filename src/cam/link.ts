import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { packControls } from '../ui/packed'
import { PRESET_BY_NAME } from '../ui/presets'
import { modParam, parseSessionParams, parseSet } from '../ui/urlParams'
import { MIX_MODES, mixesItself } from './looks'
import { PATTERNS } from './patterns'

import type { Controls } from '../core/controls'
import type { Layers, Look, Mix } from './looks'
import type { Pattern } from './patterns'
import type { Base } from './scene'

// What a link puts up: a look with its stack and its knobs, or a whole board in
// the app's own link format, and the pattern on B with the mixer's setting.
export interface CamLink {
  base: Base | null
  look: Look | null
  layers: Layers
  tweaks: Partial<Controls>
  // Where a tap aimed the look's keyer.
  hue: number | null
  mix: Mix | null
  b: Pattern | null
}

const BOARD_KEYS = ['p', 'set', 'preset']
const LINKED = 'from a link'

const weight = (raw: string | null): number => {
  const n = Number(raw ?? 1)
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), 1) : 1
}

// `search` is the link's parameters, from either half of the address.
export function readLink(search: string): CamLink | null {
  const q = new URLSearchParams(search)
  const b = PATTERNS.find(p => p === q.get('srcb')) ?? null
  const [mode, fader = null] = (q.get('mix') ?? '').split(':')
  const mixMode = MIX_MODES.find(m => m === mode)
  const mix =
    b === null || mixMode === undefined
      ? null
      : { mode: mixMode, fader: weight(fader) }
  const aimed = Number(q.get('hue') ?? Number.NaN)
  const hue = Number.isFinite(aimed) ? aimed : null
  const usable = (name: string) =>
    PRESET_BY_NAME.has(name) && (b !== null || !mixesItself(name))
  const named = q.get('look')
  if (named !== null || q.has('tweak') || q.has('stack')) {
    const layers: Record<string, number> = {}
    for (const pair of (q.get('stack') ?? '').split(',')) {
      const [name = '', w = null] = pair.split(':')
      if (usable(name) && name !== named) layers[name] = weight(w)
    }
    return {
      base: null,
      look:
        named !== null && usable(named)
          ? { name: named, strength: weight(q.get('w')), rolled: false }
          : null,
      layers,
      tweaks: parseSet(q.get('tweak') ?? ''),
      hue,
      mix,
      b,
    }
  }
  if (BOARD_KEYS.some(k => q.has(k))) {
    const params = parseSessionParams(search)
    if (params.damaged) return null
    return {
      base: {
        name: q.get('name') ?? LINKED,
        controls: { ...DEFAULT_CONTROLS, ...params.controls },
        mod: params.mod ?? [],
      },
      look: null,
      layers: {},
      tweaks: {},
      hue: null,
      mix,
      b,
    }
  }
  // The camera with a pattern mixed in on B and nothing else.
  if (b !== null) {
    return { base: null, look: null, layers: {}, tweaks: {}, hue: null, mix, b }
  }
  return null
}

// The knobs the named looks move.
const patchKeys = (names: string[]) =>
  new Set(names.flatMap(n => Object.keys(PRESET_BY_NAME.get(n)?.patch ?? {})))

const short = (v: number): string => String(+v.toFixed(6))

// The link's parameters for what is up, read back by `readLink`. Empty for the
// camera as it comes with nothing on B.
export function writeLink(
  scene: Omit<CamLink, 'b'>,
  b: Pattern | null,
): URLSearchParams {
  const q = new URLSearchParams()
  const { base, look, layers, tweaks, mix } = scene
  if (look === null && base !== null) {
    q.set('p', packControls({ ...base.controls, ...tweaks }))
    q.set('mod', modParam(base.mod))
    q.set('name', base.name)
  } else {
    // A look that sets the mixer needs B, so it goes in only with a pattern
    // on B that the link can carry.
    const linkable = (name: string) => b !== null || !mixesItself(name)
    const named = look !== null && linkable(look.name) ? look : null
    if (named !== null) q.set('look', named.name)
    if (named !== null && named.strength !== 1)
      q.set('w', short(named.strength))
    const stack = Object.entries(layers).filter(
      ([n, w]) => w > 0 && linkable(n),
    )
    if (stack.length > 0)
      q.set('stack', stack.map(([n, w]) => `${n}:${short(w)}`).join(','))
    // The knobs only a left-out look moves stay out with it.
    const names = [
      ...(look === null ? [] : [look.name]),
      ...Object.keys(layers),
    ]
    const kept = patchKeys(names.filter(linkable))
    const left = patchKeys(names.filter(n => !linkable(n)))
    const set = CONTROL_KEYS.filter(
      k => tweaks[k] !== undefined && (kept.has(k) || !left.has(k)),
    ).map(k => `${k}:${short(tweaks[k] ?? 0)}`)
    if (set.length > 0) q.set('tweak', set.join(','))
    if (named !== null && scene.hue !== null) q.set('hue', short(scene.hue))
  }
  if (b !== null && (q.size > 0 || mix !== null)) {
    q.set('srcb', b)
    if (mix !== null) q.set('mix', `${mix.mode}:${short(mix.fader)}`)
  }
  return q
}
