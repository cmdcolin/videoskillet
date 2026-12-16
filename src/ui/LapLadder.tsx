import styles from './Diagram.module.css'
import { Label } from './DiagramParts'
import own from './LapLadder.module.css'

const LAPS = 10
const TOP_GAIN = 3
const WIDTH = 300
const PLOT = { left: 26, right: 292, top: 16, bottom: 84 }
const HEIGHT = 112
const PITCH = (PLOT.right - PLOT.left) / LAPS
const BAR = PITCH - 6

const plotY = (g: number) =>
  PLOT.bottom -
  ((PLOT.bottom - PLOT.top) * Math.min(Math.max(g, 0), TOP_GAIN)) / TOP_GAIN

const verdict = (trip: number, what: string) =>
  trip < 0.98
    ? `under unity: each lap is fainter than the one before`
    : trip <= 1.02
      ? `at unity: the ${what} holds where it is`
      : trip < 1.25
        ? `over unity: the ${what} builds lap after lap`
        : `far over unity: the ${what} runs into the rails`

export function LapLadder({
  tBar,
  gain,
  what,
}: {
  tBar: number
  gain: number
  what: string
}) {
  const trip = tBar * Math.abs(gain)
  const laps = Array.from({ length: LAPS }, (_, i) => trip ** (i + 1))
  return (
    <svg
      className={styles.diagram}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`${what} after each lap: round trip ${trip.toFixed(2)} times`}
    >
      <Label x={PLOT.left} y={PLOT.top - 7}>
        {`${what} after each lap`}
      </Label>
      <line
        x1={PLOT.left}
        x2={PLOT.right}
        y1={plotY(TOP_GAIN)}
        y2={plotY(TOP_GAIN)}
        className={styles.grid}
      />
      <Label x={PLOT.right} y={PLOT.top - 7} anchor="end">
        rails
      </Label>
      {laps.map((g, i) => (
        <rect
          key={i}
          x={PLOT.left + i * PITCH + 3}
          y={plotY(g)}
          width={BAR}
          height={PLOT.bottom - plotY(g)}
          className={
            g >= TOP_GAIN ? own.railed : g > 1.02 ? own.building : own.lap
          }
        />
      ))}
      <line
        x1={PLOT.left}
        x2={PLOT.right}
        y1={plotY(1)}
        y2={plotY(1)}
        className={styles.unity}
      />
      {[0, 1, TOP_GAIN].map(g => (
        <Label key={g} x={PLOT.left - 4} y={plotY(g) + 3} anchor="end">
          {g === 0 ? '0' : `${g}×`}
        </Label>
      ))}
      <Label x={PLOT.left} y={PLOT.bottom + 12}>
        {`round trip ${trip.toFixed(2)}× = feedback ${tBar.toFixed(2)} × gain ${gain.toFixed(2)}`}
      </Label>
      <Label x={PLOT.left} y={PLOT.bottom + 24}>
        {verdict(trip, what)}
      </Label>
    </svg>
  )
}
