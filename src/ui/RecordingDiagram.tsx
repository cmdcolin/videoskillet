import { use, useId, useState } from 'react'

import { lumaKernel } from '../core/gpu/filterbank'
import { IRE_WHITE, SAMPLE_RATE } from '../core/signal/constants'
import { sliderFor, snapToStep } from './controls'
import { ControlStoreContext, useControlsApi } from './ControlsContext'
import {
  openBox,
  useReadings,
  useSelectedBox,
  stageBoxes,
  polyline,
  rightOf,
} from './diagram'
import styles from './Diagram.module.css'
import { BoxRows, Boxes, Diagram, Label, Wire } from './DiagramParts'
import { PlotHandle } from './PlotHandle'
import { PlotProbe } from './PlotProbe'
import own from './RecordingDiagram.module.css'
import {
  BAR,
  barLine,
  chromaOn,
  FM_CEILING_HI,
  FM_CEILING_LO,
  fmCeiling,
  playBack,
} from './recordModel'
import { magnitude, response } from './response'
import { RECORDING_KEYS, RECORDING_OPENS as OPENS } from './schematicKeys'

const WIDTH = 340
const TOP_Y = 14
const BOT_Y = 50
const H = 20
const ROW = {
  emphasis: { x: 18, w: 61 },
  fm: { x: 95, w: 84 },
  filter: { x: 195, w: 78 },
  differential: { x: 160, w: 101 },
}
const TAP_X = 284
const KEY_X = 240
const KEY_Y = 32
const SUM_X = 304

const PLOT = { top: 76, bottom: 116 }
const BAR_PLOT = { left: 24, right: 196 }
const RESPONSE_PLOT = { left: 226, right: 336 }
const HEIGHT = PLOT.bottom + 14
const IRE_LO = -20
const IRE_HI = 245
const GAIN_TOPS = [2, 5, 15]
const MHZ_MAX = 6
const POINTS = 121
const LINE = barLine()
const CEILING_HANDLE_X = BAR_PLOT.right - 14

type Part = keyof typeof OPENS

const barX = (n: number) =>
  BAR_PLOT.left +
  ((BAR_PLOT.right - BAR_PLOT.left) * n) / (BAR.us * 1e-6 * SAMPLE_RATE)
const usX = (us: number) => barX(us * 1e-6 * SAMPLE_RATE)
const ireY = (ire: number) =>
  PLOT.bottom - ((PLOT.bottom - PLOT.top) * (ire - IRE_LO)) / (IRE_HI - IRE_LO)
const yIre = (y: number) =>
  IRE_LO + ((PLOT.bottom - y) * (IRE_HI - IRE_LO)) / (PLOT.bottom - PLOT.top)
const mhzX = (mhz: number) =>
  RESPONSE_PLOT.left +
  ((RESPONSE_PLOT.right - RESPONSE_PLOT.left) * mhz) / MHZ_MAX
const xMHz = (x: number) =>
  ((x - RESPONSE_PLOT.left) * MHZ_MAX) /
  (RESPONSE_PLOT.right - RESPONSE_PLOT.left)
const gainAt = (lumaMHz: number, lumaPeak: number) =>
  magnitude(response(lumaKernel({ lumaMHz, lumaPeak }), lumaMHz * 1e6))

const signed = (v: number) => {
  const n = Number(Math.abs(v).toFixed(1))
  return v > 0 ? `+${n}` : v < 0 ? `−${n}` : '0'
}

