import { sliderFor, snapToStep } from './controls'
import { useControlReading, useControlsApi } from './ControlsContext'
import { Label } from './DiagramParts'
import { PlotHandle } from './PlotHandle'
import own from './PlotHandle.module.css'
import { pointerIn } from './svgPointer'

import type { ControlKey } from '../core/controls'

const TRACK = 6
const REACH = 18

// A horizontal tuning rail drawn into a Diagram that writes `control`. `held`
// shades the range the receiver can lock to. The arrow keys move the value along
// the rail and never past its ends, and a value the rows set beyond an end stays
// put until it is moved back. The reading sits under the rail, clear of the
// plot's axis labels above it, or, given `readingWidth`, on the rail's own line
// in that much room before the track.
export function TuningRail({
  left: from,
  right,
  y,
  range,
  held,
  control,
  label,
  reading,
  nudge,
  readingWidth,
}: {
  left: number
  right: number
  y: number
  range: { lo: number; hi: number }
  held?: readonly [number, number]
  control: ControlKey
  label: string
  reading: string
  nudge: number
  readingWidth?: number
}) {
  const left = from + (readingWidth ?? 0)
  const { beginHand, writeControl } = useControlsApi()
  const value = useControlReading(c => c[control])
  const onSet = (v: number) =>
    writeControl(control, snapToStep(sliderFor(control), v))
  const ends = {
    min: Math.min(value, range.lo),
    max: Math.max(value, range.hi),
  }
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
          beginHand()
          onSet(fromX(pointerIn(e).x))
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            onSet(fromX(pointerIn(e).x))
        }}
      />
      {readingWidth === undefined ? (
        <Label x={(left + right) / 2} y={y + 18} anchor="middle">
          {reading}
        </Label>
      ) : (
        <Label x={from} y={y + 3}>
          {reading}
        </Label>
      )}
      <PlotHandle
        x={x(value)}
        y={y}
        label={label}
        reading={reading}
        readout={false}
        value={value}
        range={ends}
        axis="x"
        onGrab={beginHand}
        onMove={at => onSet(fromX(at.x))}
        onNudge={dx =>
          onSet(Math.min(Math.max(value + dx * nudge, ends.min), ends.max))
        }
      />
    </>
  )
}
