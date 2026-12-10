import { useState } from 'react'

import { PRESET_BY_NAME } from './presets'
import { readArray, writeJSON } from './storage'

const STORE = 'video_feedback_favourite_presets'

export function useFavouritePresets() {
  const [favourites, setFavourites] = useState(
    () =>
      new Set(readArray<string>(STORE, []).filter(n => PRESET_BY_NAME.has(n))),
  )
  const toggleFavourite = (name: string) => {
    const next = new Set(favourites)
    if (!next.delete(name)) next.add(name)
    writeJSON(STORE, [...next])
    setFavourites(next)
  }
  return { favourites, toggleFavourite }
}
