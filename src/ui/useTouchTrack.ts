import { useRef } from 'react'

import type { PointerEvent } from 'react'

const SIDEWAYS_SLOP = 6

export function trackFraction(
  x: number,
  left: number,
  width: number,
  thumb: number,
) {
  const span = width - thumb
  return span > 0 ? Math.min(1, Math.max(0, (x - left - thumb / 2) / span)) : 0
}

export function movedSideways(dx: number, dy: number) {
  return Math.abs(dx) >= SIDEWAYS_SLOP && Math.abs(dx) > Math.abs(dy)
}

type Press = { id: number; x: number; y: number; engaged: boolean }

export function useTouchTrack(options: {
  disabled?: boolean
  onBegin?: () => void
  onFraction: (fraction: number) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const press = useRef<Press | null>(null)

  const follow = (clientX: number) => {
    const el = input.current
    if (el !== null) {
      const rect = el.getBoundingClientRect()
      const thumb =
        Number.parseFloat(
          getComputedStyle(el).getPropertyValue('--thumb-size'),
        ) || 0
      options.onFraction(trackFraction(clientX, rect.left, rect.width, thumb))
    }
  }

  const engage = (e: PointerEvent<HTMLElement>, held: Press) => {
    held.engaged = true
    options.onBegin?.()
    e.currentTarget.setPointerCapture(e.pointerId)
    input.current?.focus({ preventScroll: true })
    follow(e.clientX)
  }

  const release = () => {
    press.current = null
  }

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (options.disabled !== true && e.isPrimary) {
        const held = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          engaged: false,
        }
        press.current = held
        if (e.pointerType !== 'touch') engage(e, held)
      }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const held = press.current
      if (held !== null && held.id === e.pointerId) {
        if (held.engaged) follow(e.clientX)
        else if (movedSideways(e.clientX - held.x, e.clientY - held.y))
          engage(e, held)
      }
    },
    onPointerUp: release,
    onPointerCancel: release,
  }

  return { input, handlers }
}
