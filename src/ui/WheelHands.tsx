import { useId } from 'react'

import { sliderFor, snapToStep } from './controls'
import { useControlsApi } from './ControlsContext'
import { hueColour, wrapPi } from './hueKey'
import { PlotHandle } from './PlotHandle'
import { pointerIn } from './svgPointer'
import own from './WheelHands.module.css'

import type { ControlKey } from '../core/controls'

const DEG = Math.PI / 180
const SPOKES = 36
const ACCEPT_AT = 0.62
const NUDGE_DEG = 2
// Closer in than this a press has no steady angle.
const HUB = 0.14

const wrapped = (deg: number) => ((deg % 360) + 360) % 360

interface Disk {
  cx: number
  cy: number
  radius: number
}

const at = ({ cx, cy, radius }: Disk, deg: number, share: number) => ({
  x: cx + radius * share * Math.cos(deg * DEG),
  y: cy - radius * share * Math.sin(deg * DEG),
})

// The wheel's own colours, drawn under a HueWheel so the slice shows which hues
// it takes. They fade to nothing at the middle, where there is no hue.
export function WheelColours(disk: Disk) {
  const fade = useId()
  const { cx, cy, radius } = disk
  const point = (deg: number) => {
    const p = at(disk, deg, 1)
    return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  }
  return (
    <>
      <defs>
        <radialGradient id={fade}>
          <stop offset="0" stopColor="#000" />
          <stop offset="1" stopColor="#fff" />
        </radialGradient>
        <mask id={`${fade}-mask`}>
          <circle cx={cx} cy={cy} r={radius} fill={`url(#${fade})`} />
        </mask>
      </defs>
      <g mask={`url(#${fade}-mask)`} className={own.colours}>
        {Array.from({ length: SPOKES }, (_, i) => {
          const from = (i * 360) / SPOKES
          const to = from + 360 / SPOKES
          return (
            <path
              key={from}
              d={`M${cx} ${cy} L${point(from)} A${radius} ${radius} 0 0 0 ${point(to + 0.5)} Z`}
              fill={hueColour((from + to) / 2)}
            />
          )
        })}
      </g>
    </>
  )
}

// The hands on a hue keyer's wheel. A press anywhere on the disk turns the key
// to that hue, and the knob inside the edge opens and closes the slice.
export function WheelHands({
  hue,
  accept,
  hueKey,
  acceptKey,
  onGrab,
  ...disk
}: Disk & {
  hue: number
  accept: number
  hueKey: ControlKey
  acceptKey: ControlKey
  // Called as a hand lands, before the control moves.
  onGrab?: () => void
}) {
  const { beginHand, writeControl } = useControlsApi()
  const { cx, cy, radius } = disk
  const grab = () => {
    beginHand()
    onGrab?.()
  }
  const set = (key: ControlKey, value: number) =>
    writeControl(key, snapToStep(sliderFor(key), value))
  const degOf = (p: { x: number; y: number }) =>
    Math.atan2(cy - p.y, p.x - cx) / DEG
  const turnTo = (p: { x: number; y: number }) => {
    if (Math.hypot(p.x - cx, p.y - cy) >= radius * HUB)
      set(hueKey, wrapped(degOf(p)))
  }
  const openTo = (deg: number) =>
    set(acceptKey, Math.min(Math.max(deg, 0), 180))
  return (
    <>
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        className={own.disk}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          grab()
          turnTo(pointerIn(e))
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            turnTo(pointerIn(e))
        }}
      />
      <PlotHandle
        {...at(disk, hue, 1)}
        axis="turn"
        label="key hue"
        reading={`${Math.round(hue)}°`}
        value={hue}
        range={{ min: 0, max: 360 }}
        onGrab={grab}
        onMove={turnTo}
        onNudge={(dx, dy) => set(hueKey, wrapped(hue + (dx + dy) * NUDGE_DEG))}
      />
      <PlotHandle
        {...at(disk, hue + accept, ACCEPT_AT)}
        axis="turn"
        label="acceptance"
        reading={`±${Math.round(accept)}°`}
        value={accept}
        range={{ min: 0, max: 180 }}
        onGrab={grab}
        onMove={p => openTo(Math.abs(wrapPi((degOf(p) - hue) * DEG) / DEG))}
        onNudge={(dx, dy) => openTo(accept + (dx + dy) * NUDGE_DEG)}
      />
    </>
  )
}
