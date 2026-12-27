import { useNarrowBench } from './bypass'
import { summedLines } from './cableModel'
import { sliderFor, snapToStep } from './controls'
import { useControlsApi } from './ControlsContext'
import { ire, useReadings } from './diagram'
import styles from './Diagram.module.css'
import { Diagram, Label, Pressable, Wire } from './DiagramParts'
import { alongRange } from './plotAlong'
import { PlotHandle } from './PlotHandle'
import handles from './PlotHandle.module.css'
import { LINE_US } from './testLine'
import { TracePlot } from './TracePlot'
import { TuningRail } from './TuningRail'

import type { ControlKey } from '../core/controls'

const WIDTH = 340
// The width on a phone, where the drawing ends past the terminator.
const NARROW_WIDTH = 226
const HEIGHT = 142
const SOURCE_X = 14
const WIRES_FROM = 24
const POT = { left: 34, right: 58 }
const POT_RAIL = { left: 30, right: 84 }
const SWAP_X = 90
const PIVOT_X = 150
const LEVER = 18
const MAX_LIFT = 0.7
const JACK_X = PIVOT_X + LEVER
const BUS = { x: 190, y: 55 }
const TERMINATION_X = 208
const PLOT = { left: 242, right: 334, top: 24, bottom: 88 }
const IRE_SCALE = { lo: -100, hi: 200, ticks: [0, 100], reference: 0 }
const POT_RANGE = { lo: 0, hi: 3000 }
const WIRE_GAP = 10

const DECKS = [
  {
    name: 'deck A',
    letter: 'A',
    y: 26,
    swap: 'aPolarity',
    clip: 'aConnector',
    pot: 'aPotOhms',
  },
  {
    name: 'deck B',
    letter: 'B',
    y: 88,
    swap: 'bPolarity',
    clip: 'bConnector',
    pot: 'bPotOhms',
  },
] as const satisfies readonly {
  name: string
  letter: string
  y: number
  swap: ControlKey
  clip: ControlKey
  pot: ControlKey
}[]

const KEYS = DECKS.flatMap(d => [d.swap, d.clip, d.pot])

const groundSymbol = (x: number, y: number) =>
  `M${x} ${y} V${y + 4} M${x - 5} ${y + 4} H${x + 5} M${x - 3} ${y + 7} H${x + 3} M${x - 1} ${y + 10} H${x + 1}`

