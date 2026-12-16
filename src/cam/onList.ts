import { presetLabelFor } from '../ui/presets'
import { lookResetKeeps } from './lookReset'
import { lookLabel, stacked } from './looks'
import { LOOP_PARTS } from './loopParts'
import { PART_OF_KEY } from './Loops'

import type { Pattern } from './patterns'
import type { Scene } from './scene'
import type { Part } from './Tune'

// What source B holds, as the page's second source reports it.
export type BKind = 'tape' | 'live' | 'same' | 'matte' | 'clip' | 'pattern'

// One thing that is changing the picture, with the name its chip shows. A look
// or a layer carries how much of it is in, and the shelf it sits on.
export type On =
  | { kind: 'look'; name: string | null; label: string; weight: number }
  | { kind: 'base'; label: string }
  | { kind: 'layer'; name: string; label: string; weight: number }
  | { kind: 'knobs'; label: string }
  | { kind: 'b'; label: string }
  | { kind: 'key'; label: string }

const B_LABEL: Record<Exclude<BKind, 'pattern'>, string> = {
  tape: 'B: tape',
  live: 'B: other camera',
  same: 'B: camera',
  matte: 'B: camera',
  clip: 'B: clip',
}

// Everything the scene puts on the picture, in the order it was built: the
// look or the linked board, the looks stacked on it, the knobs moved off them,
// then source B or the colour key. The person key has its own switch on the
// picture, so it is left out.
export function onList(
  scene: Scene,
  b: { kind: BKind | null; pattern: Pattern | null },
): On[] {
  const out: On[] = []
  const { look } = scene
  if (look !== null) {
    out.push({
      kind: 'look',
      name: look.rolled ? null : look.name,
      label: lookLabel(look),
      weight: look.strength,
    })
  } else if (scene.base !== null) {
    out.push({ kind: 'base', label: scene.base.name })
  }
  for (const name of stacked(scene.layers)) {
    if (name !== look?.name) {
      out.push({
        kind: 'layer',
        name,
        label: presetLabelFor(name),
        weight: scene.layers[name] ?? 0,
      })
    }
  }
  if (Object.keys(scene.tweaks).length > 0) {
    out.push({ kind: 'knobs', label: 'knobs' })
  }
  if (scene.keyer?.by === 'colour') {
    out.push({ kind: 'key', label: 'colour key' })
  } else if (scene.keyer === null && scene.mix !== null && b.kind !== null) {
    out.push({
      kind: 'b',
      label:
        b.kind === 'pattern' ? `B: ${b.pattern ?? 'pattern'}` : B_LABEL[b.kind],
    })
  }
  return out
}

// The tune sheet's part that holds the knobs moved: the preset's own when any
// of them is its, else the first loop part with one moved.
export function knobsPart(scene: Scene): Part {
  const keys = Object.keys(scene.tweaks)
  const keeps = lookResetKeeps(scene.look, scene.layers)
  if (keys.some(k => !keeps(k))) return 'look'
  const moved = new Set(keys.map(k => PART_OF_KEY.get(k)))
  return LOOP_PARTS.find(p => moved.has(p.part))?.part ?? 'look'
}
