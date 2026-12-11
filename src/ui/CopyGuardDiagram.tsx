import { MACROVISION_IRE } from '../core/signal/constants'
import { RasterPanel } from './BandLane'
import styles from './CableDiagram.module.css'
import { guardLine, GUARD_ROWS, stripeBands } from './cableModel'
import { ire, useReadings } from './diagram'
import { Diagram } from './DiagramParts'
import { alongRange } from './plotAlong'
import { CABLE_OPENS } from './schematicKeys'
import { LINE_US } from './testLine'
import { TracePlot } from './TracePlot'
import { TuningRail } from './TuningRail'

const WIDTH = 340
const PLOT = { top: 22, bottom: 78 }
const LEFT_PLOT = { left: 28, right: 164 }
const RIGHT_PLOT = { left: 200, right: 336 }
const RAIL_Y = PLOT.bottom + 22
const HEIGHT = RAIL_Y + 20
const IRE_SCALE = { lo: -60, hi: 180, ticks: [0, 100], reference: 0 }
const PULSE_RAIL = { lo: 0, hi: 1 }
const STRIPE_RAIL = { lo: 0, hi: 180 }

// What a protected pressing carries and what it does to the set. The line on
// the left is one of the vertical-interval lines the pulses are stamped on,
// and the frame on the right marks those lines and the bands of picture lines
// whose burst is turned.
export function CopyGuardDrawing() {
  const r = useReadings(CABLE_OPENS.guard)
  const strength = r.value('macrovision')
  const turn = r.value('mvStripeDeg')
  const stripes = stripeBands(turn)
  return (
    <Diagram width={WIDTH} height={HEIGHT} label="copy protection">
      {() => (
        <>
          <TracePlot
            {...LEFT_PLOT}
            {...PLOT}
            title="vertical-interval line, IRE"
            values={guardLine(strength)}
            scale={IRE_SCALE}
            format={ire}
            ends={['0', `${LINE_US.toFixed(1)} µs`]}
            along={alongRange(0, LINE_US, 'µs')}
            look={strength > 0 ? 'on' : 'plain'}
          />
          <RasterPanel
            {...RIGHT_PLOT}
            {...PLOT}
            title="one frame, example"
            lanes={[
              {
                name: 'pulses',
                span: [0, 0.45],
                on: strength > 0,
                layers:
                  strength > 0
                    ? [{ bands: [GUARD_ROWS], className: styles.guard! }]
                    : [],
              },
              {
                name: 'stripes',
                span: [0.55, 1],
                on: strength > 0 && turn > 0,
                layers: [{ bands: stripes, className: styles.stripe! }],
              },
            ]}
          />
          <TuningRail
            {...LEFT_PLOT}
            y={RAIL_Y}
            range={PULSE_RAIL}
            control="macrovision"
            label="pulse level"
            reading={`pulses ${Math.round(MACROVISION_IRE * strength)} IRE`}
            nudge={0.05}
          />
          <TuningRail
            {...RIGHT_PLOT}
            y={RAIL_Y}
            range={STRIPE_RAIL}
            control="mvStripeDeg"
            label="burst turn"
            reading={`burst turned ${Math.round(turn)}°`}
            nudge={5}
          />
        </>
      )}
    </Diagram>
  )
}
