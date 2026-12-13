import { useSyncExternalStore } from 'react'

import { Listeners } from '../core/listeners'
import { readArray, readStored, writeJSON } from './storage'

const STORE = 'video_feedback_recent_presets'
const MAX = 8

const listeners = new Listeners()
let read: { raw: string | null; recent: string[] } = { raw: null, recent: [] }

const snapshot = () => {
  const raw = readStored(STORE)
  if (raw !== read.raw) read = { raw, recent: readArray<string>(STORE, []) }
  return read.recent
}

const noteUse = (name: string) => {
  const prev = snapshot()
  if (prev[0] !== name) {
    const recent = [name, ...prev.filter(n => n !== name)].slice(0, MAX)
    writeJSON(STORE, recent)
    read = { raw: readStored(STORE), recent }
    listeners.emit()
  }
}

export function useRecentPresets() {
  const recent = useSyncExternalStore(listeners.subscribe, snapshot)
  return { recent, noteUse }
}
