import { useSyncExternalStore } from 'react'

// The same query as the last block of cam.module.css: the controls stand in a
// column beside the picture, and the column has height to spare.
const ROOMY = '(min-aspect-ratio: 5/4) and (min-height: 561px)'

const subscribe = (changed: () => void) => {
  const query = matchMedia(ROOMY)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

export const useRoomyColumn = () =>
  useSyncExternalStore(subscribe, () => matchMedia(ROOMY).matches)
