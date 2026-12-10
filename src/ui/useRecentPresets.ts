import { useState } from 'react'

import { readJSON, writeJSON } from './storage'

const STORE = 'video_feedback_recent_presets'
const MAX = 8

export function useRecentPresets() {
  const [recent, setRecent] = useState<string[]>(() =>
    readJSON<string[]>(STORE, []),
  )
  const noteUse = (name: string) =>
    setRecent(prev => {
      if (prev[0] === name) {
        return prev
      }
      const next = [name, ...prev.filter(n => n !== name)].slice(0, MAX)
      writeJSON(STORE, next)
      return next
    })
  return { recent, noteUse }
}
