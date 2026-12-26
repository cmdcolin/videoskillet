import { useControlsApi } from './ControlsContext'
import { useReadings } from './diagram'
import styles from './Diagram.module.css'
import { Diagram, Label, Wire } from './DiagramParts'
import { PlotHandle } from './PlotHandle'

const KEYS = [
  'bKey',
  'bKeySource',
  'bKeyDelayUs',
  'bKeyFill',
  'bKeyEdge',
] as const

const LEFT = -180
const WIDTH = 172
const HEIGHT = 142
const H = 18
const TOP_Y = 40
const BOT_Y = 100
const TRUNK_X = 192
const DELAY = { x: 200, w: 36 }
const KEYER = { x: 242, w: 42 }
const MIX = { x: 276, w: 70 }
const FILL = { x: 296, w: 54 }
const GATE_X = 288
const LATE_MAX_US = 4
const LATE_STEP_US = 0.1

const FILL_NAMES = ['backdrop', 'matte', 'store', 'freeze']
const EDGE_NAMES = ['', 'border', 'drop shadow', 'extrude']

const box = (x: number, w: number, y: number, lit: boolean) => (
  <rect
    x={x}
    y={y - H / 2}
    width={w}
    height={H}
    rx={3}
    className={lit ? styles.boxOn : styles.box}
  />
)

const up = (x: number) => `M${x} ${BOT_Y - H / 2} V${TOP_Y + H / 2}`

// The chroma keyer's wiring. The lab draws its colour wheel separately.
export function ChromaKeyBends() {
  const r = useReadings(KEYS)
  const v = r.value
  const { beginHand, writeControl } = useControlsApi()
  const key = v('bKey')
  const on = key !== 0
  const external = v('bKeySource') > 0.5
  const delay = v('bKeyDelayUs')
  const late = delay !== 0
  const setDelay = (us: number) =>
    writeControl(
      'bKeyDelayUs',
      Math.round(
        Math.min(Math.max(us, -LATE_MAX_US), LATE_MAX_US) / LATE_STEP_US,
      ) * LATE_STEP_US,
    )
  const fill = Math.round(v('bKeyFill'))
  const edge = Math.round(v('bKeyEdge'))
  const keyLook = on ? 'on' : 'dash'

  return (
    <Diagram left={LEFT} width={WIDTH} height={HEIGHT} label="chroma keyer">
      {arrow => (
        <>
          <Label x={TRUNK_X - 6} y={TOP_Y - 14}>
            B
          </Label>
          <Wire
            arrow={arrow}
            d={`M${TRUNK_X} ${TOP_Y - 10} V${TOP_Y} H${MIX.x}`}
          />
          <Wire
            arrow={arrow}
            d={`M${TRUNK_X} ${TOP_Y} V${BOT_Y} H${DELAY.x}`}
            look={keyLook}
          />
          {box(DELAY.x, DELAY.w, BOT_Y, on && late)}
          <Label
            x={DELAY.x + DELAY.w / 2}
            y={BOT_Y + 3}
            anchor="middle"
            on={on && late}
          >
            delay
          </Label>
          <Wire
            arrow={arrow}
            d={`M${DELAY.x + DELAY.w} ${BOT_Y} H${KEYER.x}`}
            look={keyLook}
          />
          {box(KEYER.x, KEYER.w, BOT_Y, on)}
          {key < 0 && (
            <circle
              cx={KEYER.x + KEYER.w - 1}
              cy={BOT_Y - H / 2 + 1}
              r={3.5}
              className={styles.lampOn}
            >
              <title>inverted</title>
            </circle>
          )}
          <Label
            x={KEYER.x + KEYER.w / 2}
            y={BOT_Y + 3}
            anchor="middle"
            on={on}
          >
            {external ? 'alpha' : 'keyer'}
          </Label>
          <Wire
            arrow={arrow}
            d={`M${KEYER.x + KEYER.w} ${BOT_Y} H${GATE_X} V${TOP_Y + H / 2}`}
            look={keyLook}
          />
          {box(MIX.x, MIX.w, TOP_Y, true)}
          <Label x={MIX.x + MIX.w / 2} y={TOP_Y + 3} anchor="middle" on>
            A/B mix
          </Label>
          <Wire arrow={arrow} d={up(FILL.x + FILL.w / 2)} look={keyLook} />
          {box(FILL.x, FILL.w, BOT_Y, on)}
          <Label x={FILL.x + FILL.w / 2} y={BOT_Y + 3} anchor="middle" on={on}>
            fill
          </Label>
          {on && (
            <Label x={FILL.x + FILL.w} y={BOT_Y + 24} anchor="end" on>
              {edge > 0
                ? `${FILL_NAMES[fill]!} + ${EDGE_NAMES[edge]!}`
                : FILL_NAMES[fill]!}
            </Label>
          )}
          <Wire
            arrow={arrow}
            d={`M${MIX.x + MIX.w / 2} ${TOP_Y - H / 2} V${TOP_Y - 22}`}
          />
          <PlotHandle
            x={DELAY.x + DELAY.w / 2 + (delay / LATE_MAX_US) * (DELAY.w / 2)}
            y={BOT_Y + H / 2}
            axis="x"
            label="key delay"
            reading={`${delay.toFixed(1)} µs`}
            value={delay}
            range={{ min: -LATE_MAX_US, max: LATE_MAX_US }}
            onGrab={beginHand}
            onMove={at =>
              setDelay(
                ((at.x - DELAY.x - DELAY.w / 2) / (DELAY.w / 2)) * LATE_MAX_US,
              )
            }
            onNudge={dx => setDelay(delay + dx * LATE_STEP_US)}
            readout={false}
          />
          {late && (
            <Label x={DELAY.x + DELAY.w / 2} y={BOT_Y + 24} anchor="middle" on>
              {`${delay.toFixed(1)} µs`}
            </Label>
          )}
          <Label x={MIX.x + MIX.w / 2} y={TOP_Y - 26} anchor="middle">
            to the set
          </Label>
        </>
      )}
    </Diagram>
  )
}
