import { useEffect, useState } from 'react'

export const TOAST_MS = 8000

// `useToast` holds a message that clears itself `TOAST_MS` after it was last
// shown. Showing the same message again restarts the wait.
export function useToast() {
  const [toast, setToast] = useState({ message: '', shown: 0 })
  useEffect(() => {
    const id =
      toast.message === ''
        ? undefined
        : setTimeout(() => setToast({ message: '', shown: 0 }), TOAST_MS)
    return () => clearTimeout(id)
  }, [toast])
  const show = (message: string) =>
    setToast(t => ({ message, shown: t.shown + 1 }))
  return [toast.message, show] as const
}
