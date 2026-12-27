import { use, useEffect, useEffectEvent } from 'react'
import { flushSync } from 'react-dom'

import { DrumsContext } from './drumMachine'

// Calls `kicked` on each kick of the lab's sound while `on`, with the picture
// punching in. What it sets is on the board before the kick's frame is drawn.
export function useKicked(on: boolean, kicked: () => void) {
  const drums = use(DrumsContext)
  const heard = useEffectEvent(() => flushSync(kicked))
  const listen = useEffectEvent(() => drums?.onKick(() => heard()))
  useEffect(() => (on ? listen() : undefined), [on])
}
