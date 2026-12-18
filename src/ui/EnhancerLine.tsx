import { ire } from './diagram'
import { Diagram } from './DiagramParts'
import { enhancedLine, howls, latches } from './enhancerModel'
import { alongRange } from './plotAlong'
import { LINE_US, PICTURE_BAND } from './testLine'
import { TracePlot } from './TracePlot'

import type { Controls } from '../core/controls'

const WIDTH = 340
const HEIGHT = 96
const IRE_SCALE = { lo: -130, hi: 230, ticks: [0, 100], reference: 0 }

// One line of a black picture with a white bar, as the bent enhancer sends it
// to the set: the ring after each edge, the black pulses the stabilizer stamps
// into the picture, or the level the snapping loop latches to. It is computed
// with the same model as the app's enhancer drawing, from the board the lab
// story is running.
export function EnhancerLine({ controls: c }: { controls: Controls }) {
  const e = {
    clampUs: c.enhClampUs,
    droopUs: c.enhDroopUs,
    peakMHz: c.enhPeakMHz,
    peakQ: c.enhPeakQ,
    peakBoost: c.enhPeakBoost,
    sync: c.enhSync,
    sliceIre: c.enhSliceIre,
    loopGain: c.enhLoopGain,
    loopUs: c.enhLoopUs,
  }
  return (
    <Diagram width={WIDTH} height={HEIGHT} label="line leaving the enhancer">
      {() => (
        <TracePlot
          left={24}
          right={WIDTH - 6}
          top={14}
          bottom={HEIGHT - 14}
          title="line leaving the box, IRE"
          values={enhancedLine(e)}
          scale={IRE_SCALE}
          format={ire}
          ends={['0', `${LINE_US.toFixed(1)} µs`]}
          along={alongRange(0, LINE_US, 'µs')}
          band={PICTURE_BAND}
          look={howls(e) || latches(e) ? 'alarm' : 'on'}
        />
      )}
    </Diagram>
  )
}
