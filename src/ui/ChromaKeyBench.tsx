import { additiveKeyerOn } from '../core/controls'
import { sliderFor, snapToStep } from './controls'
import { useControlsApi } from './ControlsContext'
import { useReadings } from './diagram'
import styles from './Diagram.module.css'
import { Diagram, Label, Wire } from './DiagramParts'
import { additiveMatte, mixerSlice, wrapPi } from './hueKey'
import { HueWheel } from './HueWheel'
import { PlotHandle } from './PlotHandle'

import type { ControlKey } from '../core/controls'

const KEYS = [
  'bKey',
  'bKeyAdditive',
  'bKeySource',
  'bKeyHueDeg',
  'bKeyAcceptDeg',
  'bKeyClip',
  'bKeySoft',
  'bKeyLevel',
  'bKeyDelayUs',
  'bKeyFill',
  'bKeyEdge',
] as const

const WIDTH = 352
const HEIGHT = 142
const WHEEL = { cx: 98, cy: 76, radius: 50 }
const RIM = 0.7
const ACCEPT_AT = 0.62
const NUDGE_DEG = 2
const DEG = Math.PI / 180
const H = 18
const TOP_Y = 40
const BOT_Y = 100
const TRUNK_X = 192
const DELAY = { x: 200, w: 36 }
const KEYER = { x: 242, w: 42 }
const MIX = { x: 276, w: 70 }
const FILL = { x: 296, w: 54 }
const GATE_X = 288

const FILL_NAMES = ['backdrop', 'matte', 'store', 'freeze']
const EDGE_NAMES = ['', 'border', 'drop shadow', 'extrude']

const degOf = (cx: number, cy: number, at: { x: number; y: number }) =>
  Math.atan2(cy - at.y, at.x - cx) / DEG

const rimAt = (deg: number, share: number) => ({
  x: WHEEL.cx + WHEEL.radius * share * Math.cos(deg * DEG),
  y: WHEEL.cy - WHEEL.radius * share * Math.sin(deg * DEG),
})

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

// The keyer across the mixer for the lab, with its slice on the U/V plane. The
// spoke is the backing hue and the second handle the edge of the acceptance
// wedge; both drag round the wheel. Beside it, the path B takes: the picture
// straight to the mix, the key path's delay into the keyer, the gate up into
// the mix, and the fill coming up from below.
export function ChromaKeyBends() {
  const r = useReadings(KEYS)
  const v = r.value
  const { beginHand, writeControl } = useControlsApi()
  const set = (key: ControlKey, value: number) =>
    writeControl(key, snapToStep(sliderFor(key), value))
  const key = v('bKey')
  const on = key !== 0
  const additive = additiveKeyerOn(v('bKeySource'), v('bKeyAdditive'))
  const hue = v('bKeyHueDeg')
  const accept = v('bKeyAcceptDeg')
  const late = v('bKeyDelayUs') !== 0
  const fill = Math.round(v('bKeyFill'))
  const edge = Math.round(v('bKeyEdge'))
  const slice = mixerSlice({
    bKeyHueDeg: hue,
    bKeyAcceptDeg: accept,
    bKeyClip: v('bKeyClip'),
    bKeySoft: v('bKeySoft'),
  })
  const hueKnob = rimAt(hue, 1)
  const acceptKnob = rimAt(hue + accept, ACCEPT_AT)
  const keyLook = on ? 'on' : 'dash'

  return (
    <Diagram width={WIDTH} height={HEIGHT} label="chroma keyer">
      {arrow => (
        <>
          <HueWheel
            {...WHEEL}
            rim={RIM}
            slice={slice}
            matte={
              additive
                ? additiveMatte({
                    bKeyHueDeg: hue,
                    bKeyAcceptDeg: accept,
                    bKeyLevel: v('bKeyLevel'),
                  })
                : undefined
            }
            invert={key < 0}
            on={on}
          />
          <PlotHandle
            {...hueKnob}
            axis="turn"
            label="backing hue"
            reading={`backing ${Math.round(hue)}°`}
            value={hue}
            range={{ min: 0, max: 360 }}
            onGrab={beginHand}
            onMove={at =>
              set('bKeyHueDeg', (degOf(WHEEL.cx, WHEEL.cy, at) + 360) % 360)
            }
            onNudge={(dx, dy) =>
              set('bKeyHueDeg', (hue + (dx + dy) * NUDGE_DEG + 360) % 360)
            }
          />
          <PlotHandle
            {...acceptKnob}
            axis="turn"
            label="acceptance"
            reading={`±${Math.round(accept)}°`}
            value={accept}
            range={{ min: 0, max: 180 }}
            onGrab={beginHand}
            onMove={at =>
              set(
                'bKeyAcceptDeg',
                Math.abs(
                  wrapPi((degOf(WHEEL.cx, WHEEL.cy, at) - hue) * DEG) / DEG,
                ),
              )
            }
            onNudge={(dx, dy) =>
              set(
                'bKeyAcceptDeg',
                Math.min(Math.max(accept + (dx + dy) * NUDGE_DEG, 0), 180),
              )
            }
          />

          <Label x={TRUNK_X - 6} y={TOP_Y - 14}>
            B on green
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
            {late ? 'late' : 'delay'}
          </Label>
          <Wire
            arrow={arrow}
            d={`M${DELAY.x + DELAY.w} ${BOT_Y} H${KEYER.x}`}
            look={keyLook}
          />
          {box(KEYER.x, KEYER.w, BOT_Y, on)}
          <Label
            x={KEYER.x + KEYER.w / 2}
            y={BOT_Y + 3}
            anchor="middle"
            on={on}
          >
            {additive ? 'additive' : key < 0 ? 'inverted' : 'keyer'}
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
            {FILL_NAMES[fill]!}
          </Label>
          {edge > 0 && on && (
            <Label x={FILL.x + FILL.w} y={BOT_Y + 24} anchor="end" on>
              {`+ ${EDGE_NAMES[edge]!}`}
            </Label>
          )}
          <Wire
            arrow={arrow}
            d={`M${MIX.x + MIX.w / 2} ${TOP_Y - H / 2} V${TOP_Y - 22}`}
          />
          <Label x={MIX.x + MIX.w / 2} y={TOP_Y - 26} anchor="middle">
            to the set
          </Label>
        </>
      )}
    </Diagram>
  )
}
