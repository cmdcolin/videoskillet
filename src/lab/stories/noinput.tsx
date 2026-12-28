import { useCallback, useEffect, useRef } from 'react'

import { ToggleButton } from '../../ui/LabDiagram'
import { benderAxis } from '../bender'
import { AT, pictureBoard, SHARE } from '../boardSpec'
import { withDrums } from '../drumMachine'
import { FEEDBACK_PEDALS } from '../feedbackPedals'
import { flagCodec } from '../hashParams'
import styles from '../lab.module.css'
import { PictureBoard } from '../PictureBoard'
import { between, SOCKETS, sweep } from '../picturePedals'
import { Range } from '../Range'
import { createTubeCamera, mixIn } from '../tubeCamera'
import { useHashState } from '../useHashState'
import { Pads, XYPad } from '../XYPad'

import type { Drums } from '../drumMachine'
import type { Format } from '../soundPicture'
import type { StoryProps } from '../story'
import type { Aim } from '../tubeCamera'
import type { PadPoint } from '../XYPad'

const BOARD = pictureBoard({
  id: 'noinput',
  pedals: FEEDBACK_PEDALS,
  under: SOCKETS,
  loop: false,
})

// Turned a few degrees and backed off a little, which winds the edges of the set
// into a spiral.
const POINTED: PadPoint = { x: 0.17, y: 0.55 }
const WIRED: PadPoint = { x: 0.15, y: 0.15 }

const TURN = benderAxis('upright', 'upside down')
const ZOOM = benderAxis('far off', 'close in')
const DETAIL = benderAxis('soft', 'sharp')
const HUE = benderAxis('colours stay', 'colours turn')

// The most of the picture on A that goes in. Past this it covers the feedback.
const MOST_LEAK = 0.6

// The turn is squared, because a few degrees make as much difference as a
// quarter turn does.
const aimOf = (
  at: PadPoint,
  wired: PadPoint,
  negative: boolean,
  mirror: boolean,
): Aim => ({
  turn: 180 * at.x ** 2,
  zoom: sweep(0.78, 1.1, at.y),
  detail: 1.2 * wired.x,
  hue: 90 * wired.y,
  colour: between(1.4, 1.8, wired.y),
  negative,
  mirror,
})

// A setting that also brings the effect back when it is off.
const waking =
  (wake: () => void) =>
  <T,>(set: (value: T) => void) =>
  (value: T) => {
    set(value)
    wake()
  }

export const NoinputPanel = withDrums(function Noinput(
  props: StoryProps & { drums: Drums },
) {
  const [at, setAt] = useHashState('aim', AT, POINTED)
  const [wired, setWired] = useHashState('wire', AT, WIRED)
  const [negative, setNegative] = useHashState('negative', flagCodec, false)
  const [mirror, setMirror] = useHashState('mirror', flagCodec, false)
  const [leak, setLeak] = useHashState('leak', SHARE, 0)

  const latest = { aim: aimOf(at, wired, negative, mirror), leak }
  const live = useRef(latest)
  useEffect(() => {
    live.current = latest
  })
  const camera = useCallback(({ wide, high }: Format) => {
    const look = createTubeCamera(wide, high)
    return (set: Uint8Array, picture: () => Uint8ClampedArray | null) => {
      const { aim, leak: share } = live.current
      const seen = look(set, aim)
      const plugged = share === 0 ? null : picture()
      return plugged === null ? seen : mixIn(seen, plugged, share * MOST_LEAK)
    }
  }, [])

  const controls = (wake: () => void) => {
    const on = waking(wake)
    return (
      <Pads>
        <XYPad
          label="Camera pad"
          title="Camera"
          x={TURN}
          y={ZOOM}
          at={at}
          home={POINTED}
          onMove={on(setAt)}
          onHome={() => setAt(POINTED)}
        />
        <XYPad
          label="Circuit pad"
          title="Its circuit"
          x={DETAIL}
          y={HUE}
          at={wired}
          home={WIRED}
          onMove={on(setWired)}
          onHome={() => setWired(WIRED)}
        />
      </Pads>
    )
  }

  const extra = (wake: () => void) => {
    const on = waking(wake)
    return (
      <>
        <div className={styles.drumKeys}>
          <ToggleButton
            label="Negative"
            pressed={negative}
            onChange={on(setNegative)}
          />
          <ToggleButton
            label="Mirror"
            pressed={mirror}
            onChange={on(setMirror)}
          />
        </div>
        <label className={styles.fader}>
          Mix in the picture
          <Range
            min={0}
            max={1}
            step={0.01}
            value={leak}
            onTurn={on(setLeak)}
          />
        </label>
      </>
    )
  }

  return (
    <PictureBoard
      {...props}
      board={BOARD}
      feedback={{ camera, controls, extra }}
    />
  )
})
