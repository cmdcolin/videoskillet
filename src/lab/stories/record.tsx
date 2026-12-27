import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react'

import { ToggleButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { withDrums } from '../drumMachine'
import { flagCodec, slugCodec } from '../hashParams'
import styles from '../lab.module.css'
import { PictureBoard, pictureBoard, SHARE } from '../PictureBoard'
import { PICTURE_PEDALS, SOCKETS, sweep } from '../picturePedals'
import { Platter } from '../Platter'
import { Range } from '../Range'
import { BPM, FRAMES, PER_BEAT, playRecord } from '../recordPlayer'
import { typing } from '../typing'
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
  bpm: BPM,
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

// How much of the last of the clip goes round, in frames. The keys sit in a row
// under the left hand, over those of the throws.
const LOOPS = [
  { slug: 'off', name: 'No loop', key: 'q', frames: null },
  { slug: 'all', name: 'All', key: 'w', frames: FRAMES },
  { slug: '4', name: '4 beats', key: 'e', frames: 4 * PER_BEAT },
  { slug: '2', name: '2 beats', key: 'r', frames: 2 * PER_BEAT },
  { slug: '1', name: '1 beat', key: 't', frames: PER_BEAT },
  { slug: 'still', name: 'Still', key: 'y', frames: 1 },
]
const LOOP = slugCodec(LOOPS.map(({ slug }) => slug))
const NO_LOOP = 0

// From one that hardly gives to one that lets the picture run to ribbons.
const beltOf = (loose: number) => sweep(70, 9, loose)
const BELT = 0.35

export const RecordPanel = withDrums(function Record(
  props: StoryProps & { drums: Drums },
) {
  const [speed, setSpeed] = useHashState('speed', SPEED, AT_33)
  const [loose, setLoose] = useHashState('belt', SHARE, BELT)
  const [looped, setLooped] = useHashState('loop', LOOP, NO_LOOP)
  const [bounce, setBounce] = useHashState('bounce', flagCodec, false)
  const [layer, setLayer] = useHashState('layer', flagCodec, false)

  const { frames } = LOOPS[looped]!
  const loop = useMemo(
    () => (frames === null ? null : { frames, bounce, layer }),
    [frames, bounce, layer],
  )
  const latest = { speed: SPEEDS[speed]!.speed, belt: beltOf(loose), loop }
  const live = useRef(latest)
  const deck = useRef<RecordPlayer>(null)
  useEffect(() => {
    live.current = latest
    deck.current?.turn(latest.speed)
    deck.current?.tighten(latest.belt)
  })
  useEffect(() => deck.current?.loop(loop), [loop])

  // A key pressed again lets its loop go.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey)
      return
    const at = LOOPS.findIndex(({ key }) => key === e.key.toLowerCase())
    if (at >= 0) setLooped(at === looped ? NO_LOOP : at)
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const platter = useRef<PlatterScreen>(null)

  const player = useCallback<typeof playPicture>((engine, bender, events) => {
    const record = playRecord(engine, bender, {
      ...events,
      onCut: (place, image) => platter.current?.cut(place, image),
      onTurn: turns => platter.current?.turnTo(turns),
    })
    record.turn(live.current.speed)
    record.tighten(live.current.belt)
    record.loop(live.current.loop)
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
      </div>
      <div className={styles.drumKeys}>
        <ToggleButtonGroup
          label="Loop"
          options={LOOPS.map(({ name }) => name)}
          value={looped}
          onChange={setLooped}
        />
        <ToggleButton
          label="Back and forth"
          pressed={bounce}
          disabled={frames === null}
          onChange={setBounce}
        />
        <ToggleButton
          label="Layer"
          pressed={layer}
          disabled={frames === null}
          onChange={setLayer}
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
