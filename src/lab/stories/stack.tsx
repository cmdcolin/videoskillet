import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { clamp } from '../../core/math'
import { Button, ToggleButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { cameraOnB, useDeckB } from '../deck'
import { PlayKey } from '../DrumKeys'
import { withDrums } from '../drumMachine'
import { keepParam, readParam, slugCodec } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { wobble } from '../looks'
import { Extra } from '../more'
import { useMore } from '../moreContext'
import { useNotice } from '../notice'
import {
  ACTIVE_LINES,
  ACTIVE_US,
  DECK_AXLES,
  deckPlace,
  deckTo,
  MAGNET_AXLES,
  magnetPlace,
  magnetTo,
  usePlaceLoop,
} from '../placeLoop'
import { holds, useReopened } from '../reopened'
import { ResetPlace } from '../ResetPlace'
import { boardFrom, boardParam } from '../sessionLink'
import { SLOW_TAPE, useSlowTape } from '../slowTape'
import {
  anyDancer,
  anyOn,
  boardOf,
  CIRCUITS,
  FILLS,
  flipped,
  limitsOf,
  onCodec,
  STACKS,
} from '../stacks'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { usePress } from '../usePress'
import { Pads, XYPad } from '../XYPad'
import { PUNCH } from './kickStamp'

import type { ControlKey, Controls } from '../../core/controls'
import type { Drums } from '../drumMachine'
import type { On } from '../stacks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const THROWS: readonly Throw[] = [
  {
    // The camera's picture of the screen fills round the dancer, so whatever is
    // behind her flies out from the middle, and the magnifier goes in with it.
    name: 'Crash zoom',
    key: 's',
    peak: {
      fbMix: 1,
      fbGain: 0.75,
      fbZoom: 1.2,
      fbRotateDeg: -6,
      fbFocus: 0.3,
      fbHalo: 1.8,
      fbHaloPx: 20,
      bKeyFill: 0,
      crtZoom: 2.2,
    },
    frames: 12,
  },
  {
    // The outline is thick, so the detector has more of her to tear.
    name: 'Shred',
    key: 'd',
    peak: {
      misfireMode: 1,
      misfireLevelIre: 46,
      relockPull: 1,
      tbJitterNs: 4000,
      bKeyEdgeUs: 3,
    },
    frames: 10,
  },
  {
    name: 'Drop the hold',
    key: 'g',
    peak: { vFreqHz: 56, vHold: 0.05, hDetuneHz: 260, hHold: 0.08 },
    frames: 16,
  },
]

// While a sound plays, each kick drags the dancer sideways, throws the camera
// loop outward and punches the picture in.
const KICKED = [
  wobble(1, 'hvSagUs', 'hit', 1, 0.3, [0, 90]),
  wobble(2, 'fbZoom', 'hit', 1, 0.03, [0.85, 1.3]),
  PUNCH,
]

// A knock on the cabinet shakes the set off its hold, to either side.
const knocked = () => ({
  hDetuneHz: either() * between(180, 280),
  hHold: 0.08,
  vFreqHz: 60 + either() * between(2, 4),
  vHold: 0.05,
  hvSagUs: 70,
})

const PRESET = slugCodec(STACKS.map(s => s.slug))

// A person's outline from the segmenter, for the reader's own picture on B.
const BY_PERSON = { bKeySource: 1, bKeyClip: 0.6, bKeySoft: 0.02 }

const PLACED: readonly ControlKey[] = ['magX', 'magY', 'bHPosUs', 'bVPosLines']

const placesOf = (board: Controls): Partial<Controls> =>
  Object.fromEntries(PLACED.map(key => [key, board[key]]))

// Where the reader dragged the magnet and the dancer, kept in the address.
const placesInHash = () => {
  const at = readParam('at')
  return at === null ? {} : placesOf(boardFrom(at))
}

const placeOn = (axis: PadAxis, board: Controls) =>
  clamp(board[axis.key], ...limitsOf(axis))

// The circuits that run on the signal, and then what is behind the dancer.
const FAULTS = CIRCUITS.filter(c => !c.fill)
const JOYSTICKS = [...FAULTS, ...FILLS]
// How many of their joysticks show before More controls is pressed.
const OUT_FRONT = 3

// A board Undo goes back to. Its dancer is null while something else is on B.
interface Before {
  on: On
  chosen: number
  dancer: number | null
}
const MOST_UNDOS = 50

const unit = (v: number) => clamp(v, 0, 1)