// The recording as channel.wgsl runs it, drawn in the deck's order: the
// pre-emphasis, the FM modulator whose deviation ceiling the emphasized edge
// can overrun, and the playback luma filter. The chroma rides through an
// amplifier whose gain and phase the luma keys. Underneath, a white bar
// recorded and played back, and the luma filter's response.
function RecordingDrawing({
  rows,
  first,
}: {
  rows: boolean
  first: Part | null
}) {
  const r = useReadings(RECORDING_KEYS)
  const pick = useSelectedBox(first)
  const store = use(ControlStoreContext)
  const { beginHand, writeControl, writeControls } = useControlsApi()
  const clip = useId()
  const [held, setHeld] = useState<number | null>(null)
  const v = r.value
  const rec = {
    lumaMHz: v('lumaMHz'),
    lumaPeak: v('lumaPeak'),
    fmOverdev: v('fmOverdev'),
    fmStreakUs: v('fmStreakUs'),
  }
  const ceiling = fmCeiling(rec.fmOverdev)
  const { emphasized, out } = playBack(rec, LINE)
  const folds = rec.fmOverdev > 0 && emphasized.some(e => e > ceiling)
  const white = chromaOn(IRE_WHITE, {
    diffGain: v('diffGain'),
    diffPhaseDeg: v('diffPhaseDeg'),
  })
  const kernel = lumaKernel(rec)
  const top =
    held ?? GAIN_TOPS.find(t => t >= 1 + rec.lumaPeak) ?? GAIN_TOPS.at(-1)!
  const gainY = (g: number) =>
    PLOT.bottom -
    ((PLOT.bottom - PLOT.top) * Math.min(Math.max(g, 0), top)) / top
  const gains = Array.from({ length: POINTS }, (_, i) => {
    const mhz = (MHZ_MAX * i) / (POINTS - 1)
    return [mhzX(mhz), gainY(magnitude(response(kernel, mhz * 1e6)))] as const
  })

  const bandwidth = sliderFor('lumaMHz')
  const peaking = sliderFor('lumaPeak')
  // The gain at the corner is linear in the peaking, so the gains at peaking 0
  // and 1 give the peaking for any gain.
  const setCorner = (mhz: number, gain: number) => {
    const lumaMHz = snapToStep(bandwidth, mhz)
    const flat = gainAt(lumaMHz, 0)
    const lumaPeak = snapToStep(
      peaking,
      (gain - flat) / (gainAt(lumaMHz, 1) - flat),
    )
    writeControls({ ...store.get(), lumaMHz, lumaPeak })
  }
  const overdev = sliderFor('fmOverdev')
  const setCeiling = (ire: number) =>
    writeControl(
      'fmOverdev',
      snapToStep(
        overdev,
        (FM_CEILING_HI - ire) / (FM_CEILING_HI - FM_CEILING_LO),
      ),
    )

  const box = stageBoxes(OPENS, H, r)
  const boxes = [
    box(
      'emphasis',
      ROW.emphasis,
      TOP_Y,
      'emphasis',
      'The record pre-emphasis: each sample plus 1.3 times its rise over the two samples before it. A hard edge from black to white leaves a spike more than twice the height of white in the signal the deck records. No control changes the boost.',
    ),
    box(
      'fm',
      ROW.fm,
      TOP_Y,
      'FM deviation',
      'The FM modulator and the deviation the tape can carry. Where the emphasized signal passes the ceiling, the playback discriminator folds back and takes the excess off the luma, decaying through the deemphasis time constant into a dark streak after the edge. Over-deviation lowers the ceiling from 240 IRE to 112; inversion streak is the time constant.',
    ),
    box(
      'filter',
      ROW.filter,
      TOP_Y,
      'luma filter',
      'The playback luma lowpass at the bandwidth, with the peaking boost from three quarters of the bandwidth up. Peaking overshoots every edge into a ringing outline.',
    ),
    box(
      'differential',
      ROW.differential,
      BOT_Y,
      'diff gain/phase',
      'The video amplifier the chroma rides through. Its gain falls and its phase advances in step with the luma underneath, from nothing at black to the full setting at white. The burst sits at blanking, so the decoder reference keeps its phase.',
    ),
  ]
  const keyLook = r.touched(...OPENS.differential) ? 'on' : 'dash'

  const open = openBox(boxes, pick.selected)
  return (
    <>
      <Diagram width={WIDTH} height={HEIGHT} label="recording luma and FM path">
        {arrow => (
          <>
            <Label x={0} y={TOP_Y + 3}>
              Y
            </Label>
            <Wire arrow={arrow} d={`M9 ${TOP_Y} H${ROW.emphasis.x}`} />
            <Wire
              arrow={arrow}
              d={`M${rightOf(ROW.emphasis)} ${TOP_Y} H${ROW.fm.x}`}
            />
            <Wire
              arrow={arrow}
              look={folds ? 'alarm' : 'plain'}
              d={`M${rightOf(ROW.fm)} ${TOP_Y} H${ROW.filter.x}`}
            />
            <Wire
              arrow={arrow}
              d={`M${rightOf(ROW.filter)} ${TOP_Y} H${WIDTH - 4}`}
            />
            <Label x={WIDTH - 4} y={TOP_Y - 6} anchor="end">
              out
            </Label>
            <circle cx={TAP_X} cy={TOP_Y} r={1.8} className={styles.dot} />
            <Wire
              arrow={arrow}
              look={keyLook}
              d={`M${TAP_X} ${TOP_Y} V${KEY_Y} H${KEY_X} V${BOT_Y - H / 2}`}
            />
            <Label x={0} y={BOT_Y + 3}>
              C
            </Label>
            <Wire arrow={arrow} d={`M9 ${BOT_Y} H${ROW.differential.x}`} />
            <Label x={12} y={BOT_Y - 4} on={r.touched(...OPENS.differential)}>
              {`chroma on white ×${white.gain.toFixed(2)}, ${signed(white.phaseDeg)}°`}
            </Label>
            <Wire
              arrow={arrow}
              d={`M${rightOf(ROW.differential)} ${BOT_Y} H${SUM_X} V${TOP_Y + 2}`}
            />
            <circle cx={SUM_X} cy={TOP_Y} r={1.8} className={styles.dot} />
            <Boxes boxes={boxes} pick={pick} />

            <Label x={BAR_PLOT.left} y={PLOT.top - 6}>
              white bar
            </Label>
            <line
              x1={86}
              x2={96}
              y1={PLOT.top - 9}
              y2={PLOT.top - 9}
              className={own.toTape}
            />
            <Label x={99} y={PLOT.top - 6}>
              to tape
            </Label>
            <line
              x1={140}
              x2={150}
              y1={PLOT.top - 9}
              y2={PLOT.top - 9}
              className={styles.curve}
            />
            <Label x={BAR_PLOT.right} y={PLOT.top - 6} anchor="end">
              off tape
            </Label>
            {[0, 100].map(ire => (
              <g key={ire}>
                <line
                  x1={BAR_PLOT.left}
                  x2={BAR_PLOT.right}
                  y1={ireY(ire)}
                  y2={ireY(ire)}
                  className={styles.grid}
                />
                <Label x={BAR_PLOT.left - 3} y={ireY(ire) + 3} anchor="end">
                  {String(ire)}
                </Label>
              </g>
            ))}
            <line
              x1={BAR_PLOT.left}
              x2={BAR_PLOT.right}
              y1={ireY(ceiling)}
              y2={ireY(ceiling)}
              className={folds ? own.ceilingHot : styles.unity}
            />
            <Label
              x={usX((BAR.from + BAR.to) / 2 + 0.6)}
              y={ceiling > 178 ? ireY(ceiling) + 9 : ireY(ceiling) - 3}
              anchor="middle"
              on={rec.fmOverdev > 0}
            >
              FM ceiling
            </Label>
            <PlotHandle
              x={CEILING_HANDLE_X}
              y={ireY(ceiling)}
              axis="y"
              label="FM ceiling"
              reading={`${Math.round(ceiling)} IRE, over-deviation ${rec.fmOverdev.toFixed(2)}`}
              value={rec.fmOverdev}
              range={overdev}
              onGrab={beginHand}
              onMove={at => setCeiling(yIre(at.y))}
              onNudge={(_, dy) => setCeiling(ceiling + dy * 8)}
            />
            <clipPath id={`${clip}-plot`}>
              <rect
                x={BAR_PLOT.left}
                y={PLOT.top - 2}
                width={BAR_PLOT.right - BAR_PLOT.left}
                height={PLOT.bottom - PLOT.top + 2}
              />
            </clipPath>
            <clipPath id={`${clip}-over`}>
              <rect
                x={BAR_PLOT.left}
                y={PLOT.top - 2}
                width={BAR_PLOT.right - BAR_PLOT.left}
                height={Math.max(ireY(ceiling) - PLOT.top + 2, 0)}
              />
            </clipPath>
            <g clipPath={`url(#${clip}-plot)`}>
              <path
                d={polyline(emphasized.map((e, n) => [barX(n), ireY(e)]))}
                className={own.toTape}
              />
              <path
                d={polyline(emphasized.map((e, n) => [barX(n), ireY(e)]))}
                className={styles.curveAlarm}
                clipPath={`url(#${clip}-over)`}
              />
              <path
                d={polyline(out.map((o, n) => [barX(n), ireY(o)]))}
                className={
                  r.touched(...OPENS.fm, ...OPENS.filter)
                    ? styles.curveOn
                    : styles.curve
                }
              />
            </g>
            <Label x={BAR_PLOT.left} y={PLOT.bottom + 11}>
              black
            </Label>
            <Label
              x={usX((BAR.from + BAR.to) / 2)}
              y={PLOT.bottom + 11}
              anchor="middle"
            >
              white
            </Label>
            <Label x={BAR_PLOT.right} y={PLOT.bottom + 11} anchor="end">
              black
            </Label>

            <Label x={RESPONSE_PLOT.left} y={PLOT.top - 6}>
              luma response
            </Label>
            {[0, top].map(g => (
              <line
                key={g}
                x1={RESPONSE_PLOT.left}
                x2={RESPONSE_PLOT.right}
                y1={gainY(g)}
                y2={gainY(g)}
                className={styles.grid}
              />
            ))}
            <line
              x1={RESPONSE_PLOT.left}
              x2={RESPONSE_PLOT.right}
              y1={gainY(1)}
              y2={gainY(1)}
              className={styles.unity}
            />
            {(top > 2 ? [0, top] : [0, 1, top]).map(g => (
              <Label
                key={g}
                x={RESPONSE_PLOT.left - 3}
                y={gainY(g) + 3}
                anchor="end"
              >
                {g === 0 ? '0' : `${g}×`}
              </Label>
            ))}
            <path
              d={polyline(gains)}
              className={
                r.touched(...OPENS.filter) ? styles.curveOn : styles.curve
              }
            />
            <Label x={RESPONSE_PLOT.left} y={PLOT.bottom + 11}>
              0
            </Label>
            <Label x={RESPONSE_PLOT.right} y={PLOT.bottom + 11} anchor="end">
              6 MHz
            </Label>
            <PlotProbe
              {...BAR_PLOT}
              {...PLOT}
              read={along => {
                const n = Math.min(
                  Math.round(along * BAR.us * 1e-6 * SAMPLE_RATE),
                  out.length - 1,
                )
                return {
                  x: barX(n),
                  y: ireY(out[n]!),
                  text: `${((n / SAMPLE_RATE) * 1e6).toFixed(1)} µs · ${Math.round(emphasized[n]!)} → ${Math.round(out[n]!)}`,
                }
              }}
            />
            <PlotProbe
              {...RESPONSE_PLOT}
              {...PLOT}
              read={along => {
                const mhz = along * MHZ_MAX
                const gain = magnitude(response(kernel, mhz * 1e6))
                return {
                  x: mhzX(mhz),
                  y: gainY(gain),
                  text: `${mhz.toFixed(2)} MHz · ${gain.toFixed(2)}×`,
                }
              }}
            />
            <PlotHandle
              x={mhzX(rec.lumaMHz)}
              y={gainY(gainAt(rec.lumaMHz, rec.lumaPeak))}
              label="luma bandwidth and peaking"
              reading={`${rec.lumaMHz.toFixed(2)} MHz, peaking ${rec.lumaPeak.toFixed(2)}`}
              value={rec.lumaMHz}
              range={bandwidth}
              onGrab={beginHand}
              onMove={pointer => {
                setHeld(top)
                setCorner(
                  xMHz(pointer.x),
                  Math.min(
                    ((PLOT.bottom - pointer.y) / (PLOT.bottom - PLOT.top)) *
                      top,
                    top,
                  ),
                )
              }}
              onNudge={(dx, dy) =>
                setCorner(
                  rec.lumaMHz + dx * bandwidth.step * 2,
                  gainAt(rec.lumaMHz, rec.lumaPeak) + dy * 0.1,
                )
              }
              onDrop={() => setHeld(null)}
            />
          </>
        )}
      </Diagram>
      <BoxRows {...(rows ? open : { ...open, keys: open.keys && [] })} />
    </>
  )
}

export const RecordingDiagram = () => <RecordingDrawing rows first={null} />

// The drawing with no rows under it, opened on the FM modulator: the ceiling
// drags up and down the white bar, and the luma corner drags on its response.
export const RecordingBends = () => <RecordingDrawing rows={false} first="fm" />
