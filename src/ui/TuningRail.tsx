import styles from './Diagram.module.css'
import { Label } from './DiagramParts'
import { PlotHandle } from './PlotHandle'
import own from './TracePlot.module.css'

const BAND = 7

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
  return (
    <>
      {held && (
        <rect
          x={x(held[0])}
          y={y - BAND / 2}
          width={x(held[1]) - x(held[0])}
          height={BAND}
          className={own.band}
        />
      )}
      <line x1={left} x2={right} y1={y} y2={y} className={styles.grid} />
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
        onGrab={onGrab}
        onMove={at =>
          onSet(
            clamp(
              range.lo +
                ((range.hi - range.lo) * (at.x - left)) / (right - left),
            ),
          )
        }
        onNudge={(dx, dy) => onSet(value + (dx + dy) * nudge)}
      />
    </>
  )
}
