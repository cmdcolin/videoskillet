import { use, useEffect, useEffectEvent } from 'react'
import { flushSync } from 'react-dom'

import { useCycling } from './cycling'
import { DrumsContext } from './drumMachine'

import type { Voice } from '../core/signal/songscore'

// How long a preset stays with no beat to follow.
export const STAY_MS = 6000

// Goes from preset to preset by itself. A loop or a song with a score changes it
// on the downbeat of every second bar, on the frame that shows the beat. Any
// other sound, and silence, changes it by the clock.
export function usePresetCycle(onNext: () => void) {
  const [cycling, setCycling] = useCycling('presets')
  const drums = use(DrumsContext)
  const next = useEffectEvent(onNext)
  const listen = useEffectEvent((hear: (voice: Voice) => void) =>
    drums?.onBeat(hear),
  )
  useEffect(() => {
    if (!cycling) return undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    // Each beat puts the clock back, so it runs out only once they stop.
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        next()
        wait()
      }, STAY_MS)
    }
    wait()
    const stop = listen(voice => {
      if (voice === 'phrase') flushSync(() => next())
      wait()
    })
    return () => {
      clearTimeout(timer)
      stop?.()
    }
  }, [cycling])
  return {
    cycling,
    toggle: () => setCycling(on => !on),
    // For a preset the reader picks, which stays.
    stop: () => setCycling(false),
  }
}
