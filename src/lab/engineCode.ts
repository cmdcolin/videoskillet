import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { Controls, ModSlot } from '../core/controls'
import type { TvDisplay } from '../core/gpu/captionrom'

export const PACKAGE_URL = 'https://esm.sh/jsr/@videoskillet/videoskillet@2'

export type SourceKind = 'video' | 'image'

export interface EngineState {
  controls: Controls
  caption: string
  tvDisplay: TvDisplay
  modSlots: readonly ModSlot[]
  source: SourceKind
}

const round = (v: number) => Number(v.toPrecision(4))

const literal = (value: unknown): string =>
  typeof value === 'number'
    ? String(round(value))
    : typeof value === 'string'
      ? `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n')}'`
      : Array.isArray(value)
        ? `[${value.map(literal).join(', ')}]`
        : typeof value === 'object' && value !== null
          ? `{ ${Object.entries(value)
              .filter(([, v]) => v !== undefined)
              .map(([k, v]) => `${k}: ${literal(v)}`)
              .join(', ')} }`
          : String(value)

const changedControls = (controls: Controls) =>
  CONTROL_KEYS.filter(k => round(controls[k]) !== round(DEFAULT_CONTROLS[k]))

export function engineCode(state: EngineState) {
  const changed = changedControls(state.controls)
  const { corner, line } = state.tvDisplay
  const body = [
    state.source === 'video'
      ? 'engine.setVideoSource(video)'
      : 'engine.setImageSource(bitmap, bitmap.width / bitmap.height)',
    ...(changed.length === 0
      ? []
      : [
          'engine.applyControls({',
          ...changed.map(k => `  ${k}: ${literal(state.controls[k])},`),
          '})',
        ]),
    ...(state.modSlots.length === 0
      ? []
      : [
          'engine.setModSlots([',
          ...state.modSlots.map(slot => `  ${literal(slot)},`),
          '])',
        ]),
    ...(state.caption === ''
      ? []
      : [`engine.setCaption(${literal(state.caption)})`]),
    ...(corner === '' && line === ''
      ? []
      : [`engine.setTvDisplay(${literal({ corner, line })})`]),
  ]
  return [
    `import { Engine } from '${PACKAGE_URL}'`,
    '',
    'const engine = await Engine.create(canvas)',
    ...body,
  ].join('\n')
}