// Two decks clipped to the mixer's bus with alligator leads, drawn as the
// circuit. Each deck is a source with a signal wire and a ground wire. The
// signal wire can carry a pot, the two wires can be crossed, and the clip on
// the end is a switch that opens as it comes off the jack. Both signals meet
// at the bus across its 75 Ω terminator, and the plot adds the decks' lines
// there as they would land if the decks were locked, averaged over the frame
// because a loose clip loses only some of its lines.
export function ClipLeadsDrawing() {
  const r = useReadings(KEYS)
  const narrow = useNarrowBench()
  const { beginHand, writeControl } = useControlsApi()
  const set = (key: ControlKey, value: number) =>
    writeControl(key, snapToStep(sliderFor(key), value))
  const [a, b] = DECKS.map(deck => ({
    swapped: r.value(deck.swap) > 0.5,
    potOhms: r.value(deck.pot),
    loose: r.value(deck.clip),
  }))
  return (
    <Diagram
      width={narrow ? NARROW_WIDTH : WIDTH}
      height={HEIGHT}
      label="alligator leads"
    >
      {arrow => (
        <>
          {DECKS.map(deck => {
            const swapped = r.value(deck.swap) > 0.5
            const loose = r.value(deck.clip)
            const ohms = r.value(deck.pot)
            const { y } = deck
            const g = y + WIRE_GAP
            const lift = loose * MAX_LIFT
            const tip = {
              x: PIVOT_X + LEVER * Math.cos(lift),
              y: y + LEVER * Math.sin(lift),
            }
            const before = SWAP_X - 10
            const after = SWAP_X + 10
            return (
              <g key={deck.name}>
                <circle
                  cx={SOURCE_X}
                  cy={y + WIRE_GAP / 2}
                  r={9}
                  className={styles.box}
                />
                <Label x={SOURCE_X} y={y + WIRE_GAP / 2 + 3} anchor="middle">
                  {deck.letter}
                </Label>
                <path
                  d={`M${WIRES_FROM} ${y} H${POT.left} M${POT.right} ${y} H${before}`}
                  className={styles.wire}
                />
                <path
                  d={`M${WIRES_FROM} ${g} H${before}`}
                  className={styles.wireDash}
                />
                <rect
                  x={POT.left}
                  y={y - 4}
                  width={POT.right - POT.left}
                  height={8}
                  className={ohms > 0 ? styles.boxOn : styles.box}
                />
                <path
                  d={`M${(POT.left + POT.right) / 2} ${y - 12} V${y - 4} M${(POT.left + POT.right) / 2 - 2.5} ${y - 7} L${(POT.left + POT.right) / 2} ${y - 4} L${(POT.left + POT.right) / 2 + 2.5} ${y - 7}`}
                  className={ohms > 0 ? styles.wireOn : styles.wire}
                />
                <path
                  d={
                    swapped
                      ? `M${before} ${y} L${after} ${g} H${JACK_X}`
                      : `M${before} ${y} H${PIVOT_X}`
                  }
                  className={swapped ? styles.wireAlarm : styles.wire}
                />
                <path
                  d={
                    swapped
                      ? `M${before} ${g} L${after} ${y} H${PIVOT_X}`
                      : `M${before} ${g} H${JACK_X}`
                  }
                  className={styles.wireDash}
                />
                <Pressable
                  name={`${deck.name} swap`}
                  ariaLabel={`${deck.name} lead crossed`}
                  selected={swapped}
                  onSelect={() => {
                    beginHand()
                    set(deck.swap, swapped ? 0 : 1)
                  }}
                >
                  <circle
                    cx={SWAP_X}
                    cy={y + WIRE_GAP / 2}
                    r={8}
                    className={handles.ping}
                  />
                  <circle
                    cx={SWAP_X}
                    cy={y + WIRE_GAP / 2}
                    r={7}
                    className={swapped ? styles.boxOn : styles.box}
                  />
                  <path
                    d={`M${SWAP_X - 2.5} ${y + WIRE_GAP / 2 - 2.5} l5 5 m0 -5 l-5 5`}
                    className={swapped ? styles.wireOn : styles.wire}
                  />
                  <circle
                    cx={SWAP_X}
                    cy={y + WIRE_GAP / 2}
                    r={9}
                    className={handles.trackHit}
                  />
                </Pressable>
                <Label x={SWAP_X} y={y - 9} anchor="middle" on={swapped}>
                  {swapped ? 'crossed' : 'cross'}
                </Label>
                <path
                  d={`M${PIVOT_X} ${y} L${tip.x} ${tip.y}`}
                  className={loose > 0 ? styles.wireOn : styles.wire}
                />
                <circle cx={PIVOT_X} cy={y} r={1.8} className={styles.box} />
                <circle cx={JACK_X} cy={y} r={2.2} className={styles.box} />
                <Label x={JACK_X} y={y - 11} anchor="middle" on={loose > 0}>
                  clip
                </Label>
                <path d={groundSymbol(JACK_X, g)} className={styles.wire} />
                <Wire
                  arrow={arrow}
                  d={`M${JACK_X} ${y} H${BUS.x} V${BUS.y - 3}`}
                />
                <PlotHandle
                  x={tip.x}
                  y={tip.y}
                  axis="turn"
                  label={`${deck.name} clip`}
                  reading={
                    loose === 0
                      ? 'clip tight'
                      : `clip ${Math.round(loose * 100)}% loose`
                  }
                  value={loose}
                  range={{ min: 0, max: 1 }}
                  onGrab={beginHand}
                  onMove={at =>
                    set(
                      deck.clip,
                      Math.atan2(at.y - y, at.x - PIVOT_X) / MAX_LIFT,
                    )
                  }
                  onNudge={(_, dy) =>
                    set(deck.clip, Math.min(Math.max(loose - dy * 0.1, 0), 1))
                  }
                />
                <TuningRail
                  {...POT_RAIL}
                  y={y + 26}
                  range={POT_RANGE}
                  control={deck.pot}
                  label={`${deck.name} pot`}
                  reading={ohms === 0 ? 'pot out' : `pot ${Math.round(ohms)} Ω`}
                  nudge={100}
                />
              </g>
            )
          })}
          <circle cx={BUS.x} cy={BUS.y} r={3} className={styles.boxOn} />
          <Wire
            arrow={arrow}
            d={`M${BUS.x + 3} ${BUS.y} H${narrow ? NARROW_WIDTH - 2 : PLOT.left - 8}`}
          />
          <path
            d={`M${TERMINATION_X} ${BUS.y} V${BUS.y + 12}`}
            className={styles.wire}
          />
          <rect
            x={TERMINATION_X - 4}
            y={BUS.y + 12}
            width={8}
            height={16}
            className={styles.box}
          />
          <path
            d={groundSymbol(TERMINATION_X, BUS.y + 28)}
            className={styles.wire}
          />
          <Label x={TERMINATION_X} y={BUS.y + 56} anchor="middle">
            75 Ω
          </Label>
          {narrow ? null : (
            <TracePlot
              {...PLOT}
              title="both decks added"
              values={summedLines(a!, b!)}
              scale={IRE_SCALE}
              format={ire}
              ends={['0', `${LINE_US.toFixed(1)} µs`]}
              along={alongRange(0, LINE_US, 'µs')}
              look={a!.swapped || b!.swapped ? 'alarm' : 'plain'}
            />
          )}
        </>
      )}
    </Diagram>
  )
}
