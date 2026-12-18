import { useControlsApi, useControlValue } from './ControlsContext'
import styles from './Diagram.module.css'
import { Diagram, Label, Wire } from './DiagramParts'
import { PlotHandle } from './PlotHandle'

const WIDTH = 340
const HEIGHT = 120

const SET = { x: 62, y: 86, w: 24, h: 17 }
const STATION = { x: 22, y: 32 }
const MAST_Y = 32
const RAIL = { left: 106, right: 184, y: 68 }
const KM = { near: 8, far: 80 }
// The distance at which the second transmitter's carrier arrives at the house
// as strong as ours.
const EVEN_KM = 25

const PLOT = { left: 224, right: 336, top: 20, bottom: 88 }
const KHZ = { lo: 0.1, hi: 20 }
const DB = { lo: -50, hi: 25 }
const DB_TICKS = [-40, -20, 0, 20]
const DRIFT = { lo: 0, hi: 8 }
const LINE_HZ = 15734.26
const FRAME_S = 525 / LINE_HZ

// Field strength falls with the square of the distance past the horizon, so
// the carrier against ours, as `rfCochannel` holds it, is (EVEN_KM / d)^2.
const levelAt = (km: number) => (EVEN_KM / km) ** 2
const kmOf = (level: number) => EVEN_KM / Math.sqrt(Math.max(level, 1e-4))

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(Math.max(v, lo), hi)
const logPos = (v: number, lo: number, hi: number) =>
  Math.log(clamp(v, lo, hi) / lo) / Math.log(hi / lo)
const fromLog = (t: number, lo: number, hi: number) =>
  lo * (hi / lo) ** clamp(t, 0, 1)

const railX = (km: number) =>
  RAIL.left + (RAIL.right - RAIL.left) * logPos(km, KM.near, KM.far)
const kmAt = (x: number) =>
  fromLog((x - RAIL.left) / (RAIL.right - RAIL.left), KM.near, KM.far)
const plotX = (khz: number) =>
  PLOT.left + (PLOT.right - PLOT.left) * logPos(khz, KHZ.lo, KHZ.hi)
const khzAt = (x: number) =>
  fromLog((x - PLOT.left) / (PLOT.right - PLOT.left), KHZ.lo, KHZ.hi)
const dbAt = (y: number) =>
  DB.lo + ((PLOT.bottom - y) * (DB.hi - DB.lo)) / (PLOT.bottom - PLOT.top)
const plotY = (db: number) =>
  PLOT.bottom -
  ((PLOT.bottom - PLOT.top) * (clamp(db, DB.lo, DB.hi) - DB.lo)) /
    (DB.hi - DB.lo)

const dbOf = (ratio: number) => 20 * Math.log10(Math.max(ratio, 1e-6))
const signedDb = (db: number) =>
  `${db > 0 ? '+' : db < 0 ? '−' : ''}${Math.abs(Math.round(db))} dB`

// A lattice mast: two legs, cross braces and a lamp at the top.
function Tower({ x, y, look }: { x: number; y: number; look: 'on' | 'alarm' }) {
  const legs = `M${x - 7} ${y + 22} L${x} ${y} L${x + 7} ${y + 22}`
  const braces = `M${x - 4.8} ${y + 15} H${x + 4.8} M${x - 2.6} ${y + 8} H${x + 2.6} M${x - 4.8} ${y + 15} L${x + 2.6} ${y + 8} M${x + 4.8} ${y + 15} L${x - 2.6} ${y + 8}`
  return (
    <>
      <path
        d={legs}
        className={look === 'on' ? styles.wireOn : styles.wireAlarm}
      />
      <path d={braces} className={styles.wire} />
      <circle
        cx={x}
        cy={y - 2.5}
        r={1.8}
        className={look === 'on' ? styles.headOn : styles.headAlarm}
      />
    </>
  )
}

