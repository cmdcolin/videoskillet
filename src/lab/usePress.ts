import { useEffect, useRef } from 'react'

import type { PointerEvent } from 'react'

// A touch that has stayed put this long has come to play and not to scroll.
export const REST_MS = 100

export interface PressAt {
  id: number
  clientX: number
  clientY: number
  shiftKey: boolean
  timeStamp: number
}

export interface PressSteps<E> {
  down: (at: PressAt, el: E) => void
  move: (at: PressAt, el: E) => void
  up?: (at: PressAt, el: E) => void
  cancel?: (at: PressAt, el: E) => void
  // Whether more than one finger plays at once. Otherwise the first finger
  // down has the surface until it lifts.
  many?: boolean
}

type At = Pick<PressAt, 'clientX' | 'clientY' | 'timeStamp'>

// A quick move that is mostly up or down.
export const isSwipe = (from: At, to: At) =>
  to.timeStamp - from.timeStamp < REST_MS &&
  Math.abs(to.clientY - from.clientY) > Math.abs(to.clientX - from.clientX)

// Whether a finger moving by `dy` would scroll what `el` sits in.
const scrolls = (el: Element, dy: number) => {
  const s = el.closest(':fullscreen') ?? document.scrollingElement
  if (s === null) return false
  return dy > 0
    ? s.scrollTop > 0
    : s.scrollTop + s.clientHeight < s.scrollHeight - 1
}

const handOf = (e: PointerEvent): PressAt => ({
  id: e.pointerId,
  clientX: e.clientX,
  clientY: e.clientY,
  shiftKey: e.shiftKey,
  timeStamp: e.timeStamp,
})

interface Waiting {
  from: PressAt
  last: PressAt
  timer: ReturnType<typeof setTimeout>
}

// A surface a hand drags both ways, on a page that scrolls. A mouse or a pen
// takes it at once, and so does a finger on a `data-grip` inside it. Any other
// touch waits: a quick swipe up or down scrolls the page and never reaches the
// surface, and a finger that rests, moves sideways or taps takes it. The
// surface needs `touch-action: pan-y`, and its grip `touch-action: none`.
export function usePress<E extends HTMLElement | SVGElement>(
  steps: PressSteps<E>,
) {
  const ref = useRef<E>(null)
  const live = useRef(steps)
  const waiting = useRef<Waiting | null>(null)
  const held = useRef(new Set<number>())
  useEffect(() => {
    live.current = steps
  })

  const stopWaiting = () => {
    const was = waiting.current
    if (was !== null) clearTimeout(was.timer)
    waiting.current = null
    return was
  }

  const take = (at: PressAt) => {
    held.current.add(at.id)
    if (ref.current !== null) live.current.down(at, ref.current)
  }

  const takeWaiting = () => {
    const was = stopWaiting()
    if (was === null) return
    take(was.from)
    if (was.last !== was.from && ref.current !== null)
      live.current.move(was.last, ref.current)
  }

  // The browser settles whether a touch scrolls on its first touchmove, so the
  // choice is made there, in a listener that may cancel it.
  const touchMoved = useRef<(e: TouchEvent) => void>(() => {})
  useEffect(() => {
    touchMoved.current = e => {
      const was = waiting.current
      const touch = e.targetTouches[0]
      if (was !== null && touch !== undefined) {
        const to = {
          clientX: touch.clientX,
          clientY: touch.clientY,
          timeStamp: e.timeStamp,
        }
        if (
          isSwipe(was.from, to) &&
          ref.current !== null &&
          scrolls(ref.current, to.clientY - was.from.clientY)
        ) {
          stopWaiting()
          return
        }
        takeWaiting()
      }
      if (held.current.size > 0 && e.cancelable) e.preventDefault()
    }
  })
  useEffect(() => {
    const el: HTMLElement | SVGElement | null = ref.current
    if (el === null) return undefined
    const moved = (e: Event) => {
      if (e instanceof TouchEvent) touchMoved.current(e)
    }
    el.addEventListener('touchmove', moved, { passive: false })
    return () => {
      el.removeEventListener('touchmove', moved)
      if (waiting.current !== null) clearTimeout(waiting.current.timer)
      waiting.current = null
    }
  }, [])

  const handlers = {
    onPointerDown: (e: PointerEvent<E>) => {
      if (e.button !== 0) return
      const at = handOf(e)
      if (live.current.many === true) takeWaiting()
      else if (held.current.size > 0 || waiting.current !== null) return
      const gripped =
        e.target instanceof Element && e.target.closest('[data-grip]') !== null
      if (e.pointerType !== 'touch' || gripped || held.current.size > 0) {
        e.currentTarget.setPointerCapture(e.pointerId)
        take(at)
        return
      }
      waiting.current = {
        from: at,
        last: at,
        timer: setTimeout(takeWaiting, REST_MS),
      }
    },
    onPointerMove: (e: PointerEvent<E>) => {
      const at = handOf(e)
      if (held.current.has(at.id)) live.current.move(at, e.currentTarget)
      else if (waiting.current?.from.id === at.id) waiting.current.last = at
    },
    onPointerUp: (e: PointerEvent<E>) => {
      const at = handOf(e)
      if (waiting.current?.from.id === at.id) takeWaiting()
      if (held.current.delete(at.id)) live.current.up?.(at, e.currentTarget)
    },
    onPointerCancel: (e: PointerEvent<E>) => {
      const at = handOf(e)
      if (waiting.current?.from.id === at.id) stopWaiting()
      if (held.current.delete(at.id)) live.current.cancel?.(at, e.currentTarget)
    },
  }

  return { ref, handlers }
}
