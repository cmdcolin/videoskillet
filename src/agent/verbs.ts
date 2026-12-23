// What a script or an AI agent asks of a board, checked before it lands. Every
// check answers in a sentence that names the nearest valid choice, because the
// caller cannot see that a slider never moved. The app (`window.vfBoard`) and
// the lab (`window.vfLab`) give these the same names.

import { clamp, clamp01 } from '../core/math'
import { PASS_THROUGH } from '../core/signal/modstate'
import { ALL_SLIDERS, NEEDS, needMet, sliderFor } from '../ui/controls'
import { MOD_SOURCES, RATE_MAX, RATE_MIN } from '../ui/modSlots'
import { groupOf } from '../ui/placement'
import { finder, nearest } from './find'
import { SYMPTOMS } from './symptoms'

import type {
  ControlKey,
  Controls,
  ControlWrite,
  ModSlot,
} from '../core/controls'
import type { ModSource } from '../core/signal/modstate'

export interface FoundControl {
  key: ControlKey
  label: string
  group: string
  min: number
  max: number
  value: number
  stock: number
  // The names of a mode switch's positions, counted from 0.
  choices?: string[]
  // What has to be on before this one does anything, when it is not.
  needs?: string
  says: string
}

const firstSentence = (text: string) =>
  /^[\s\S]*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text

const seenAs = (key: ControlKey) =>
  Object.entries(SYMPTOMS)
    .flatMap(([words, causes]) => (causes.includes(key) ? [words] : []))
    .join(' ')

const searchControls = finder(ALL_SLIDERS, s => ({
  key: s.key,
  label: s.label,
  group: groupOf(s.key)?.name ?? '',
  prose: s.help,
  seen: seenAs(s.key),
}))

// What a control waits for, as an instruction, or null when it is live.
const waitingFor = (key: ControlKey, now: Controls): string | null => {
  const need = NEEDS[key]
  return need === undefined || needMet(need, now)
    ? null
    : `${need.hint} (${need.key}: ${need.fix})`
}

export const findControls = (
  query: string,
  now: Controls,
  stock: Controls,
  limit: number,
): FoundControl[] =>
  searchControls(query, limit).map(s => {
    const needs = waitingFor(s.key, now)
    return {
      key: s.key,
      label: s.label,
      group: groupOf(s.key)?.name ?? '',
      min: s.min,
      max: s.max,
      value: now[s.key],
      stock: stock[s.key],
      ...(s.choices === undefined ? {} : { choices: [...s.choices] }),
      ...(needs === null ? {} : { needs }),
      says: firstSentence(s.help),
    }
  })

export const checkLimit = (limit: unknown): number =>
  typeof limit === 'number' && Number.isFinite(limit)
    ? clamp(Math.floor(limit), 1, 50)
    : 6

export const checkWords = (query: unknown): string => {
  if (typeof query !== 'string' || query.trim() === '')
    throw new Error('find takes the words to look for, such as "tape tear"')
  return query.slice(0, 200)
}

const quoted = (names: readonly string[]) => names.join(', ')

const orNearest = (names: readonly string[]) =>
  names.length === 0 ? '' : ` Nearest: ${quoted(names)}.`

const NAMES = ALL_SLIDERS.map(s => ({ name: s.key, label: s.label }))

// A slip of the finger is found by its spelling, and a guess such as
// "tapeNoise" by its words.
export const unknownControl = (key: string): string => {
  const close = nearest(key, NAMES, 2)
  const meant = searchControls(key.slice(0, 200), 3).map(s => s.key)
  return `No control "${key}".${orNearest([...new Set([...close, ...meant])])}`
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

// Controls written by key, each a number on its slider's range or the name of
// one of a mode switch's positions.
export function checkSet(patch: unknown) {
  if (!isRecord(patch))
    throw new Error('set takes controls by key, such as { noiseIre: 9 }')
  const values: Partial<Controls> = {}
  const write: ControlWrite = {
    applied: [],
    clamped: [],
    rejected: [],
    unknown: [],
  }
  const problems: string[] = []
  for (const [key, asked] of Object.entries(patch)) {
    const def = ALL_SLIDERS.find(s => s.key === key)
    if (def === undefined) {
      write.unknown.push(key)
      problems.push(unknownControl(key))
      continue
    }
    const named =
      typeof asked === 'string'
        ? (def.choices?.findIndex(
            c => c.toLowerCase() === asked.toLowerCase(),
          ) ?? -1)
        : -1
    const n = named >= 0 ? named : asked
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      write.rejected.push(def.key)
      problems.push(
        def.choices === undefined
          ? `${key} takes a number from ${def.min} to ${def.max}, not ${JSON.stringify(asked)}.`
          : `${key} takes one of ${def.choices.map((c, i) => `${i} (${c})`).join(', ')}, not ${JSON.stringify(asked)}.`,
      )
      continue
    }
    const value = clamp(n, def.min, def.max)
    if (value !== n) {
      write.clamped.push(def.key)
      problems.push(`${key} stops at ${value}, so ${n} landed there.`)
    }
    write.applied.push(def.key)
    values[def.key] = value
  }
  return { values, write, problems }
}