const StackBoothWithDrums = withDrums(function StackBooth({
  engine,
  onWhack,
  drums,
}: StoryProps & { drums: Drums }) {
  const deck = useDeckB()
  const notice = useNotice()
  const [chosen, setChosen] = useHashState('preset', PRESET, 0)
  const [on, setOn] = useHashState('on', onCodec, STACKS[chosen]!.on)
  const reopened = useReopened()
  const own =
    deck.spec?.kind === 'camera' || deck.spec?.kind === 'file'
      ? deck.spec
      : null
  const slow = useSlowTape()
  const board = {
    ...boardOf(on),
    ...(own === null ? {} : BY_PERSON),
    ...(slow && 'tape' in on ? SLOW_TAPE : {}),
  }
  const [lost, setLost] = useState(
    () =>
      reopened && !holds(engine.getControls(), board, [...PLACED, 'timeScale']),
  )
  // Counts the picks, so picking the preset already chosen puts it on again.
  const [take, setTake] = useState(0)
  useJolt({ engine, onWhack }, knocked)

  const dance = (dancer: number) => {
    if (own === null) deck.set({ kind: 'clip', clip: dancer })
  }
  // What each circuit was set to when it last went out, so switching one off
  // and on again puts it back as it was.
  const set = useRef<On>({})
  const putOn = (next: On) => {
    set.current = {}
    setOn(next)
    setLost(false)
    setTake(n => n + 1)
  }
  const [past, setPast] = useState<readonly Before[]>([])
  // Undo comes in with the first change, and stays.
  const [undone, setUndone] = useState(false)
  const keep = () => {
    const dancer = deck.spec?.kind === 'clip' ? deck.spec.clip : null
    setPast(all => [...all, { on, chosen, dancer }].slice(-MOST_UNDOS))
  }
  const undo = () => {
    const last = past.at(-1)
    if (last === undefined) return
    setUndone(true)
    setPast(past.slice(0, -1))
    setChosen(last.chosen)
    putOn(last.on)
    if (last.dancer !== null) dance(last.dancer)
  }
  const pick = (index: number) => {
    keep()
    setChosen(index)
    putOn(STACKS[index]!.on)
    dance(STACKS[index]!.dancer)
  }
  const flip = (slug: string) => {
    keep()
    set.current = { ...set.current, ...on }
    setOn(flipped(on, slug, set.current[slug] ?? STACKS[chosen]!.on[slug]))
    setLost(false)
  }

  useEffect(() => {
    // An address with a picture on B comes back with it.
    if (!reopened && readParam('b') === null) dance(STACKS[chosen]!.dancer)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  // A preset puts the magnet where it belongs, and clears the copies the last
  // dancer left.
  const placed = useRef(-1)
  useEffect(() => {
    if (lost) return
    engine.applyControls({
      ...board,
      ...(placed.current === take
        ? placesOf(engine.getControls())
        : placed.current < 0
          ? placesInHash()
          : {}),
    })
    engine.setModSlots(KICKED)
    if (placed.current !== take) engine.retakeFreeze()
    placed.current = take
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, on, take, own?.kind, slow])

  useEffect(() => {
    const keepPlaces = () => {
      const at = boardParam({
        ...DEFAULT_CONTROLS,
        ...placesOf(engine.getControls()),
      })
      keepParam(
        'at',
        at === boardParam({ ...DEFAULT_CONTROLS, ...placesOf(boardOf(on)) })
          ? null
          : at,
      )
    }
    return engine.subscribeControls(keepPlaces)
  }, [engine, on])

  const asPicked =
    !lost && onCodec.write(on) === onCodec.write(STACKS[chosen]!.on)
  const fill = FILLS.findIndex(c => c.slug in on)
  const more = useMore()
  const sticks = JOYSTICKS.filter(c => c.slug in on)
  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <ToggleButtonGroup
          label="Preset"
          options={STACKS.map(s => s.name)}
          value={asPicked ? chosen : -1}
          onChange={pick}
        />
        <Button
          type="button"
          onClick={() => {
            keep()
            putOn(anyOn())
            dance(anyDancer())
          }}
        >
          Randomize
        </Button>
        {past.length === 0 && !undone ? null : (
          <Button type="button" disabled={past.length === 0} onClick={undo}>
            Undo
          </Button>
        )}
      </div>
      <Pads>
        {sticks.map((circuit, i) => {
          const { slug, name, x, y } = circuit
          const preset = STACKS[chosen]!.on[slug] ?? {}
          const stock = boardOf({ [slug]: preset })
          return (
            <XYPad
              key={slug}
              label={`${name} joystick`}
              title={name}
              leads={i === 0}
              folded={!more && i >= OUT_FRONT}
              x={x}
              y={y}
              at={{ x: placeOn(x, board), y: placeOn(y, board) }}
              home={{ x: placeOn(x, stock), y: placeOn(y, stock) }}
              onHome={() => {
                setOn(now => ({ ...now, [slug]: preset }))
                setLost(false)
              }}
              onMove={to => {
                setOn(now => ({
                  ...now,
                  [slug]: { ...now[slug], [x.key]: to.x, [y.key]: to.y },
                }))
                setLost(false)
              }}
            />
          )
        })}
      </Pads>
      <ResetPlace
        engine={engine}
        of={'magnet' in on ? 'magnet' : 'dancer'}
        from={placeOf}
        axles={'magnet' in on ? MAGNET_AXLES : DECK_AXLES}
        label="Reset position"
        folded={!more}
        home={Object.fromEntries(PLACED.map(key => [key, board[key]]))}
      />
      <Throws engine={engine} throws={THROWS} />
      {lost ? <Changed onPutBack={() => putOn(on)} /> : null}
      <Extra>
        <div className={styles.row} role="group" aria-label="Circuits">
          {FAULTS.map(({ slug, name }) => (
            <ToggleButton
              key={slug}
              label={name}
              pressed={slug in on}
              onChange={() => flip(slug)}
            />
          ))}
        </div>
        <div className={styles.row}>
          <span className={styles.lineLabel} aria-hidden="true">
            Behind
          </span>
          <ToggleButtonGroup
            label="Behind the dancer"
            options={['Picture', ...FILLS.map(c => c.name)]}
            value={fill + 1}
            onChange={i => {
              const next = FILLS[i - 1] ?? FILLS[fill]
              if (next !== undefined && i !== fill + 1) flip(next.slug)
            }}
          />
        </div>
        <div className={styles.row}>
          <p className={styles.stickHint}>
            Drag the picture to move{' '}
            {'magnet' in on ? 'the magnet' : 'the dancer'}.
          </p>
        </div>
        <div className={styles.row}>
          <Button
            type="button"
            onClick={() => {
              if (own === null) cameraOnB(deck, 'person', notice)
              else deck.set({ kind: 'clip', clip: STACKS[chosen]!.dancer })
            }}
          >
            {own === null ? 'Dance in it yourself' : 'Bring back the dancer'}
          </Button>
          <PlayKey drums={drums} />
        </div>
      </Extra>
    </div>
  )
})

export function StackPanel(props: StoryProps) {
  return <StackBoothWithDrums {...props} />
}

const NUDGE = 0.02

const placeOf = (board: Controls) =>
  board.magField === 0 ? deckPlace(board) : magnetPlace(board)

// Dragging the picture carries the magnet while it is on, and the dancer while
// it is off.
export function StackStage({ engine }: StoryProps) {
  const loop = usePlaceLoop(engine, to =>
    engine.applyControls(
      engine.getControls().magField === 0 ? deckTo(to) : magnetTo(to),
    ),
  )
  // Moves what the hand has, and tells the recorder where it went.
  const byHand = (patch: Partial<Controls>) => {
    engine.applyControls(patch)
    loop.hand(placeOf(engine.getControls()))
  }
  const from = useRef<{ x: number; y: number; h: number; v: number } | null>(
    null,
  )
  const { ref, handlers } = usePress<HTMLDivElement>({
    down: (hand, el) => {
      loop.hand(placeOf(engine.getControls()))
      const { bHPosUs, bVPosLines, magField } = engine.getControls()
      from.current = {
        x: hand.clientX,
        y: hand.clientY,
        h: bHPosUs,
        v: bVPosLines,
      }
      if (magField === 0) return
      const r = el.getBoundingClientRect()
      byHand({
        magX: unit((hand.clientX - r.left) / r.width),
        magY: unit((hand.clientY - r.top) / r.height),
      })
    },
    move: (hand, el) => {
      const was = from.current
      if (was === null) return
      const r = el.getBoundingClientRect()
      byHand(
        engine.getControls().magField === 0
          ? {
              bHPosUs: was.h + ((hand.clientX - was.x) / r.width) * ACTIVE_US,
              bVPosLines: Math.round(
                was.v + ((hand.clientY - was.y) / r.height) * ACTIVE_LINES,
              ),
            }
          : {
              magX: unit((hand.clientX - r.left) / r.width),
              magY: unit((hand.clientY - r.top) / r.height),
            },
      )
    },
  })
  return (
    <div
      ref={ref}
      className={styles.dragStage}
      role="application"
      aria-roledescription="magnet or dancer"
      aria-label="Drag the picture"
      tabIndex={0}
      {...handlers}
      onKeyDown={e => {
        const d = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        }[e.key]
        if (d === undefined) return
        e.preventDefault()
        const { bHPosUs, bVPosLines, magField, magX, magY } =
          engine.getControls()
        byHand(
          magField === 0
            ? { bHPosUs: bHPosUs + d[0]!, bVPosLines: bVPosLines + d[1]! * 6 }
            : {
                magX: unit(magX + d[0]! * NUDGE),
                magY: unit(magY + d[1]! * NUDGE),
              },
        )
      }}
    />
  )
}
