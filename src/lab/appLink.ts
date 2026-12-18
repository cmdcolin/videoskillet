import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { Controls, ModSlot } from '../core/controls'

const short = (v: number) => String(+v.toFixed(6))

// The modulation goes over as the engine holds it, and the app measures each
// depth against its own sliders (src/ui/labMod.ts reads it).
const labMod = (slots: readonly ModSlot[]) =>
  slots
    .map(s =>
      [
        s.id,
        s.target,
        s.source,
        short(s.rateHz),
        short(s.depth),
        short(s.min),
        short(s.max),
        ...(s.bay === undefined ? [] : [s.bay.slot, s.bay.field]),
      ].join(':'),
    )
    .join(',')

export const appLink = (
  controls: Controls,
  base: string,
  slots: readonly ModSlot[] = [],
) => {
  const changed = CONTROL_KEYS.filter(
    key => controls[key] !== DEFAULT_CONTROLS[key],
  ).map(key => `${key}:${short(controls[key])}`)
  const motion = slots.length === 0 ? '' : `&labmod=${labMod(slots)}`
  return new URL(`../app/#set=${changed.join(',')}${motion}`, base).href
}