// Two transmitters on one channel and the set between them. The second
// transmitter's mast slides along its road, nearer or further, and its
// carrier stands on the plot beside ours at the strength the ears pass and the
// offset that sets the beat. Dragging the carrier up or down moves the
// second tower nearer or further, and the bar under the plot is the span its
// oscillator wanders over. `passed` is what the ears make of the two towers,
// the second's gain over ours.
export function CochannelBends({ passed }: { passed: number }) {
  const { beginHand, writeControl } = useControlsApi()
  const level = useControlValue('rfCochannel')
  const khz = useControlValue('rfCochannelKHz')
  const drift = useControlValue('rfCochannelDriftKHz')
  const km = clamp(kmOf(level), KM.near, KM.far)
  const received = level * passed
  const db = dbOf(received)
  // Near a whole number of cycles a line the beat repeats down the picture
  // with a tilt, so the stripes counted are those of the remainder.
  const cycles = Math.round((khz * 1000) / LINE_HZ)
  const bars = Math.abs(khz * 1000 - cycles * LINE_HZ) * FRAME_S
  const loud = received >= 0.05
  const towerX = railX(km)
  const spikeX = plotX(khz)
  const spikeY = plotY(db)
  const setTop = SET.y
  const setMid = SET.x + SET.w / 2

  const moveTower = (next: number) =>
    writeControl(
      'rfCochannel',
      Number(levelAt(clamp(next, KM.near, KM.far)).toFixed(4)),
    )
  // The strength at the set is the tower's level through the ears, so a
  // carrier dragged up brings its tower nearer.
  const moveReceived = (next: number) => moveTower(kmOf(next / passed))
  const moveDrift = (next: number) =>
    writeControl(
      'rfCochannelDriftKHz',
      Number(clamp(next, DRIFT.lo, DRIFT.hi).toFixed(1)),
    )
  const driftLoX = plotX(khz - drift)
  const driftHiX = plotX(khz + drift)
  const moveOffset = (next: number) =>
    writeControl(
      'rfCochannelKHz',
      Number(clamp(next, KHZ.lo, KHZ.hi).toFixed(2)),
    )

  const pirateAnchor =
    towerX < RAIL.left + 20
      ? 'start'
      : towerX > RAIL.right - 20
        ? 'end'
        : 'middle'

  return (
    <Diagram
      width={WIDTH}
      height={HEIGHT}
      label="two transmitters on one channel"
    >
      {arrow => (
        <>
          <Label x={STATION.x} y={STATION.y - 10} anchor="middle">
            station
          </Label>
          <Tower x={STATION.x} y={STATION.y} look="on" />
          <Wire
            arrow={arrow}
            d={`M${STATION.x} ${STATION.y + 24} L${setMid - 4} ${setTop - 2}`}
            look="on"
          />

          <Label
            x={
              pirateAnchor === 'start'
                ? towerX - 8
                : pirateAnchor === 'end'
                  ? towerX + 8
                  : towerX
            }
            y={MAST_Y - 10}
            anchor={pirateAnchor}
          >
            {`pirate · ${Math.round(km)} km`}
          </Label>
          <line
            x1={RAIL.left}
            x2={RAIL.right}
            y1={RAIL.y}
            y2={RAIL.y}
            className={styles.grid}
          />
          <Label x={RAIL.left} y={RAIL.y + 13}>
            {`${KM.near} km`}
          </Label>
          <Label x={RAIL.right} y={RAIL.y + 13} anchor="end">
            {`${KM.far} km`}
          </Label>
          <Tower x={towerX} y={MAST_Y} look="alarm" />
          <Wire
            arrow={arrow}
            d={`M${towerX} ${MAST_Y + 24} L${setMid + 4} ${setTop - 2}`}
            look={received < 0.01 ? 'dash' : loud ? 'alarm' : 'plain'}
          />

          <rect
            x={SET.x}
            y={SET.y}
            width={SET.w}
            height={SET.h}
            rx={2}
            className={styles.boxOn}
          />
          <Label x={setMid} y={SET.y + SET.h + 11} anchor="middle">
            set
          </Label>

          <Label x={PLOT.left} y={PLOT.top - 8}>
            carriers at the set
          </Label>
          {DB_TICKS.map(t => (
            <line
              key={t}
              x1={PLOT.left}
              x2={PLOT.right}
              y1={plotY(t)}
              y2={plotY(t)}
              className={t === 0 ? styles.unity : styles.grid}
            />
          ))}
          {DB_TICKS.map(t => (
            <Label key={t} x={PLOT.left - 3} y={plotY(t) + 3} anchor="end">
              {t === 0 ? 'ours' : signedDb(t)}
            </Label>
          ))}
          <Label x={PLOT.left} y={PLOT.bottom + 11}>
            {`${KHZ.lo} kHz`}
          </Label>
          <Label x={PLOT.right} y={PLOT.bottom + 11} anchor="end">
            {`${KHZ.hi}`}
          </Label>
          {drift > 0 ? (
            <line
              x1={driftLoX}
              x2={driftHiX}
              y1={PLOT.bottom}
              y2={PLOT.bottom}
              className={loud ? styles.curveAlarm : styles.curve}
            />
          ) : null}
          <line
            x1={spikeX}
            x2={spikeX}
            y1={PLOT.bottom}
            y2={spikeY}
            className={loud ? styles.curveAlarm : styles.curve}
          />
          <Label
            x={spikeX > PLOT.right - 40 ? spikeX - 13 : spikeX + 13}
            y={spikeY + 3}
            anchor={spikeX > PLOT.right - 40 ? 'end' : 'start'}
          >
            {signedDb(db)}
          </Label>
          <Label x={PLOT.left} y={PLOT.bottom + 24}>
            {`${khz.toFixed(2)}${drift > 0 ? ` ± ${drift.toFixed(1)}` : ''} kHz off · ${Math.round(bars)} ${cycles === 0 ? 'bars' : 'slanted bars'}`}
          </Label>

          <PlotHandle
            x={towerX}
            y={RAIL.y}
            label="pirate transmitter’s distance"
            reading={`${Math.round(km)} km`}
            readout={false}
            value={km}
            range={{ min: KM.near, max: KM.far }}
            axis="x"
            onGrab={beginHand}
            onMove={at => moveTower(kmAt(at.x))}
            onNudge={dx => moveTower(km * 1.15 ** dx)}
          />
          <PlotHandle
            x={driftHiX}
            y={PLOT.bottom}
            label="pirate oscillator’s drift"
            reading={`${drift.toFixed(1)} kHz`}
            readout={false}
            value={drift}
            range={{ min: DRIFT.lo, max: DRIFT.hi }}
            axis="x"
            onGrab={beginHand}
            onMove={at => moveDrift(khzAt(at.x) - khz)}
            onNudge={dx => moveDrift(drift + 0.5 * dx)}
          />
          <PlotHandle
            x={spikeX}
            y={spikeY}
            label="pirate carrier’s offset"
            reading={`${khz.toFixed(2)} kHz, ${signedDb(db)}`}
            readout={false}
            value={khz}
            range={{ min: KHZ.lo, max: KHZ.hi }}
            axis="xy"
            onGrab={beginHand}
            onMove={at => {
              moveOffset(khzAt(at.x))
              moveReceived(10 ** (dbAt(at.y) / 20))
            }}
            onNudge={(dx, dy) => {
              if (dx !== 0) moveOffset(khz * 1.1 ** dx)
              if (dy !== 0) moveReceived(received * 10 ** (dy / 10))
            }}
          />
        </>
      )}
    </Diagram>
  )
}
