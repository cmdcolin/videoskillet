import { useEffect, useRef, useState } from 'react'

import { CONTROL_KEYS } from '../core/controls'
import { keepParamAs, readParamAs } from './hashParams'
import { useReopened } from './reopened'

import type { Controls } from '../core/controls'
import type { Codec } from './hashParams'

// State that starts from the hash param `name` and writes each change back to
// it, so the address bar always links to what is on screen. A hash that changes
// under the page, from Back, Forward or an edited address, sets the state too.
//
// State that sets controls passes `onBoard`, which reads it back off the board.
// An experiment that opens again starts from that, and writes it to the hash.
export function useHashState<T>(
  name: string,
  codec: Codec<T>,
  fallback: T,
  onBoard?: () => T,
) {
  const reopened = useReopened()
  const [start] = useState(() =>
    reopened && onBoard !== undefined
      ? { value: onBoard(), read: true }
      : { value: readParamAs(name, codec, fallback), read: false },
  )
  const [value, setValue] = useState(start.value)
  useEffect(() => {
    if (start.read) keepParamAs(name, codec, fallback, start.value)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])
  const mounted = useRef(false)
  useEffect(() => {
    const follow = () => {
      const asked = readParamAs(name, codec, fallback)
      setValue(now => (codec.write(now) === codec.write(asked) ? now : asked))
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [name])
  useEffect(() => {
    if (mounted.current) keepParamAs(name, codec, fallback, value)
    mounted.current = true
    // oxlint-disable-next-line react/exhaustive-deps
  }, [value])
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
