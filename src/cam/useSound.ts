import { useState } from 'react'

import { MIC_ENDED } from './failure'
import { useOnReturn } from './useReplay'

import type { Failure } from './failure'

// Whether the room's sound drives the set, which asks for the microphone. A
// microphone that stops by itself, as one does for a phone call, turns the
// switch off and says so.
export function useSound(
  hear: (on: boolean, onEnded: () => void) => Promise<unknown>,
  resume: () => void,
  onError: (failure: Failure | null) => void,
) {
  const [on, setOn] = useState(false)
  const toggle = () => {
    onError(null)
    const next = !on
    hear(next, () => {
      setOn(false)
      onError({ during: 'sound', error: MIC_ENDED })
    }).then(
      () => setOn(next),
      (e: unknown) => onError({ during: 'sound', error: e }),
    )
  }
  useOnReturn(() => {
    if (on) resume()
    return undefined
  })
  return { on, toggle }
}
