import { useEffect, useRef, useState } from 'react'

import { CONTROL_KEYS } from '../core/controls'
import { keepParamAs, readParamAs } from './hashParams'
import { useOnScreen } from './onScreen'

import type { Controls } from '../core/controls'
import type { Codec } from './hashParams'

// State that starts from the hash param `name` and writes each change back to
// it, so the address bar always links to what is on screen. A hash that changes
// under the page, from Back, Forward or an edited address, sets the state too.
// An experiment running behind the one on screen keeps its state and leaves the
// hash alone, and writes its state back when it comes on screen again.
export function useHashState<T>(name: string, codec: Codec<T>, fallback: T) {
  const [value, setValue] = useState(() => readParamAs(name, codec, fallback))
  const mounted = useRef(false)
  const onScreen = useOnScreen()
  const shown = useRef(onScreen)
  useEffect(() => {
    shown.current = onScreen
  }, [onScreen])
  useEffect(() => {
    const follow = () => {
      if (!shown.current) return
      const asked = readParamAs(name, codec, fallback)
      setValue(now => (codec.write(now) === codec.write(asked) ? now : asked))
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [name])
  useEffect(() => {
    if (mounted.current && onScreen) keepParamAs(name, codec, fallback, value)
    mounted.current = true
    // oxlint-disable-next-line react/exhaustive-deps
  }, [value, onScreen])
  return [value, setValue] as const
}

const BENCH = 'bench'

const changedFrom = (start: Controls, controls: Controls) =>
  CONTROL_KEYS.filter(key => controls[key] !== start[key])
    .map(key => `${key}:${+controls[key].toFixed(6)}`)
    .join(',')

const appliedTo = (start: Controls, text: string) => {
  const board = { ...start }
  for (const pair of text.split(',')) {
    const [name, raw] = pair.split(':')
    const key = CONTROL_KEYS.find(k => k === name)
    const value = raw === undefined || raw === '' ? NaN : Number(raw)
    if (key !== undefined && Number.isFinite(value)) board[key] = value
  }
  return board
}

// A diagram bench's board, kept in the hash as the controls that differ from
// the story's starting board.
export const benchCodec = (start: Controls): Codec<Controls> => ({
  read: text => appliedTo(start, text),
  write: controls => changedFrom(start, controls),
})

export const benchFromHash = (start: Controls) =>
  readParamAs(BENCH, benchCodec(start), start)

export const keepBench = (start: Controls, controls: Controls) =>
  keepParamAs(BENCH, benchCodec(start), start, controls)
