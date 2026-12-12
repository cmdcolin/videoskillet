import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { Controls } from '../core/controls'

export const appLink = (controls: Controls, base: string) => {
  const changed = CONTROL_KEYS.filter(
    key => controls[key] !== DEFAULT_CONTROLS[key],
  ).map(key => `${key}:${+controls[key].toFixed(6)}`)
  return new URL(`../app/#set=${changed.join(',')}`, base).href
}
