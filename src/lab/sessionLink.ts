import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { Controls, ModSlot } from '../core/controls'
import type { ModSource } from '../core/signal/modstate'
import type { DeckBSpec } from './deckB'

// The whole lab session in its address: the board as the controls off stock,
// each experiment's modulation, and what is on deck B. With each experiment's
// own settings (`s.<id>`, kept by hashParams.ts) a link reopens what the
// sender built.

const short = (v: number) => String(+v.toFixed(6))

export const boardParam = (board: Controls) =>
  CONTROL_KEYS.filter(key => board[key] !== DEFAULT_CONTROLS[key])
    .map(key => `${key}:${short(board[key])}`)
    .join(',')

export const boardFrom = (text: string): Controls => {
  const board = { ...DEFAULT_CONTROLS }
  for (const pair of text.split(',')) {
    const [name, raw] = pair.split(':')
    const key = CONTROL_KEYS.find(k => k === name)
    const value = raw === undefined || raw === '' ? NaN : Number(raw)
    if (key !== undefined && Number.isFinite(value)) board[key] = value
  }
  return board
}

// One slot is `id:target:source:rateHz:depth:min:max`, and a wire onto another
// slot's knob adds `:slot:field`, as in the app's `labmod=`.
export const modsParam = (slots: readonly ModSlot[]) =>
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

const SOURCES: readonly ModSource[] = [
  'sine',
  'triangle',
  'turn',
  'walk',
  'smooth',
  'hold',
  'lorenz',
  'level',
  'hit',
  'trig',
  'pull',
  'ring',
  'climb',
  'note',
]

// Reads back what `modsParam` wrote. A wire onto another slot's knob, which
// only a script patches, is left out.
export const modsFrom = (text: string): ModSlot[] =>
  text.split(',').flatMap(entry => {
    const [id, target, src, rate, depth, min, max, slot] = entry.split(':')
    const source = SOURCES.find(s => s === src)
    const key = CONTROL_KEYS.find(k => k === target)
    const n = Number(id)
    const rateHz = Number(rate)
    const d = Number(depth)
    const lo = Number(min)
    const hi = Number(max)
    if (source === undefined || key === undefined || slot !== undefined)
      return []
    if (![n, rateHz, d, lo, hi].every(Number.isFinite)) return []
    return [{ id: n, target: key, source, rateHz, depth: d, min: lo, max: hi }]
  })

// Only what a link can carry: a bucket clip or a station. A reader's own file,
// camera or picture stays on their machine.
export const deckParam = (spec: DeckBSpec | null) =>
  spec === null
    ? null
    : spec.kind === 'clip'
      ? `clip:${spec.clip}`
      : spec.kind === 'station'
        ? `station:${spec.channel}:${spec.take}`
        : null

export const deckFrom = (text: string): DeckBSpec | null => {
  const [kind, a, b] = text.split(':')
  const first = Number(a)
  if (kind === 'clip' && Number.isInteger(first))
    return { kind: 'clip', clip: first }
  if (
    kind === 'station' &&
    Number.isInteger(first) &&
    Number.isInteger(Number(b))
  )
    return { kind: 'station', channel: first, take: Number(b) }
  return null
}
