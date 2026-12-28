import type { MouseEvent } from 'react'

// Follows a link by `go`, and leaves a click with a key held to the browser, which
// opens a tab or a window with it.
export const plainClick = (go: () => void) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  go()
}