// The controls just written that do nothing yet, because the circuit they
// belong to is off.
export const idleControls = (
  written: Partial<Controls>,
  now: Controls,
  stock: Controls,
): string[] =>
  ALL_SLIDERS.flatMap(({ key }) => {
    if (written[key] === undefined || written[key] === stock[key]) return []
    const needs = waitingFor(key, now)
    return needs === null ? [] : [`${key} does nothing until ${needs}.`]
  })

export interface Route {
  target: ControlKey
  source: ModSource
  rateHz: number
  depth: number
}

// The engine's bay as it stands, a script's own routings included.
export interface Running extends Omit<Route, 'target'> {
  id: number
  target: string
}

export const running = (slots: readonly ModSlot[]): Running[] =>
  slots.map(({ id, target, source, rateHz, depth }) => ({
    id,
    target,
    source,
    rateHz,
    depth,
  }))

// What people call the sources, for the word that is not one of them.
const MEANT: Readonly<Record<string, ModSource>> = {
  kick: 'hit',
  beat: 'hit',
  drum: 'hit',
  onset: 'hit',
  audio: 'level',
  sound: 'level',
  volume: 'level',
  bass: 'level',
  lfo: 'sine',
  random: 'walk',
  chaos: 'lorenz',
  noise: 'smooth',
  env: 'trig',
  envelope: 'trig',
}

const HEARD: ReadonlySet<ModSource> = new Set<ModSource>([
  'hit',
  'level',
  'climb',
  'note',
])

export const hears = (source: ModSource) => HEARD.has(source)

export const APP_SOURCES: readonly ModSource[] = MOD_SOURCES.map(s => s.value)

const DEPTH = 0.3

const numberOr = (v: unknown, fallback: number): number | null =>
  v === undefined
    ? fallback
    : typeof v === 'number' && Number.isFinite(v)
      ? v
      : null

export const unknownSource = (source: string, sources: readonly string[]) => {
  const meant = MEANT[source.toLowerCase()]
  return `No source "${source}".${
    meant === undefined || !sources.includes(meant)
      ? ''
      : ` For that, use "${meant}".`
  } Sources are ${quoted(sources)}.`
}

// Routings by the control they drive: `{ tbStickNs: { source: 'hit', depth:
// 0.5 } }` patches one, and `{ tbStickNs: null }` pulls it.
export function checkRoutes(
  patch: unknown,
  sources: readonly ModSource[] = APP_SOURCES,
) {
  if (!isRecord(patch))
    throw new Error(
      `route takes routings by control, such as { tbStickNs: { source: 'hit', depth: 0.5 } }, or null to pull one`,
    )
  const routes: Route[] = []
  const pulled: ControlKey[] = []
  const problems: string[] = []
  for (const [key, asked] of Object.entries(patch)) {
    const def = ALL_SLIDERS.find(s => s.key === key)
    if (def === undefined) {
      problems.push(unknownControl(key))
      continue
    }
    if (asked === null) {
      pulled.push(def.key)
      continue
    }
    if (!isRecord(asked)) {
      problems.push(`${key} takes { source, rateHz, depth } or null.`)
      continue
    }
    const source = sources.find(s => s === asked.source)
    if (source === undefined) {
      problems.push(unknownSource(String(asked.source), sources))
      continue
    }
    const rate = numberOr(asked.rateHz, 1)
    const depth = numberOr(asked.depth, DEPTH)
    if (rate === null || depth === null) {
      problems.push(`${key}: rateHz and depth are numbers.`)
      continue
    }
    const rateHz = clamp(rate, RATE_MIN, RATE_MAX)
    if (rateHz !== rate && !PASS_THROUGH.has(source))
      problems.push(
        `${key}: rateHz runs from ${RATE_MIN} to ${RATE_MAX}, so ${rate} landed on ${rateHz}.`,
      )
    if (clamp01(depth) !== depth)
      problems.push(
        `${key}: depth is a share of the slider from 0 to 1, so ${depth} landed on ${clamp01(depth)}.`,
      )
    routes.push({ target: def.key, source, rateHz, depth: clamp01(depth) })
  }
  return { routes, pulled, problems }
}

// Every control off stock, by key.
export const settings = (now: Controls, stock: Controls) =>
  Object.fromEntries(
    ALL_SLIDERS.filter(s => now[s.key] !== stock[s.key]).map(s => [
      s.key,
      now[s.key],
    ]),
  )

export const rangeOf = (key: ControlKey) => {
  const { min, max } = sliderFor(key)
  return { min, max }
}
