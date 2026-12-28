import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { clamp01 } from '../core/math'
import { Button, ToggleButton } from '../ui/LabDiagram'
import { benderAxis } from './bender'
import { FIRST_BOARD } from './benderTunes'
import { BENDER } from './drumMachine'
import { numberCodec, pointCodec } from './hashParams'
import styles from './lab.module.css'
import { labApi } from './labApi'
import { keepLap, NO_LAPS } from './laps'
import { wear } from './looks'
import { Extra, useMore } from './more'
import { useNotice } from './notice'
import { playPicture, scanOf } from './picturePlayer'
import { Range } from './Range'
import { Reel } from './Reel'
import { useReport } from './report'
import { Scope } from './Scope'
import { createTrace } from './soundTrace'
import { Throws } from './throws'
import { typing } from './typing'
import { useHashState } from './useHashState'
import { XYPad } from './XYPad'

import type { Bender, Drum, Settings } from './bender'
import type { Drums } from './drumMachine'
import type { Codec } from './hashParams'
import type { PedalsApi } from './labApi'
import type { PicturePedal } from './picturePedals'
import type { PicturePlayer, PlayerEvents } from './picturePlayer'
import type { ScopeScreen } from './Scope'
import type { StoryProps } from './story'
import type { Throw } from './throws'
import type { PadPoint } from './XYPad'
import type { ReactNode } from 'react'

// A set in good shape, with a little glow and colour. A heavier look buries what
// the pedals do.
const LOOK = {
  patch: { chromaGain: 1.2, crtSat: 1.15, crtBloom: 0.25, crtHalation: 0.2 },
}

// The kit's clock, which the throws keep time by. Each row of the beat is a bar
// of sixteenths, with the first in the highest bit.
const KIT = { drumBpm: 126 }
const BEAT = {
  drumKick: 0b1000_1000_1000_1000,
  drumHat: 0b0010_0010_0010_0010,
  drumClap: 0b0000_1000_0000_1000,
}

const DRUMS: readonly { name: string; drum: Drum }[] = [
  { name: 'Kick', drum: 'kick' },
  { name: 'Clap', drum: 'clap' },
]

// A picture is a harsh buzz to listen to.
const QUIET = 0.3

const NOT_SHARED =
  'The site this picture is from does not let this page read it, so it cannot be played as a sound. Pick another picture.'

const homeOf = ({ start: [x, y] }: PicturePedal): PadPoint => ({ x, y })

type Pads = Readonly<Record<string, PadPoint>>

const padOf = (pads: Pads, pedal: PicturePedal) =>
  pads[pedal.id] ?? homeOf(pedal)

// The pedals on once `id` has gone on or off, or the other way to how it was.
const stomped = (
  on: readonly string[],
  id: string,
  to = !on.includes(id),
): readonly string[] =>
  on.includes(id) === to
    ? on
    : to
      ? [...on, id]
      : on.filter(other => other !== id)

export const SHARE = numberCodec(0, 1)
export const AT = pointCodec(SHARE, SHARE)
const AT_START: Pads = {}

// What an experiment puts the picture through. With `loop` one frame goes round
// on a tape and through the pedals again on every lap.
export interface PictureBoardSpec {
  id: string
  pedals: readonly PicturePedal[]
  // bender's settings under those of the pedals.
  under: Settings
  loop: boolean
}

export const pictureBoard = ({ id, pedals, under, loop }: PictureBoardSpec) => {
  const named = new Map(pedals.map(pedal => [pedal.id, pedal]))
  // The pedals that are on, in the order they went on: `on=boing,comb`. A link
  // that names a pedal the page no longer has opens the others.
  const onCodec: Codec<readonly string[]> = {
    read: text => [...new Set(text.split(','))].filter(p => named.has(p)),
    write: on => on.join(','),
  }
  // Where each pad stands that is off its start:
  // `pads=boing:0.2,0.4;comb:0.5,1`.
  const padsCodec: Codec<Pads> = {
    read: text =>
      Object.fromEntries(
        text.split(';').flatMap(pair => {
          const [pedal = '', at = ''] = pair.split(':')
          const point = AT.read(at)
          return point !== null && named.has(pedal) ? [[pedal, point]] : []
        }),
      ),
    write: pads =>
      pedals
        .flatMap(pedal => {
          const at = AT.write(padOf(pads, pedal))
          return at === AT.write(homeOf(pedal)) ? [] : [`${pedal.id}:${at}`]
        })
        .join(';'),
  }
  return {
    id,
    pedals,
    loop,
    onCodec,
    padsCodec,
    firstOn: [pedals[0]!.id],
    pedalNamed: (name: string) => {
      const pedal = named.get(name)
      if (pedal === undefined)
        throw new Error(
          `No pedal "${name}": pedals are ${[...named.keys()].join(', ')}`,
        )
      return pedal
    },
    settings: (on: readonly string[], pads: Pads, beat: boolean): Settings => ({
      ...under,
      ...KIT,
      ...(beat ? BEAT : {}),
      ...Object.fromEntries(
        pedals
          .filter(pedal => on.includes(pedal.id))
          .flatMap(pedal => {
            const { x, y } = padOf(pads, pedal)
            return Object.entries(pedal.patch(x, y))
          }),
      ),
    }),
  }
}

