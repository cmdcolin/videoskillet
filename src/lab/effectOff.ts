import { useEffect, useRef } from 'react'

import { REST_MS } from './usePress'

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

// What a hand changes a setting with. Every pad, knob and drawing takes focus.
const CONTROLS = 'button, input, select, textarea, [tabindex]'

const controlIn = (area: HTMLElement, target: EventTarget | null) => {
  const control = target instanceof Element ? target.closest(CONTROLS) : null
  return control !== null && area.contains(control) ? control : null
}

// Shows the plain picture while `off`, until a hand on `area` changes a control.
// A cycle, a recorded move or a beat writes the board on every frame, so a write
// counts as the hand's only while the hand is on a control. A touch counts once
// it has rested as long as a pad waits before it plays, or has lifted, because
// until then it may be the start of a scroll.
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
    // Until when a touch may turn into a scroll, and whether the board was
    // written while it might.
    let unsure = -Infinity
    let early = false
    const hand = (e: Event) => {
      const control = controlIn(el, e.target)
      // On a touch screen the button itself stands on the picture, and More
      // controls stands among them everywhere.
      if (control === null || control.hasAttribute('data-effect-off')) return
      if (e instanceof KeyboardEvent && e.key === 'Tab') return
      last = performance.now()
      if (e.type !== 'pointerdown') return
      down = true
      early = false
      if (e instanceof PointerEvent && e.pointerType === 'touch')
        unsure = last + REST_MS
    }
    const lifted = () => {
      if (down) {
        last = performance.now()
        if (early) touched.current()
      }
      down = false
      unsure = -Infinity
    }
    // A touch that became a scroll was no hand on a control.
    const scrolled = () => {
      down = false
      last = -Infinity
      unsure = -Infinity
    }
    const wrote = () => {
      const now = performance.now()
      if (down && now < unsure) early = true
      else if (down || now - last < HAND_MS) touched.current()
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
