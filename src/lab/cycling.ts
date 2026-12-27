import { useEffect, useEffectEvent, useRef } from 'react'

import { useMediaQuery } from '../ui/LabDiagram'
import { asRoutings } from './cycle'
import { useLoopState } from './gestureLoop'
import { flagCodec, keepParamAs, readParamAs } from './hashParams'
import { useHashState } from './useHashState'

import type { Axles } from './cycle'
import type { GestureLoop } from './gestureLoop'
import type { Codec } from './hashParams'

// Everything on the page that is cycling and turns the picture's own controls.
const going = new Map<GestureLoop, Axles>()

export const cyclesMoving = () =>
  asRoutings(
    [...going].flatMap(([{ ring }, axles]) =>
      ring === null ? [] : [{ ring, axles }],
    ),
  )

const useStill = () => useMediaQuery('(prefers-reduced-motion: reduce)')

// Never sets anything going from an address, and still writes one.
const STILL: Codec<boolean> = { ...flagCodec, read: () => null }

// Whether something that keeps its own time is cycling, kept in the address as
// `useKeptCycle` keeps a pad's.
export function useCycling(name: string) {
  return useHashState(`cycle.${name}`, useStill() ? STILL : flagCodec, false)
}

// Keeps a cycle in the page's address under `cycle.<name>`, so a link to the
// page, or a return to it, sets the control going again. A reader who asks for
// less motion opens such a link with everything still.
export function useKeptCycle(
  loop: GestureLoop,
  name: string,
  start: () => void,
  axles: Axles | undefined,
) {
  const param = `cycle.${name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`
  const still = useStill()
  const cycling = useLoopState(loop) === 'cycling'
  const begin = useEffectEvent(() => {
    if (!still && readParamAs(param, flagCodec, false)) start()
  })
  useEffect(() => begin(), [])
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current) keepParamAs(param, flagCodec, false, cycling)
    opened.current = true
  }, [param, cycling])
  useEffect(() => {
    if (!cycling || axles === undefined) return undefined
    going.set(loop, axles)
    return () => {
      going.delete(loop)
    }
  }, [loop, cycling, axles])
}
