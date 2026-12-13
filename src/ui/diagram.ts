import { createContext, use, useState } from 'react'

import { atRest } from '../core/controls'
import { NEEDS, needMet, sliderFor } from './controls'
import { useControlReading } from './ControlsContext'
import { readingOf } from './format'

import type { ControlKey, Controls } from '../core/controls'
import type { WireLook } from './DiagramParts'

// CROSS_REPO_SYNC(diagram-boxes)
export const LINE_H = 13
const PAD = 7

export interface BoxSpec {
  x: number
  y: number
  w: number
  /** Taller than its text needs, so a row of boxes shares one height. */
  h?: number
  /** A `\n` breaks the name over two lines. */
  name: string
  off?: boolean
  touched: boolean
  help: string
  /** Pressing the box picks it, and the rows under the drawing become its
      `keys`. A box with no keys is drawn and does nothing. */
  id?: string
  keys?: readonly ControlKey[]
  note?: string
}

// The group a drawing sits in, named so that the drawing reopens on the box it
// left open after its group folds and unmounts it.
export const BoxScope = createContext<string | null>(null)
const leftOpen = new Map<string, string | null>()

// Which box the drawing has open. A second press on it puts the rows away.
export function useSelectedBox(initial: string | null = null) {
  const scope = use(BoxScope)
  const [selected, setSelected] = useState<string | null>(() =>
    scope !== null && leftOpen.has(scope) ? leftOpen.get(scope)! : initial,
  )
  return {
    selected,
    toggle: (id: string) => {
      const next = selected === id ? null : id
      if (scope !== null) leftOpen.set(scope, next)
      setSelected(next)
    },
  }
}

export type BoxPick = ReturnType<typeof useSelectedBox>

const CHAR_W = 5.8

export const boxWidth = (name: string) =>
  Math.ceil(
    Math.max(...name.split('\n').map(line => line.length * CHAR_W)) + 2 * PAD,
  )

export const boxHeight = (name: string) =>
  PAD + LINE_H * name.split('\n').length
// CROSS_REPO_SYNC_END(diagram-boxes)

// Opens `id` in the drawing of group `scope` the next time that drawing mounts.
export const leaveOpen = (scope: string, id: string) => {
  leftOpen.set(scope, id)
}

// What `BoxRows` draws under a drawing: the rows, note and help of the box that
// is open, and nothing while none is.
export function openBox(boxes: readonly BoxSpec[], selected: string | null) {
  const box = boxes.find(b => b.id === selected)
  return { keys: box?.keys, note: box?.note, help: box?.help }
}

export interface Column {
  x: number
  w: number
}

export const rightOf = (at: Column) => at.x + at.w

export const lit = (on: boolean): WireLook => (on ? 'on' : 'plain')

// Returns the maker for a drawing's boxes. `opens` maps each box id to the keys
// the box opens. The maker centres each box on `mid` and draws it `h` tall, or
// `extra.h`. Handed the readings, the maker lights a box when one of its keys
// is off stock; handed a function, it lights the boxes the function names.
export function stageBoxes<P extends string, K extends ControlKey>(
  opens: Record<P, readonly K[]>,
  h: number,
  touched: ((id: P) => boolean) | { touched: (...keys: K[]) => boolean },
) {
  const isTouched =
    typeof touched === 'function'
      ? touched
      : (id: P) => touched.touched(...opens[id])
  return (
    id: P,
    at: Column,
    mid: number,
    name: string,
    help: string,
    extra?: Partial<BoxSpec>,
  ): BoxSpec => {
    const tall = extra?.h ?? h
    return {
      id,
      keys: opens[id],
      x: at.x,
      y: mid - tall / 2,
      w: at.w,
      h: tall,
      name,
      touched: isTouched(id),
      help,
      ...extra,
    }
  }
}

// An IRE figure with a true minus sign.
export const ire = (v: number) => (v < 0 ? `−${-v}` : String(v))

// A figure with its sign spelled out, and a true minus sign.
export const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0')

// An SVG path through `points` in order.
export const polyline = (points: readonly (readonly [number, number])[]) =>
  points
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ')

// The figures a drawing prints, read off the board as one string so the drawing
// redraws only for a write that moved one of them.
export function useReadings<K extends ControlKey>(keys: readonly K[]) {
  const joined = useControlReading(c => keys.map(k => c[k]).join('|'))
  const values = joined.split('|').map(Number)
  const value = (key: K) => values[keys.indexOf(key)]!
  return {
    value,
    read: (key: K) => {
      const s = sliderFor(key)
      return readingOf(value(key), s.step, s.unit, s.choices)
    },
    touched: (...ks: K[]) => ks.some(k => !atRest(value(k), k)),
  }
}

// The row whose need is the outermost shut gate on a key's chain of needs, or
// undefined when every gate up the chain is open. Opening a nearer gate leaves
// the key inert, so BoxRows names the outermost one.
export function shutBy(key: ControlKey, c: Controls): ControlKey | undefined {
  let owner: ControlKey | undefined
  for (let k = key, need = NEEDS[k]; need; k = need.key, need = NEEDS[k])
    if (!needMet(need, c)) owner = k
  return owner
}

export const isShut = (key: ControlKey, c: Controls) =>
  shutBy(key, c) !== undefined

// An open box's rows. Each is '' to draw it, the key `shutBy` names to fold it
// under that gate's own row, or `>` and that key to draw it under one line
// that opens a gate the box does not hold. A row moved off its default always
// draws, so no setting goes out of sight.
export const boxFold = (keys: readonly ControlKey[], c: Controls) =>
  keys
    .map(k => {
      const owner = shutBy(k, c)
      return owner === undefined
        ? ''
        : keys.includes(NEEDS[owner]!.key)
          ? atRest(c[k], k)
            ? owner
            : ''
          : `>${owner}`
    })
    .join(',')
