import { summedLines } from './cableModel'
import { sliderFor, snapToStep } from './controls'
import { useControlsApi } from './ControlsContext'
import { ire, useReadings } from './diagram'
import styles from './Diagram.module.css'
import { Diagram, Label, Pressable, Wire } from './DiagramParts'
import { alongRange } from './plotAlong'
import { PlotHandle } from './PlotHandle'
import { LINE_US } from './testLine'
import { TracePlot } from './TracePlot'
import { TuningRail } from './TuningRail'

import type { ControlKey } from '../core/controls'

const WIDTH = 340
const SWAP_X = 66
const JACK_X = 166
const POT_RAIL = { left: 92, right: 148 }
const BUS_X = 186
const BUS_Y = 62
const CLIP_DROP = 30
const PLOT = { left: 236, right: 334, top: 30, bottom: 94 }
const HEIGHT = 140
const IRE_SCALE = { lo: -100, hi: 200, ticks: [0, 100], reference: 0 }
const POT_RANGE = { lo: 0, hi: 3000 }
const WIRE_GAP = 8

const DECKS = [
  {
    name: 'deck A',
    y: 30,
    swap: 'aPolarity',
    clip: 'aConnector',
    pot: 'aPotOhms',
  },
  {
    name: 'deck B',
    y: 88,
    swap: 'bPolarity',
    clip: 'bConnector',
    pot: 'bPotOhms',
  },
] as const satisfies readonly {
  name: string
  y: number
  swap: ControlKey
  clip: ControlKey
  pot: ControlKey
}[]

const KEYS = DECKS.flatMap(d => [d.swap, d.clip, d.pot])

// Two decks clipped to the mixer's jacks with alligator leads. Each lead can be
// crossed, which swaps signal and ground and negates the whole waveform sync
// included, can hang loose off its jack so contact makes and breaks, and can
// have a pot clipped in series. The plot is what the bus adds up to if the two
// decks' lines landed on each other.
export function ClipLeadsDrawing() {
  const r = useReadings(KEYS)
  const { beginHand, writeControl } = useControlsApi()
  const set = (key: ControlKey, value: number) =>
    writeControl(key, snapToStep(sliderFor(key), value))
  const [a, b] = DECKS.map(deck => ({
    swapped: r.value(deck.swap) > 0.5,
    potOhms: r.value(deck.pot),
  }))
  return (
    <Diagram width={WIDTH} height={HEIGHT} label="alligator leads">
      {arrow => (
        <>
          {DECKS.map(deck => {
            const swapped = r.value(deck.swap) > 0.5
            const loose = r.value(deck.clip)
            const ohms = r.value(deck.pot)
            const { y } = deck
            const g = y + WIRE_GAP
            return (
              <g key={deck.name}>
                <Label x={0} y={y + 3} anchor="start">
                  {deck.name.replace('deck ', '')}
                </Label>
                <Wire
                  arrow={arrow}
                  look={swapped ? 'alarm' : 'plain'}
                  d={
                    swapped
                      ? `M34 ${y} H${SWAP_X - 10} L${SWAP_X + 10} ${g} H${JACK_X}`
                      : `M34 ${y} H${JACK_X}`
                  }
                />
                <Wire
                  arrow={arrow}
                  look="dash"
                  d={
                    swapped
                      ? `M34 ${g} H${SWAP_X - 10} L${SWAP_X + 10} ${y} H${JACK_X}`
                      : `M34 ${g} H${JACK_X}`
                  }
                />
                <Pressable
                  name={`${deck.name} swap`}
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
                    className={swapped ? styles.boxOn : styles.box}
                  />
                  <path
                    d={`M${SWAP_X - 3} ${y + WIRE_GAP / 2 - 3} l6 6 m0 -6 l-6 6`}
                    className={swapped ? styles.wireOn : styles.wire}
                  />
                </Pressable>
                <Label x={SWAP_X} y={y - 8} anchor="middle" on={swapped}>
                  {swapped ? 'crossed' : 'cross'}
                </Label>
                <TuningRail
                  {...POT_RAIL}
                  y={y + 28}
                  range={POT_RANGE}
                  control={deck.pot}
                  label={`${deck.name} pot`}
                  reading={ohms === 0 ? 'no pot' : `pot ${Math.round(ohms)} Ω`}
                  nudge={100}
                />
                <circle
                  cx={JACK_X}
                  cy={y + WIRE_GAP / 2}
                  r={7}
                  className={styles.box}
                />
                <path
                  d={`M${JACK_X - 6} ${g} L${JACK_X - 6} ${g + CLIP_DROP * loose}`}
                  className={loose > 0 ? styles.wireOn : styles.wire}
                />
                <PlotHandle
                  x={JACK_X - 6}
                  y={g + CLIP_DROP * loose}
                  axis="y"
                  label={`${deck.name} clip`}
                  reading={
                    loose === 0
                      ? 'clip tight'
                      : `clip ${Math.round(loose * 100)}% loose`
                  }
                  readout={false}
                  value={loose}
                  range={{ min: 0, max: 1 }}
                  onGrab={beginHand}
                  onMove={at => set(deck.clip, (at.y - g) / CLIP_DROP)}
                  onNudge={(_, dy) =>
                    set(deck.clip, Math.min(Math.max(loose - dy * 0.1, 0), 1))
                  }
                />
                <Wire
                  arrow={arrow}
                  d={`M${JACK_X + 7} ${y + WIRE_GAP / 2} H${BUS_X} V${BUS_Y - 4}`}
                />
              </g>
            )
          })}
          <circle cx={BUS_X} cy={BUS_Y} r={4} className={styles.boxOn} />
          <Wire arrow={arrow} d={`M${BUS_X + 4} ${BUS_Y} H${PLOT.left - 10}`} />
          <TracePlot
            {...PLOT}
            title="bus sum, IRE"
            values={summedLines(a!, b!)}
            scale={IRE_SCALE}
            format={ire}
            ends={['0', `${LINE_US.toFixed(1)} µs`]}
            along={alongRange(0, LINE_US, 'µs')}
            look={a!.swapped || b!.swapped ? 'alarm' : 'plain'}
          />
        </>
      )}
    </Diagram>
  )
}
