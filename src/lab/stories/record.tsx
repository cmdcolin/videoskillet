import { useCallback, useEffect, useRef, useState } from 'react'

import { ToggleButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { withDrums } from '../drumMachine'
import { flagCodec, slugCodec } from '../hashParams'
import styles from '../lab.module.css'
import { PictureBoard, pictureBoard, SHARE } from '../PictureBoard'
import { PICTURE_PEDALS, SOCKETS, sweep } from '../picturePedals'
import { Platter } from '../Platter'
import { Range } from '../Range'
import { playRecord } from '../recordPlayer'
import { useHashState } from '../useHashState'

import type { Drums } from '../drumMachine'
import type { playPicture } from '../picturePlayer'
import type { PlatterScreen } from '../Platter'
import type { RecordPlayer } from '../recordPlayer'
import type { StoryProps } from '../story'

const BOARD = pictureBoard({
  id: 'record',
  pedals: PICTURE_PEDALS,
  under: SOCKETS,
  loop: false,
  // A pedal on from the start would hide what a scratch does.
  firstOn: [],
})

const SPEEDS = [
  { slug: 'back', name: 'Backwards', speed: -1 },
  { slug: 'stop', name: 'Stop', speed: 0 },
  { slug: '16', name: '16', speed: 16.7 / 33.3 },
  { slug: '33', name: '33', speed: 1 },
  { slug: '45', name: '45', speed: 45 / 33.3 },
  { slug: '78', name: '78', speed: 78 / 33.3 },
]
const SPEED = slugCodec(SPEEDS.map(({ slug }) => slug))
const AT_33 = SPEEDS.findIndex(({ slug }) => slug === '33')

// From one that hardly gives to one that lets the picture run to ribbons.
const beltOf = (loose: number) => sweep(70, 9, loose)
const BELT = 0.35

export const RecordPanel = withDrums(function Record(
  props: StoryProps & { drums: Drums },
) {
  const [speed, setSpeed] = useHashState('speed', SPEED, AT_33)
  const [loose, setLoose] = useHashState('belt', SHARE, BELT)
  const [cutting, setCutting] = useHashState('cut', flagCodec, true)

  const latest = { speed: SPEEDS[speed]!.speed, belt: beltOf(loose), cutting }
  const live = useRef(latest)
  const deck = useRef<RecordPlayer>(null)
  useEffect(() => {
    live.current = latest
    deck.current?.turn(latest.speed)
    deck.current?.tighten(latest.belt)
    deck.current?.cut(latest.cutting)
  })
  const platter = useRef<PlatterScreen>(null)

  const player = useCallback<typeof playPicture>((engine, bender, events) => {
    const record = playRecord(engine, bender, {
      ...events,
      onCut: (place, image) => platter.current?.cut(place, image),
      onTurn: turns => platter.current?.turnTo(turns),
    })
    record.turn(live.current.speed)
    record.tighten(live.current.belt)
    record.cut(live.current.cutting)
    deck.current = record
    return {
      ...record,
      stop: () => {
        deck.current = null
        record.stop()
      },
    }
  }, [])

  const [verbs] = useState(() => ({
    scratch: (turns: number | null) => deck.current?.hand(turns),
  }))

  const controls = (wake: () => void) => (
    <>
      <Platter
        ref={platter}
        onHand={by => {
          deck.current?.hand(by)
          if (by === 0) wake()
        }}
      />
      <div className={styles.drumKeys}>
        <ToggleButtonGroup
          label="Speed"
          options={SPEEDS.map(({ name }) => name)}
          value={speed}
          onChange={setSpeed}
        />
        <ToggleButton
          label="Keep cutting"
          pressed={cutting}
          onChange={setCutting}
        />
      </div>
      <label className={styles.fader}>
        Loosen the belt
        <Range min={0} max={1} step={0.01} value={loose} onTurn={setLoose} />
      </label>
    </>
  )

  return (
    <PictureBoard {...props} board={BOARD} rig={{ player, verbs, controls }} />
  )
})
