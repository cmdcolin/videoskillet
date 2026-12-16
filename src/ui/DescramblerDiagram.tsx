import { usToSamples } from '../core/signal/constants'
import { keyMiss, SOUND_CARRIER_MHZ } from '../core/signal/keyreceiver'
import { sliderFor, snapToStep } from './controls'
import { useControlsApi, useControlValue } from './ControlsContext'
import own from './DescramblerDiagram.module.css'
import {
  BAR_US,
  carrierSystem,
  decodes,
  descrambledLine,
  gateSpanUs,
  keyHeard,
  type Descrambler,
} from './descramblerModel'
import { ire, polyline } from './diagram'
import styles from './Diagram.module.css'
import { BoxView, Diagram, Label, Wire, type WireLook } from './DiagramParts'
import { PlotHandle } from './PlotHandle'
import { TracePlot } from './TracePlot'

import type { KeyboardEvent } from 'react'

const WIDTH = 340
const TOP_Y = 10
const H = 20
const MAIN_Y = TOP_Y + H / 2
const KEY_Y = 40
const KEY_MID = KEY_Y + H / 2
const GATE = { x: 124, w: 78 }
const INVERT = { x: 228, w: 70 }
const KEY = { x: 40, w: 64 }
const TAP_X = 20

const PLOT = { top: 84, bottom: 120 }
const BAND = { left: 22, right: 150, ...PLOT }
const LINE = { left: 196, right: 336, ...PLOT }
const HEIGHT = PLOT.bottom + 16

// The key receiver's plot runs half a megahertz either side of the sound
// carrier, and its passband is drawn as the share of pulses heard.
const BAND_MHZ = 0.5
const POINTS = 121
const LO_MHZ = SOUND_CARRIER_MHZ - BAND_MHZ
const HI_MHZ = SOUND_CARRIER_MHZ + BAND_MHZ

// The line plot shows the start of a line, from just before the sync edge to
// past the white bar, because the box works at the line start.
const FROM_US = -8
const TO_US = BAR_US[1] + 4
const LINE_POINTS = 241

const bandX = (mhz: number) =>
  BAND.left + ((BAND.right - BAND.left) * (mhz - LO_MHZ)) / (HI_MHZ - LO_MHZ)
const xMHz = (x: number) =>
  LO_MHZ + ((x - BAND.left) * (HI_MHZ - LO_MHZ)) / (BAND.right - BAND.left)
const lineX = (us: number) =>
  LINE.left + ((LINE.right - LINE.left) * (us - FROM_US)) / (TO_US - FROM_US)
const xUs = (x: number) =>
  FROM_US + ((x - LINE.left) * (TO_US - FROM_US)) / (LINE.right - LINE.left)
const fraction = (us: number) =>
  Math.min(Math.max((us - FROM_US) / (TO_US - FROM_US), 0), 1)

const heardAt = (offKHz: number) => 1 - keyMiss(offKHz)

const windowOf = (line: readonly number[]) => {
  const n = line.length
  return Array.from({ length: LINE_POINTS }, (_, i) => {
    const us = FROM_US + ((TO_US - FROM_US) * i) / (LINE_POINTS - 1)
    const s = Math.round(usToSamples(us))
    return line[((s % n) + n) % n]!
  })
}

const signedUs = (us: number) =>
  `${us > 0 ? '+' : us < 0 ? '−' : ''}${Math.abs(us).toFixed(1)} µs`

const heardText = (heard: number) =>
  heard >= 1
    ? 'key heard'
    : heard <= 0
      ? 'no key'
      : `${Math.round(heard * 100)}% of the key`

