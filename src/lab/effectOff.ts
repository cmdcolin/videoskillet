import { useEffect, useRef } from 'react'

import type { Engine } from '../core/gpu/pipeline'
import type { Bay } from './story'
import type { RefObject } from 'react'

// The engine's stab gate shows a stock board on every frame its pulse is not
// open. At one pulse of no length in eleven days it shows stock from the second
// frame on. The board and the bay underneath keep what the reader set, so the
// address, a shared link and the app still get the effect.
const STOCK = { hz: 1e-6, ms: 0 }
const AS_SET = { hz: 0, ms: 0 }

// A press on a button writes the board a render after the finger lifts.
const HAND_MS = 400

// Shows the plain picture while `off`, until a hand on `area` changes a control.
// A move or a beat that plays by itself writes the board as well, and leaves
// the effect off.
export function useEffectOff({
  engine,
  bay,
  area,
  off,
  onTouched,
}: {
  engine: Engine | null
  bay: Bay
  area: RefObject<HTMLElement | null>
  off: boolean
  onTouched: () => void
}) {
  const touched = useRef(onTouched)
  useEffect(() => {
    touched.current = onTouched
  })

  useEffect(() => {
    if (engine === null || !off) return undefined
    engine.setStab(STOCK)
    return () => engine.setStab(AS_SET)
  }, [engine, off])

  useEffect(() => {
    const el = area.current
    if (engine === null || !off || el === null) return undefined
    let down = false
    let last = -Infinity
    const hand = (e: Event) => {
      // On a touch screen the button itself stands on the picture.
      if (e.target instanceof Element && e.target.closest('[data-effect-off]'))
        return
      last = performance.now()
      if (e.type === 'pointerdown') down = true
    }
    const lifted = () => {
      if (down) last = performance.now()
      down = false
    }
    // A touch that became a scroll was no hand on a control.
    const scrolled = () => {
      down = false
      last = -Infinity
    }
    const wrote = () => {
      if (down || performance.now() - last < HAND_MS) touched.current()
    }
    const heard = ['pointerdown', 'click', 'input', 'keydown'] as const
    for (const name of heard) el.addEventListener(name, hand, true)
    window.addEventListener('pointerup', lifted, true)
    window.addEventListener('pointercancel', scrolled, true)
    const offControls = engine.subscribeControls(wrote)
    const offBay = bay.subscribe(wrote)
    return () => {
      for (const name of heard) el.removeEventListener(name, hand, true)
      window.removeEventListener('pointerup', lifted, true)
      window.removeEventListener('pointercancel', scrolled, true)
      offControls()
      offBay()
    }
  }, [engine, bay, area, off])
}
