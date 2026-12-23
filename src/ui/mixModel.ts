import { INSET_OFF, insetShown } from '../core/controls'
import { clamp01 } from '../core/math'
import { B_ON_AIR, barPosition, barThrow, wipeEngaged } from './deckModel'

import type { Controls } from '../core/controls'

export const MIX_MODES = ['sum', 'dissolve', 'wipe', 'key', 'inset'] as const
export type MixMode = (typeof MIX_MODES)[number]

export const MIX_MODE_TITLE: Record<MixMode, string> = {
  sum: 'B is wired straight into A without genlock, so its sync fights the picture',
  dissolve: 'a clean switcher crossfade, with B genlocked to A',
  wipe: 'a switcher wipe: the fader moves the edge where B takes over; press again for the next shape',
  key: "B's green backing is cut away so A shows through it",
  inset: 'B in a window over A',
}

// The same in a few words, for the menu that lists them.
export const MIX_MODE_SHORT: Record<MixMode, string> = {
  sum: 'both at once, fighting for sync',
  dissolve: 'a clean crossfade',
  wipe: 'an edge between them; press for shapes',
  key: "A shows through B's green",
  inset: 'B in a small window',
}

export const mixModeOf = (c: Controls): MixMode =>
  c.pipMix > 0
    ? 'inset'
    : c.bKey !== 0
      ? 'key'
      : wipeEngaged(c.wipeMode)
        ? 'wipe'
        : c.bGenlock >= 0.5
          ? 'dissolve'
          : 'sum'

export const mixLevel = (c: Controls) =>
  mixModeOf(c) === 'inset'
    ? insetShown(c.pipMix)
      ? clamp01(c.pipMix)
      : 0
    : barPosition(c)

export const mixThrow = (c: Controls, p: number): Controls =>
  mixModeOf(c) === 'inset'
    ? { ...c, pipMix: Math.max(INSET_OFF, clamp01(p)) }
    : barThrow(c, p)

const LAYERED: ReadonlySet<MixMode> = new Set(['key', 'inset'])

export function mixPick(c: Controls, mode: MixMode): Controls {
  const level = mixLevel(c)
  const p = LAYERED.has(mode) && level === 0 ? B_ON_AIR : level
  const cleared = { ...c, pipMix: 0, bKey: 0, wipeMode: 0 }
  return mixModeOf(c) === mode
    ? c
    : mode === 'sum'
      ? barThrow({ ...cleared, bGenlock: 0 }, p)
      : mode === 'dissolve'
        ? barThrow({ ...cleared, bGenlock: 1 }, p)
        : mode === 'wipe'
          ? {
              ...cleared,
              bGenlock: 1,
              wipeMode: wipeEngaged(c.wipeMode) ? c.wipeMode : 1,
              wipePos: p,
              bGain: B_ON_AIR,
            }
          : mode === 'key'
            ? { ...cleared, bGenlock: 1, bKey: 1, bGain: p }
            : { ...cleared, bGenlock: 1, pipMix: p, bGain: 0 }
}

const WIPES = ['', '↔', '↕', '□', '◇']

export const mixLabel = (c: Controls, mode: MixMode) =>
  mode === 'wipe' && mixModeOf(c) === 'wipe'
    ? `wipe ${WIPES[Math.round(c.wipeMode)] ?? ''}`
    : mode

export const nextWipe = (c: Controls): Controls => ({
  ...c,
  wipeMode: (Math.round(c.wipeMode) % (WIPES.length - 1)) + 1,
})