// The descrambler box at the end of the drop cable, as descrambleAt in
// prelude.ts runs it. The key receiver listens on the sound carrier and tells
// the gate where each line starts and the inverter which fields to turn over.
// Under the drawing, the receiver's passband against the sound carrier, and the
// start of one line as it leaves the box with the gate shaded over it. The
// receiver drags along the band, the gate drags along the line, and the
// inverter is a switch in the path.
export function DescramblerDiagram() {
  const d: Descrambler = {
    scramble: useControlValue('scramble'),
    scrambleMode: useControlValue('scrambleMode'),
    decoderDb: useControlValue('decoderDb'),
    decoderSkewUs: useControlValue('decoderSkewUs'),
    decoderInvert: useControlValue('decoderInvert'),
    decoderKeyKHz: useControlValue('decoderKeyKHz'),
  }
  const { beginHand, writeControl } = useControlsApi()
  const heard = keyHeard(d)
  const clear = decodes(d)
  const inverting = d.decoderInvert > 0.5
  const keyLook: WireLook = heard >= 1 ? 'on' : heard <= 0 ? 'dash' : 'alarm'
  const pathLook: WireLook = clear ? 'on' : 'alarm'

  const keySlider = sliderFor('decoderKeyKHz')
  const skewSlider = sliderFor('decoderSkewUs')
  const setKey = (mhz: number) =>
    writeControl(
      'decoderKeyKHz',
      snapToStep(keySlider, (mhz - SOUND_CARRIER_MHZ) * 1000),
    )
  const setSkew = (us: number) =>
    writeControl('decoderSkewUs', snapToStep(skewSlider, us))
  const flip = () => {
    beginHand()
    writeControl('decoderInvert', inverting ? 0 : 1)
  }

  const receiverMHz = SOUND_CARRIER_MHZ + d.decoderKeyKHz / 1000
  const passband = polyline(
    Array.from({ length: POINTS }, (_, i) => {
      const mhz = LO_MHZ + ((HI_MHZ - LO_MHZ) * i) / (POINTS - 1)
      const share = heardAt((mhz - receiverMHz) * 1000)
      return [bandX(mhz), BAND.bottom - (BAND.bottom - BAND.top) * share]
    }),
  )
  const carrierX = bandX(SOUND_CARRIER_MHZ)
  const [gateFrom, gateTo] = gateSpanUs(d)
  const edgeX = lineX(Math.min(Math.max(d.decoderSkewUs, FROM_US), TO_US))

  return (
    <Diagram width={WIDTH} height={HEIGHT} label="descrambler box">
      {arrow => (
        <>
          <Label x={0} y={MAIN_Y - 7}>
            cable
          </Label>
          <Wire arrow={arrow} d={`M0 ${MAIN_Y} H${GATE.x}`} look="plain" />
          <Wire
            arrow={arrow}
            d={`M${GATE.x + GATE.w} ${MAIN_Y} H${INVERT.x}`}
            look={pathLook}
          />
          <Wire
            arrow={arrow}
            d={`M${INVERT.x + INVERT.w} ${MAIN_Y} H${WIDTH - 2}`}
            look={pathLook}
          />
          <Label x={WIDTH - 2} y={MAIN_Y - 7} anchor="end">
            set
          </Label>
          <Wire
            arrow={arrow}
            d={`M${TAP_X} ${MAIN_Y} V${KEY_MID} H${KEY.x}`}
            look="plain"
          />
          <Wire
            arrow={arrow}
            d={`M${KEY.x + KEY.w} ${KEY_MID} H${GATE.x + GATE.w / 2} V${TOP_Y + H}`}
            look={keyLook}
          />
          <Wire
            arrow={arrow}
            d={`M${GATE.x + GATE.w / 2} ${KEY_MID} H${INVERT.x + INVERT.w / 2} V${TOP_Y + H}`}
            look={keyLook}
          />
          <BoxView
            box={{
              name: 'key rx',
              x: KEY.x,
              y: KEY_Y,
              w: KEY.w,
              h: H,
              touched: heard > 0,
              help: '',
            }}
          />
          <BoxView
            box={{
              name: carrierSystem(d.scrambleMode)
                ? 'carrier gate'
                : 'sync gate',
              x: GATE.x,
              y: TOP_Y,
              w: GATE.w,
              h: H,
              touched: heard > 0,
              help: '',
            }}
          />
          <InverterSwitch on={inverting} onFlip={flip} />

          <Label x={BAND.left} y={BAND.top - 6} on={heard > 0}>
            {heardText(heard)}
          </Label>
          <line
            x1={BAND.left}
            x2={BAND.right}
            y1={BAND.bottom}
            y2={BAND.bottom}
            className={styles.grid}
          />
          <line
            x1={carrierX}
            x2={carrierX}
            y1={BAND.top}
            y2={BAND.bottom}
            className={own.carrier}
          />
          <Label x={carrierX} y={BAND.bottom + 11} anchor="middle">
            sound 4.5 MHz
          </Label>
          <path
            d={passband}
            className={
              heard >= 1
                ? styles.curveOn
                : heard > 0
                  ? styles.curveAlarm
                  : styles.curve
            }
          />
          <PlotHandle
            x={bandX(Math.min(Math.max(receiverMHz, LO_MHZ), HI_MHZ))}
            y={BAND.top}
            axis="x"
            label="key receiver"
            reading={`${d.decoderKeyKHz > 0 ? '+' : d.decoderKeyKHz < 0 ? '−' : ''}${Math.abs(d.decoderKeyKHz)} kHz`}
            value={d.decoderKeyKHz}
            range={keySlider}
            onGrab={beginHand}
            onMove={at => setKey(xMHz(at.x))}
            onNudge={dx => setKey(receiverMHz + dx * 0.02)}
          />

          <TracePlot
            {...LINE}
            title="line leaving the box, IRE"
            values={windowOf(descrambledLine(d))}
            scale={{ lo: -60, hi: 140, ticks: [0, 100], reference: 0 }}
            format={ire}
            ends={[signedUs(FROM_US), signedUs(TO_US)]}
            along={f => signedUs(FROM_US + (TO_US - FROM_US) * f)}
            band={[fraction(gateFrom), fraction(gateTo)]}
            look={clear ? 'on' : heard > 0 ? 'alarm' : 'plain'}
          />
          <line
            x1={lineX(0)}
            x2={lineX(0)}
            y1={LINE.top}
            y2={LINE.bottom}
            className={own.edge}
          />
          <PlotHandle
            x={edgeX}
            y={LINE.bottom}
            axis="x"
            label="gate timing"
            reading={`gate ${signedUs(d.decoderSkewUs)}`}
            value={d.decoderSkewUs}
            range={skewSlider}
            onGrab={beginHand}
            onMove={at => setSkew(xUs(at.x))}
            onNudge={dx => setSkew(d.decoderSkewUs + dx * skewSlider.step)}
          />
        </>
      )}
    </Diagram>
  )
}

// The box's video inverter, a switch in the path: lit while it turns the
// picture over.
function InverterSwitch({ on, onFlip }: { on: boolean; onFlip: () => void }) {
  const key = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) onFlip()
    }
  }
  return (
    <g
      className={`${styles.pick} ${styles.stageSwitch}`}
      role="switch"
      tabIndex={0}
      aria-checked={on}
      aria-label="Inverter"
      onClick={onFlip}
      onKeyDown={key}
    >
      <title>{on ? 'inverter: in' : 'inverter: out'}</title>
      <BoxView
        box={{
          name: on ? 'invert' : 'invert off',
          x: INVERT.x,
          y: TOP_Y,
          w: INVERT.w,
          h: H,
          touched: on,
          off: !on,
          help: '',
        }}
      />
      <rect
        x={INVERT.x}
        y={TOP_Y - 4}
        width={INVERT.w}
        height={H + 8}
        className={own.reach}
      />
      <circle
        cx={INVERT.x + INVERT.w - 5}
        cy={TOP_Y}
        r={3.2}
        className={on ? styles.lampOn : styles.lampOff}
      />
    </g>
  )
}
