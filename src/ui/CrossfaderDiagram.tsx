import { potShares } from '../core/signal/pot'
import { sliderFor, snapToStep } from './controls'
import { useControlsApi } from './ControlsContext'
import { useReadings } from './diagram'
import { Diagram } from './DiagramParts'
import { alongRange } from './plotAlong'
import { PlotHandle } from './PlotHandle'
import { ToggleButtonGroup } from './ToggleButtonGroup'
import { TracePlot } from './TracePlot'
import { TuningRail } from './TuningRail'

const WIDTH = 340
const PLOT = { top: 22, bottom: 78 }
const LEFT_PLOT = { left: 28, right: 164 }
const RIGHT_PLOT = { left: 204, right: 336 }
const RAIL_Y = PLOT.bottom + 22
const HEIGHT = RAIL_Y + 20
const POINTS = 101
const PERCENT = { lo: 0, hi: 100, ticks: [0, 50, 100], reference: 0 }
const TRAVEL = { lo: 0, hi: 1 }
const TRAVEL_ENDS = { min: 0, max: 1 }
const HAND = { lo: 0, hi: 1 }
const NUDGE = 0.02

const travels = Array.from({ length: POINTS }, (_, i) => i / (POINTS - 1))
const POT = {
  share: travels.map(t => 100 * potShares(t).b),
  level: travels.map(t => {
    const { a, b } = potShares(t)
    return 100 * (a + b)
  }),
}
const STUDIO = {
  share: travels.map(t => 100 * t),
  level: travels.map(() => 100),
}
const MIXERS = ['Bare pot', 'Studio mixer']
const percent = (v: number) => `${v}%`

// The crossfader as the mixer wires it: one 1 kΩ track with A on one end, B on
// the other and the wiper out to the bus. The left plot is how much of B the
// wiper passes at each position, and the right plot is the total level it
// passes, which sags through the middle because each source loads the other.
// The switch swaps the pot for a studio mixer, which locks B to A and fades
// them as a straight dissolve at full level.
export function CrossfaderDrawing() {
  const r = useReadings(['mixPotPos', 'mixPotHand', 'bGenlock'])
  const { beginHand, writeControl } = useControlsApi()
  const studio = r.value('bGenlock') > 0.5
  const { share: shareOfB, level: totalLevel } = studio ? STUDIO : POT
  const choose = (mixer: number) => {
    writeControl('bGenlock', mixer)
    writeControl('mixPot', 1 - mixer)
  }
  const travel = r.value('mixPotPos')
  const hand = r.value('mixPotHand')
  const look = hand > 0 ? 'on' : 'plain'
  const wiper = (to: number) =>
    writeControl(
      'mixPotPos',
      snapToStep(sliderFor('mixPotPos'), Math.min(Math.max(to, 0), 1)),
    )
  const { left, right } = LEFT_PLOT
  return (
    <>
      <ToggleButtonGroup
        label="Mixer"
        options={MIXERS}
        value={studio ? 1 : 0}
        onChange={choose}
      />
      <Diagram width={WIDTH} height={HEIGHT} label="crossfader">
        {() => (
          <>
            <TracePlot
              {...LEFT_PLOT}
              {...PLOT}
              title={
                studio ? 'share of B in the mix' : 'share of B at the wiper'
              }
              values={shareOfB}
              scale={PERCENT}
              format={percent}
              ends={['A', 'B']}
              along={alongRange(0, 1, '')}
              look={look}
            />
            <TracePlot
              {...RIGHT_PLOT}
              {...PLOT}
              title={
                studio ? 'total level of the mix' : 'total level at the wiper'
              }
              values={totalLevel}
              scale={PERCENT}
              format={percent}
              ends={['A', 'B']}
              look={look}
            />
            <PlotHandle
              x={left + (right - left) * travel}
              y={
                PLOT.bottom -
                ((PLOT.bottom - PLOT.top) *
                  shareOfB[Math.round(travel * (POINTS - 1))]!) /
                  100
              }
              axis="x"
              label="crossfader wiper"
              reading={`${Math.round(travel * 100)}% toward B`}
              value={travel}
              range={TRAVEL_ENDS}
              onGrab={beginHand}
              onMove={at => wiper((at.x - left) / (right - left))}
              onNudge={dx => wiper(travel + dx * NUDGE)}
            />
            <TuningRail
              {...LEFT_PLOT}
              y={RAIL_Y}
              range={TRAVEL}
              control="mixPotPos"
              label="crossfader wiper rail"
              reading={`wiper ${Math.round(travel * 100)}% toward B`}
              nudge={NUDGE}
            />
            {studio ? null : (
              <TuningRail
                {...RIGHT_PLOT}
                y={RAIL_Y}
                range={HAND}
                control="mixPotHand"
                label="hand on the crossfader"
                reading={
                  hand === 0 ? 'hand off' : `hand ${Math.round(hand * 100)}%`
                }
                nudge={0.05}
              />
            )}
          </>
        )}
      </Diagram>
    </>
  )
}
