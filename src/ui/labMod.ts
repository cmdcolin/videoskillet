import { clamp, clamp01 } from '../core/math'
import { PULLS, UNIPOLAR } from '../core/signal/modstate'
import { SLIDER_BY_KEY } from './controls'
import { BAY_TARGETS, N_SLOTS, RATE_MAX, RATE_MIN, modSource } from './modSlots'

import type { BayField } from '../core/controls'
import type { ModSource } from '../core/signal/modstate'
import type { SliderDef } from './controls'
import type { ModRouting } from './modSlots'

// The lab's modulation, as its "Open in the app" link spells it: each engine
// slot whole, because the lab builds on src/core alone and has no slider
// ranges to measure a depth against. `labmod=` is read once, on arrival, and
// the app writes `mod=` in its place from then on.
//
// One slot is `id:target:source:rateHz:depth:min:max`, and a wire onto another
// slot's knob adds `:slot:field`, naming the slot it drives by that slot's id.
interface LabSlot {
  id: number
  target: string
  source: ModSource
  rateHz: number
  depth: number
  min: number
  max: number
  bay?: { slot: number; field: BayField }
}

const readSlot = (entry: string): LabSlot | null => {
  const [id, target, src, rate, depth, min, max, slot, field] = entry.split(':')
  const source = modSource(src)
  const n = Number(id)
  const rateHz = Number(rate)
  const d = Number(depth)
  const lo = Number(min)
  const hi = Number(max)
  if (source === null || target === undefined) return null
  if (![n, rateHz, d, lo, hi].every(Number.isFinite)) return null
  const base = { id: n, target, source, rateHz, depth: d, min: lo, max: hi }
  if (slot === undefined) return base
  const to = Number(slot)
  if (!Number.isFinite(to) || (field !== 'depth' && field !== 'rate'))
    return null
  return { ...base, bay: { slot: to, field } }
}

// The app holds a depth with no sign. A source that swings both ways reads the
// same with its sign dropped, and a one-shot that lowers its control is the
// app's `pull`. Any other source that lowers one, such as a kick that opens a
// loop, has no match in the app, and landing it would raise the control.
const upright = (slot: LabSlot): LabSlot[] =>
  slot.depth >= 0 || !UNIPOLAR.has(slot.source) || PULLS.has(slot.source)
    ? [slot]
    : slot.source === 'trig'
      ? [{ ...slot, source: 'pull' }]
      : []

const SLIDERS: ReadonlyMap<string, SliderDef> = SLIDER_BY_KEY
const sliderOf = (target: string) => SLIDERS.get(target)

// The slots the app can hold: those on a control it has a slider for, then the
// wires that land on one of those, in their order on the bay, up to eight. A
// wire whose target is left out is left out with it.
const carried = (slots: readonly LabSlot[]) => {
  let kept = slots.filter(s => s.bay === undefined && sliderOf(s.target))
  for (let changed = true; changed;) {
    const ids = new Set(kept.map(s => s.id))
    const next = slots
      .filter(s => (s.bay === undefined ? ids.has(s.id) : ids.has(s.bay.slot)))
      .slice(0, N_SLOTS)
    changed = next.length !== kept.length || next.some((s, i) => s !== kept[i])
    kept = next
  }
  return kept
}

// The app reads a routing's depth as a share of the target slider's range, so
// a lab slot with a range of its own is rescaled onto that slider, and a wire
// is renumbered to its target's place in the list.
export function parseLabMod(raw: string): ModRouting[] {
  const read = raw
    .split(',')
    .flatMap(e => readSlot(e) ?? [])
    .flatMap(upright)
  const kept = carried(read)
  const place = new Map(kept.map((s, i) => [s.id, i]))
  return kept.flatMap((s): ModRouting[] => {
    const { bay } = s
    const def =
      bay === undefined
        ? sliderOf(s.target)
        : BAY_TARGETS.find(
            d => d.slot === place.get(bay.slot) && d.field === bay.field,
          )
    if (def === undefined) return []
    const swing = Math.abs(s.depth * (s.max - s.min))
    return [
      {
        target: def.key,
        source: s.source,
        rateHz: clamp(s.rateHz, RATE_MIN, RATE_MAX),
        depth: clamp01(swing / (def.max - def.min)),
      },
    ]
  })
}

// What the lab said it could not carry over.
const MISSED: ReadonlyMap<string, string> = new Map([
  ['beat', 'the beat'],
  ['a', 'your picture on A'],
  ['b', 'your picture on B'],
])

const inWords = (parts: readonly string[]) =>
  parts.length < 2
    ? parts.join('')
    : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`

// One line for a board arriving from the lab with something left behind, or ''.
// Only the names above are read out of the link.
export function labNotice(query: string): string {
  const q = new URLSearchParams(query)
  const asked = new Set(q.get('labmissed')?.split(','))
  const parts = [...MISSED].flatMap(([code, words]) =>
    asked.has(code) ? [words] : [],
  )
  const raw = q.get('labmod')
  const lost =
    raw === null || raw === ''
      ? 0
      : raw.split(',').length - parseLabMod(raw).length
  if (lost > 0)
    parts.push(lost === 1 ? '1 moving control' : `${lost} moving controls`)
  return parts.length === 0 ? '' : `Left in the lab: ${inWords(parts)}.`
}
