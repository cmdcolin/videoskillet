import { useEffect, useState } from 'react'

import type { RefObject } from 'react'

// Whether `ref` fills the display, and a key to flip that. `can` is false where
// the browser fills the display with nothing but a video, as an iPhone does.
export function useFullScreen(ref: RefObject<HTMLElement | null>) {
  const [filled, setFilled] = useState(false)
  useEffect(() => {
    const changed = () =>
      setFilled(
        ref.current !== null && document.fullscreenElement === ref.current,
      )
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [ref])
  const flip = () => {
    if (document.fullscreenElement === null)
      ref.current?.requestFullscreen().catch(() => {})
    else document.exitFullscreen().catch(() => {})
  }
  return { can: document.fullscreenEnabled, filled, flip }
}
