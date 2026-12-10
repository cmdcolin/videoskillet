import type { PointerEvent } from 'react'

export const pointerIn = (e: PointerEvent<SVGElement>) => {
  const to = e.currentTarget.ownerSVGElement!.getScreenCTM()!.inverse()
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(to)
  return { x: pt.x, y: pt.y }
}
