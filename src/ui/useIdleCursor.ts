import { useEffect } from 'react'

export const IDLE_CURSOR_MS = 2000
const IDLE_ATTR = 'data-idle-cursor'

// A pointer left resting over the picture lands on the projector. While the
// window is the output (fullscreen, or the panel popped out to another window)
// it hides over the picture after a short rest and comes back on the next move.
// theme.css hides it over the canvas alone, so menus and dialogs keep theirs.
export function useIdleCursor(active: boolean) {
  useEffect(() => {
    if (!active) return undefined
    const root = document.documentElement
    let timer: ReturnType<typeof setTimeout> | undefined
    const wake = () => {
      root.removeAttribute(IDLE_ATTR)
      clearTimeout(timer)
      timer = setTimeout(() => root.setAttribute(IDLE_ATTR, ''), IDLE_CURSOR_MS)
    }
    wake()
    window.addEventListener('pointermove', wake)
    window.addEventListener('pointerdown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerdown', wake)
      root.removeAttribute(IDLE_ATTR)
    }
  }, [active])
}