// bender's own throws, by the name bender has for each. The picture is in the
// sound, so they need no fault of the set's beside them.
const THROWS = [
  { name: 'Stutter', key: 'a', held: 'stutter' },
  { name: 'Brake', key: 's', held: 'stop' },
  { name: 'Spin', key: 'd', held: 'spin' },
  { name: 'Crash', key: 'g', held: 'crash' },
] as const
const throwsOn = (bender: Bender): readonly Throw[] =>
  THROWS.map(({ name, key, held }) => ({
    name,
    key,
    peak: {},
    frames: 2,
    hold: () => bender.hold(held),
  }))

// How many pedals show before More controls is pressed, besides any that is on and
// the one whose pad is in view.
const OUT_FRONT = 4

// The number key that stomps a pedal, for as many as there are keys.
const keyOf = (index: number) => (index < 9 ? `${index + 1}` : undefined)

// A camera on the set, which plays with no picture on A.
export interface Feedback {
  // The same function for as long as the page is up.
  camera: NonNullable<PlayerEvents['camera']>
  // The camera's own controls. `wake` brings the effect back when it is off.
  controls: (wake: () => void) => ReactNode
  // The ones More controls brings out.
  extra?: (wake: () => void) => ReactNode
}

export function PictureBoard({
  board,
  engine,
  onWhack,
  plain = false,
  drums,
  feedback,
}: StoryProps & {
  drums: Drums
  board: ReturnType<typeof pictureBoard>
  feedback?: Feedback
}) {
  const { id: story, pedals, loop, settings } = board
  const { bender } = drums
  const more = useMore()
  const camera = feedback?.camera
  const warn = useNotice()
  const report = useReport()
  const [on, setOn] = useHashState('on', board.onCodec, board.firstOn)
  const [pads, setPads] = useHashState('pads', board.padsCodec, AT_START)
  const [shown, setShown] = useState(() => on.at(-1) ?? pedals[0]!.id)
  const [beat, setBeat] = useState(false)
  const [loudness, setLoudness] = useState(QUIET)
  const again = loop || camera !== undefined
  const playing = drums.playing === BENDER
  const play = () => {
    if (!playing) drums.toggleTrack(BENDER)
  }
  const stop = () => {
    if (playing) drums.stop()
  }

  // bender has this page's settings on from here to when the reader leaves. A
  // tune it was playing stops as they come, because the picture waits to be
  // started, and the tune is back on the board once they have gone. An edited
  // address opens the page again with the picture still playing.
  const hush = useEffectEvent(stop)
  useEffect(() => {
    const was = bender.board()
    const arrived = 'tune' in was
    if (arrived) hush()
    return () => {
      bender.setLoudness(1)
      if (labApi.story() === story) return
      hush()
      bender.put(arrived ? was : FIRST_BOARD)
    }
  }, [bender, story])

  useEffect(() => {
    bender.put({ patch: settings(on, pads, beat) })
  }, [bender, settings, on, pads, beat])

  useEffect(() => bender.setLoudness(loudness), [bender, loudness])

  useEffect(() => wear(engine, LOOK), [engine])

  // The engine is fetched on the first press, and its first report says that
  // the sound has begun.
  const [sounding, setSounding] = useState(
    () => bender.now() !== null && 'patch' in bender.board(),
  )
  useEffect(
    () => bender.onReport(heard => setSounding(heard !== null)),
    [bender],
  )

  const scope = useRef<ScopeScreen>(null)
  const player = useRef<PicturePlayer>(null)
  const [laps, setLaps] = useState(NO_LAPS)
  useEffect(() => {
    if (!sounding || plain) return undefined
    const screen = scope.current
    const pointed = camera === undefined ? {} : { camera }
    const { sampleRate } = engine.audioState.context()
    const trace = createTrace(scanOf(pointed, sampleRate))
    const picture = playPicture(engine, bender, {
      report,
      onRefused: () => warn(NOT_SHARED),
      ...pointed,
      ...(loop
        ? { onLap: image => setLaps(now => keepLap(now, image)) }
        : {
            onSound: l => {
              const wave = trace(l)
              if (wave !== null) screen?.show(wave)
            },
          }),
    })
    player.current = picture
    return () => {
      player.current = null
      picture.stop()
      setLaps(NO_LAPS)
      screen?.show(null)
    }
  }, [engine, bender, sounding, plain, loop, camera, report, warn])

  // Puts the picture on the tape again from the start, or as it was on a lap. A
  // camera starts again from a black set.
  const take = (image?: ImageData) => {
    play()
    setLaps(NO_LAPS)
    player.current?.take(image)
  }

  // A pedal touched while the effect is off brings it back, as a write to the
  // set's own controls does on the other experiments.
  const wake = () => {
    if (plain) wear(engine, LOOK)
  }
  const turn = (id: string, to?: boolean) => {
    setOn(now => stomped(now, id, to))
    wake()
  }
  // A recorded move plays on a pad that is out of view, so a move leaves the pad
  // in view as it is.
  const move = (id: string, at: PadPoint) => {
    setPads(now => ({ ...now, [id]: at }))
    turn(id, true)
  }
  const stomp = (id: string, to?: boolean) => {
    setShown(id)
    turn(id, to)
  }

  const strike = (drum: Drum) => {
    play()
    bender.strike(drum)
  }
  useEffect(() => onWhack(drums.thump))

  // bender opens a link with nothing to play through the pedals, so the link has
  // the beat on whether it is on here or not.
  const link = () => {
    bender.put({ patch: settings(on, pads, true) })
    const address = bender.link()
    bender.put({ patch: settings(on, pads, beat) })
    return address
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey)
      return
    const pedal = pedals[Number(e.key) - 1]
    if (pedal !== undefined) stomp(pedal.id)
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const latest = {
    on,
    pads,
    playing,
    play,
    stop,
    stomp,
    move,
    strike,
    link,
    take,
  }
  const live = useRef(latest)
  useEffect(() => {
    live.current = latest
  })
  useEffect(() => {
    const verbs: PedalsApi = {
      describe: () => ({
        pedals: pedals.map(pedal => ({
          id: pedal.id,
          name: pedal.name,
          kind: pedal.kind,
          across: pedal.across,
          up: pedal.up,
          on: live.current.on.includes(pedal.id),
          pad: padOf(live.current.pads, pedal),
        })),
        playing: live.current.playing,
        link: live.current.link(),
      }),
      play: () => live.current.play(),
      stop: () => live.current.stop(),
      stomp: (id, to) => live.current.stomp(board.pedalNamed(id).id, to),
      pad: (id, x, y) => {
        live.current.stomp(board.pedalNamed(id).id, true)
        live.current.move(id, { x: clamp01(x), y: clamp01(y) })
      },
      strike: drum => live.current.strike(drum),
      ...(again ? { take: () => live.current.take() } : {}),
    }
    labApi.pedals = verbs
    return () => {
      if (labApi.pedals === verbs) labApi.pedals = undefined
    }
  }, [board, pedals, again])

  return (
    <div className={styles.booth}>
      <div className={styles.drumKeys}>
        <button
          type="button"
          className={styles.playKey}
          onClick={playing ? stop : play}
        >
          {!playing ? 'Play' : sounding ? 'Stop' : 'Loading the sound…'}
        </button>
        {again ? (
          <button
            type="button"
            className={styles.playKey}
            onClick={() => take()}
          >
            {loop ? 'Start the picture again' : 'Start again from black'}
          </button>
        ) : null}
      </div>
      {feedback?.controls(wake)}
      <div className={styles.stompboxes} role="group" aria-label="Pedals">
        {pedals.map(({ id, name, kind }, i) =>
          more || i < OUT_FRONT || on.includes(id) || id === shown ? (
            <button
              key={id}
              type="button"
              className={styles.stompbox}
              aria-pressed={on.includes(id)}
              aria-keyshortcuts={keyOf(i)}
              data-shown={id === shown}
              onClick={() => stomp(id)}
            >
              <span className={styles.stompLamp} aria-hidden="true" />
              <kbd aria-hidden="true">{keyOf(i)}</kbd>
              <b>{name}</b>
              <span>{kind}</span>
            </button>
          ) : null,
        )}
      </div>
      {pedals.map(pedal => (
        // Each pad stays up while another is in view, so a move recorded on it
        // plays on.
        <div
          key={pedal.id}
          className={styles.pedalPad}
          hidden={pedal.id !== shown}
        >
          <p className={styles.padTitle}>{pedal.name}</p>
          <XYPad
            label={`${pedal.name} pad`}
            x={benderAxis(...pedal.across)}
            y={benderAxis(...pedal.up)}
            at={padOf(pads, pedal)}
            home={homeOf(pedal)}
            lit={on.includes(pedal.id)}
            onMove={at => move(pedal.id, at)}
            onHome={() =>
              setPads(now => ({ ...now, [pedal.id]: homeOf(pedal) }))
            }
          />
        </div>
      ))}
      <Throws engine={engine} throws={throwsOn(bender)} />
      {loop ? <Reel laps={laps} onPick={take} /> : null}
      <Extra>
        {feedback?.extra?.(wake)}
        <div className={styles.drumKeys}>
          {DRUMS.map(({ name, drum }) => (
            <button
              key={drum}
              type="button"
              className={styles.playKey}
              onClick={() => strike(drum)}
            >
              {name}
            </button>
          ))}
          <ToggleButton label="Beat" pressed={beat} onChange={setBeat} />
        </div>
        <label className={styles.fader}>
          Loudness
          <Range
            min={0}
            max={1}
            step={0.01}
            value={loudness}
            onTurn={setLoudness}
          />
        </label>
        {loop ? null : (
          <Scope ref={scope} caption="Two lines of the picture, as sound" />
        )}
        <div className={styles.row}>
          <Button
            type="button"
            disabled={!sounding}
            onClick={() => window.open(link(), '_blank', 'noopener')}
          >
            Open these pedals in Bender
          </Button>
        </div>
      </Extra>
    </div>
  )
}
