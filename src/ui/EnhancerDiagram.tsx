import { use } from 'react'

import { FSC, SAMPLE_RATE, SAMPLES_PER_LINE } from '../core/signal/constants'
import { sliderFor, snapToStep } from './controls'
import { ControlStoreContext, useControlsApi } from './ControlsContext'
import {
  ire,
  openBox,
  polyline,
  rightOf,
  stageBoxes,
  useReadings,
  useSelectedBox,
} from './diagram'
import styles from './Diagram.module.css'
import {
  Boxes,
  Chain,
  BoxRows,
  Diagram,
  Label,
  Wire,
  type WireLook,
} from './DiagramParts'
import own from './EnhancerDiagram.module.css'
import {
  CLAMP_KEY,
  enhancedLine,
  gateSample,
  howls,
  latches,
  looping,
  peaking,
  peakingGains,
  type Enhancer,
} from './enhancerModel'
import { alongRange } from './plotAlong'
import { PlotHandle } from './PlotHandle'
import { ENHANCER_KEYS, ENHANCER_OPENS as OPENS } from './schematicKeys'
import { LINE_US, PICTURE_BAND } from './testLine'
import { TracePlot } from './TracePlot'
import { TuningRail } from './TuningRail'

type Part = keyof typeof OPENS

const WIDTH = 340
const TOP_Y = 14
const H = 20
const LOOP_Y = 44
const OUTER_Y = 62
const ROW = {
  clamp: { x: 34, w: 46 },
  droop: { x: 98, w: 46 },
  peaking: { x: 162, w: 60 },
  loop: { x: 162, w: 60 },
  regen: { x: 244, w: 72 },
} satisfies Record<Part, { x: number; w: number }>

const BAND_MHZ = 6
const POINTS = 241
const CURVE_MHZ = Array.from(
  { length: POINTS },
  (_, i) => (BAND_MHZ * i) / (POINTS - 1),
)
const PLOT = { top: 86, bottom: 120 }
const FREQ = { left: 24, right: 164, ...PLOT }
const GAIN_LO = 0.25
const GAIN_HI = 32
const GAIN_TICKS = [1, 4, 16]
const MHZ_TICKS = [0, BAND_MHZ]
const LINE = { left: 200, right: 336, ...PLOT }
const RAIL_Y = PLOT.bottom + 30
const HEIGHT = RAIL_Y + 8
const REGEN_RAIL = { lo: 0, hi: 1 }
const LOOP_RAIL = { lo: 0, hi: 1.5 }
const HOWL_Q = 0.75
const FSC_MHZ = FSC / 1e6

const freqX = (mhz: number) =>
  FREQ.left + ((FREQ.right - FREQ.left) * mhz) / BAND_MHZ
const freqY = (g: number) =>
  FREQ.bottom -
  ((FREQ.bottom - FREQ.top) *
    Math.log2(Math.min(Math.max(g, GAIN_LO), GAIN_HI) / GAIN_LO)) /
    Math.log2(GAIN_HI / GAIN_LO)
const lineX = (s: number) =>
  LINE.left + ((LINE.right - LINE.left) * s) / (SAMPLES_PER_LINE - 1)
const xSample = (x: number) =>
  ((x - LINE.left) * (SAMPLES_PER_LINE - 1)) / (LINE.right - LINE.left)
const xMHz = (x: number) =>
  ((x - FREQ.left) * BAND_MHZ) / (FREQ.right - FREQ.left)
const yGain = (y: number) =>
  GAIN_LO *
  2 **
    (((FREQ.bottom - y) * Math.log2(GAIN_HI / GAIN_LO)) /
      (FREQ.bottom - FREQ.top))
const peakGain = (e: Enhancer) => peakingGains(e, [e.peakMHz])[0]!

