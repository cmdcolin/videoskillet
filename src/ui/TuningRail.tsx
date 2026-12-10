import { Label } from './DiagramParts'
import { PlotHandle } from './PlotHandle'
import own from './PlotHandle.module.css'
import { pointerIn } from './svgPointer'

const TRACK = 6
const REACH = 18

// A horizontal tuning rail drawn into a Diagram. `held` shades the range the
// receiver can lock to.
export function TuningRail({
  left,
  right,
  y,
  range,
  held,
  slider,
  value,
  label,
  reading,
  nudge,
  onGrab,
  onSet,
}: {
  left: number
  right: number
  y: number
  range: { lo: number; hi: number }
  held?: readonly [number, number]
  slider: { min: number; max: number }
  value: number
  label: string
  reading: string
  nudge: number
  onGrab: () => void
  onSet: (value: number) => void
}) {
  const clamp = (v: number) => Math.min(Math.max(v, range.lo), range.hi)
  const x = (v: number) =>
    left + ((right - left) * (clamp(v) - range.lo)) / (range.hi - range.lo)
  const fromX = (px: number) =>
    clamp(range.lo + ((range.hi - range.lo) * (px - left)) / (right - left))
  return (
    <>
      <rect
        x={left}
        y={y - TRACK / 2}
        width={right - left}
        height={TRACK}
        rx={TRACK / 2}
        className={own.track}
      />
      {held && (
        <rect
          x={x(held[0])}
          y={y - TRACK / 2}
          width={x(held[1]) - x(held[0])}
          height={TRACK}
          className={own.trackHeld}
        />
      )}
      <rect
        x={left}
        y={y - REACH / 2}
        width={right - left}
        height={REACH}
        className={own.trackHit}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          onGrab()
          onSet(fromX(pointerIn(e).x))
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            onSet(fromX(pointerIn(e).x))
        }}
      />
      <Label x={(left + right) / 2} y={y - 11} anchor="middle">
        {reading}
      </Label>
      <PlotHandle
        x={x(value)}
        y={y}
        label={label}
        reading={reading}
        value={value}
        range={slider}
        axis="x"
        onGrab={onGrab}
        onMove={at => onSet(fromX(at.x))}
        onNudge={(dx, dy) => onSet(value + (dx + dy) * nudge)}
      />
    </>
  )
}