// The boost that lifts the peak to `gain`. The peak's gain rises with the
// boost, so halving the interval homes in on it.
function boostFor(e: Enhancer, gain: number) {
  const { min, max } = sliderFor('enhPeakBoost')
  let lo = min
  let hi = max
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (peakGain({ ...e, peakBoost: mid }) < gain) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
const LOOP_L = ROW.peaking.x + 12
const LOOP_R = rightOf(ROW.peaking) - 12
const OUTER_L = ROW.peaking.x - 9
const OUTER_R = rightOf(ROW.peaking) + 11

// The bent enhancer as enhancer.wgsl runs it, one box per stage in the order a
// line meets them: the clamp gate, the coupling capacitor that droops between
// gates, the peaking resonator with its regeneration loop, the feedback jumper
// from the output back around the amplifiers, and the sync regenerator. Under the drawing, the peaking stage's gain at each frequency,
// and one line of a black picture with a white bar as it leaves the box. The
// peak drags across for its frequency and up for its boost, the gate drags
// along the line, and the rails set the regeneration and the outer loop.
function EnhancerDrawing({
  rows,
  first,
}: {
  rows: boolean
  first: Part | null
}) {
  const r = useReadings(ENHANCER_KEYS)
  const pick = useSelectedBox(first)
  const store = use(ControlStoreContext)
  const { beginHand, writeControl, writeControls } = useControlsApi()
  const v = r.value
  const e: Enhancer = {
    clampUs: v('enhClampUs'),
    droopUs: v('enhDroopUs'),
    peakMHz: v('enhPeakMHz'),
    peakQ: v('enhPeakQ'),
    peakBoost: v('enhPeakBoost'),
    sync: v('enhSync'),
    sliceIre: v('enhSliceIre'),
    loopGain: v('enhLoopGain'),
    loopUs: v('enhLoopUs'),
  }
  const peak = peaking(e)
  const howl = howls(e)
  const loop = looping(e)
  const latch = latches(e)
  const shown = { ...e, peakQ: Math.min(e.peakQ, HOWL_Q - 0.01) }
  const gains = peakingGains(shown, CURVE_MHZ)
  const line = enhancedLine(e)
  const gate = lineX(gateSample(e))
  const curve = polyline(gains.map((g, i) => [freqX(CURVE_MHZ[i]!), freqY(g)]))
  const peakLook: WireLook = howl ? 'alarm' : peak ? 'on' : 'plain'

  const mhzSlider = sliderFor('enhPeakMHz')
  const boostSlider = sliderFor('enhPeakBoost')
  const clampSlider = sliderFor('enhClampUs')
  const setPeak = (mhz: number, gain: number) => {
    const peakMHz = snapToStep(mhzSlider, Math.max(mhz, mhzSlider.step))
    writeControls({
      ...store.get(),
      enhPeakMHz: peakMHz,
      enhPeakBoost: snapToStep(
        boostSlider,
        boostFor({ ...shown, peakMHz }, gain),
      ),
    })
  }
  const setGate = (sample: number) =>
    writeControl(
      'enhClampUs',
      snapToStep(clampSlider, ((sample - CLAMP_KEY) / SAMPLE_RATE) * 1e6),
    )

  const box = stageBoxes(OPENS, H, r)
  const boxes = [
    box(
      'clamp',
      ROW.clamp,
      TOP_Y,
      'clamp',
      'The DC restorer. A gate pins one sample per line to blanking and the rest of the line rides on it. Slid into the picture, the gate pins picture content to blanking; slid onto the sync tip, it lifts the whole line.',
    ),
    box(
      'droop',
      ROW.droop,
      TOP_Y,
      'droop',
      'The coupling capacitor between gates. With a short time constant the level sags back toward blanking along the line, so a bright bar trails a dark streak.',
    ),
    box(
      'peaking',
      ROW.peaking,
      TOP_Y,
      'peaking',
      "A two-pole resonator at the detail frequency, mixed back into the video by the boost. The regeneration loop sets the pole radius: low rings briefly after each edge, and from 0.75 the ring grows by itself until it reaches the amplifier's ±120 IRE rails.",
    ),
    box(
      'loop',
      ROW.loop,
      OUTER_Y,
      'loop',
      'A jumper from the output back to the first stage, through a coupling capacitor. Both stages invert, so the loop is positive feedback. Below 1 an edge drags a tail of its own polarity; near 1 the pair latches to black or white wherever the picture crosses its threshold, until the capacitor lets go; past 1 it oscillates on its own. It works on active picture only, between −8 and 115 IRE.',
    ),
    box(
      'regen',
      ROW.regen,
      TOP_Y,
      'sync regen',
      'The stabilizer: a lowpass separator slices the video at the slice level and stamps a 4.7 µs pulse at every crossing, everywhere except over burst. Above blanking, dark picture trips it mid-line.',
    ),
  ]

  const open = openBox(boxes, pick.selected)
  return (
    <>
      <Diagram width={WIDTH} height={HEIGHT} label="bent video enhancer">
        {arrow => (
          <>
            <Chain
              arrow={arrow}
              y={TOP_Y}
              from={0}
              to={WIDTH - 2}
              stages={[
                { at: ROW.clamp, live: e.clampUs !== 0 },
                { at: ROW.droop, live: e.droopUs > 0 },
                { at: ROW.peaking, live: peak, alarm: howl },
                { at: ROW.regen, live: e.sync > 0 },
              ]}
              input="video"
              output="out"
            />
            <Wire
              arrow={arrow}
              d={`M${LOOP_R} ${TOP_Y + H / 2} V${LOOP_Y} H${LOOP_L} V${TOP_Y + H / 2}`}
              look={peak ? peakLook : 'dash'}
            />
            <Wire
              d={`M${OUTER_R} ${TOP_Y + H / 2} V${OUTER_Y} H${rightOf(ROW.loop)}`}
              look={latch ? 'alarm' : loop ? 'on' : 'dash'}
            />
            <Wire
              arrow={arrow}
              d={`M${ROW.loop.x} ${OUTER_Y} H${OUTER_L} V${TOP_Y + H / 2}`}
              look={latch ? 'alarm' : loop ? 'on' : 'dash'}
            />
            <text
              x={(LOOP_L + LOOP_R) / 2}
              y={LOOP_Y - 4}
              textAnchor="middle"
              className={howl ? own.alarm : peak ? styles.noteOn : styles.note}
            >
              regen
            </text>

            <Boxes boxes={boxes} pick={pick} />

            <text
              x={FREQ.left}
              y={FREQ.top - 6}
              className={howl ? own.alarm : styles.note}
            >
              {howl ? 'peaking howls' : 'peaking gain'}
            </text>
            {GAIN_TICKS.map(g => (
              <line
                key={g}
                x1={FREQ.left}
                x2={FREQ.right}
                y1={freqY(g)}
                y2={freqY(g)}
                className={g === 1 ? styles.unity : styles.grid}
              />
            ))}
            <line
              x1={FREQ.left}
              x2={FREQ.right}
              y1={FREQ.bottom}
              y2={FREQ.bottom}
              className={styles.grid}
            />
            {GAIN_TICKS.map(g => (
              <Label key={g} x={FREQ.left - 4} y={freqY(g) + 3} anchor="end">
                {`${g}×`}
              </Label>
            ))}
            <line
              x1={freqX(FSC_MHZ)}
              x2={freqX(FSC_MHZ)}
              y1={FREQ.top}
              y2={FREQ.bottom}
              className={styles.fsc}
            />
            <Label x={freqX(FSC_MHZ)} y={FREQ.top - 6} anchor="middle">
              fsc
            </Label>
            {MHZ_TICKS.map(n => (
              <Label
                key={n}
                x={freqX(n)}
                y={FREQ.bottom + 11}
                anchor={n === BAND_MHZ ? 'end' : 'middle'}
              >
                {n === BAND_MHZ ? `${n} MHz` : String(n)}
              </Label>
            ))}
            <path
              d={curve}
              className={
                howl ? styles.curveAlarm : peak ? styles.curveOn : styles.curve
              }
            />
            {howl && (
              <line
                x1={freqX(e.peakMHz)}
                x2={freqX(e.peakMHz)}
                y1={freqY(1)}
                y2={FREQ.top}
                className={styles.wireAlarm}
              />
            )}
            <PlotHandle
              x={freqX(e.peakMHz)}
              y={freqY(peakGain(shown))}
              label="detail peak"
              reading={`${e.peakMHz.toFixed(2)} MHz, boost ${e.peakBoost.toFixed(2)}`}
              value={e.peakMHz}
              range={mhzSlider}
              onGrab={beginHand}
              onMove={at => setPeak(xMHz(at.x), yGain(at.y))}
              onNudge={(dx, dy) =>
                setPeak(e.peakMHz + dx * 0.1, peakGain(shown) * 1.15 ** dy)
              }
            />
            <TuningRail
              left={FREQ.left}
              right={FREQ.right}
              y={RAIL_Y}
              range={REGEN_RAIL}
              slider={sliderFor('enhPeakQ')}
              value={e.peakQ}
              label="regeneration"
              reading={`regen ${e.peakQ.toFixed(2)}`}
              nudge={0.02}
              onGrab={beginHand}
              onSet={q =>
                writeControl('enhPeakQ', snapToStep(sliderFor('enhPeakQ'), q))
              }
            />

            <TracePlot
              {...LINE}
              title="one line, IRE"
              values={line}
              scale={{ lo: -60, hi: 140, ticks: [0, 100], reference: 0 }}
              format={ire}
              ends={['', `${LINE_US.toFixed(1)} µs`]}
              along={alongRange(0, LINE_US, 'µs')}
              band={PICTURE_BAND}
              look={
                howl || latch
                  ? 'alarm'
                  : r.touched(...ENHANCER_KEYS)
                    ? 'on'
                    : 'plain'
              }
            />
            <line
              x1={gate}
              x2={gate}
              y1={LINE.bottom}
              y2={LINE.bottom + 4}
              className={e.clampUs !== 0 ? own.gateOn : own.gate}
            />
            <PlotHandle
              x={gate}
              y={LINE.bottom}
              axis="x"
              label="clamp gate"
              reading={`gate ${e.clampUs.toFixed(1)} µs off the porch`}
              value={e.clampUs}
              range={clampSlider}
              onGrab={beginHand}
              onMove={at => setGate(xSample(at.x))}
              onNudge={dx => setGate(gateSample(e) + dx * 0.5e-6 * SAMPLE_RATE)}
            />
            <TuningRail
              left={LINE.left}
              right={LINE.right}
              y={RAIL_Y}
              range={LOOP_RAIL}
              slider={sliderFor('enhLoopGain')}
              value={e.loopGain}
              label="feedback loop"
              reading={`loop ${e.loopGain.toFixed(2)}`}
              nudge={0.05}
              onGrab={beginHand}
              onSet={g =>
                writeControl(
                  'enhLoopGain',
                  snapToStep(sliderFor('enhLoopGain'), g),
                )
              }
            />
          </>
        )}
      </Diagram>
      <BoxRows {...(rows ? open : { ...open, keys: open.keys && [] })} />
    </>
  )
}

export const EnhancerDiagram = () => <EnhancerDrawing rows first={null} />

// The drawing with no rows under it, opened on the peaking stage.
export const EnhancerBends = () => (
  <EnhancerDrawing rows={false} first="peaking" />
)
