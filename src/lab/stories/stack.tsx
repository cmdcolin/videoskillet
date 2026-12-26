import { useEffect, useRef, useState } from 'react'

import { clamp } from '../../core/math'
import { Button, ToggleButton } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { cameraOnB, useDeckB } from '../deckB'
import { slugCodec } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { wobble } from '../looks'
import { useNotice } from '../notice'
import { SetMenu } from '../OnTheSet'
import { holds, useReopened } from '../reopened'
import { ResetPlace } from '../ResetPlace'
import {
  anyDancer,
  anyOn,
  boardOf,
  CIRCUITS,
  flipped,
  limitsOf,
  onCodec,
  STACKS,
} from '../stacks'
import { ThrowButtons } from '../throws'
import { useHashState } from '../useHashState'
import { usePress } from '../usePress'
import { Pads, XYPad } from '../XYPad'

import type { ControlKey, Controls } from '../../core/controls'
import type { On } from '../stacks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const THROWS: readonly Throw[] = [
  {
    name: 'Huge magnet',
    key: 'a',
    peak: {
      magField: 1.6,
      magPull: 0.34,
      magReach: 0.45,
      magStain: 1.4,
      magHold: 0.6,
    },
    frames: 16,
  },
  {
    name: 'Crash zoom',
    key: 's',
    peak: {
      fbMix: 0.78,
      fbGain: 1.5,
      fbZoom: 1.2,
      fbRotateDeg: -6,
      fbFocus: 0.3,
      fbHalo: 1.8,
      fbHaloPx: 20,
      bKeyFill: 0,
    },
    frames: 12,
  },
  {
    name: 'Shred',
    key: 'd',
    peak: { misfireMode: 1, misfireLevelIre: 46, relockPull: 0.8 },
    frames: 10,
  },
  {
    name: 'Drop the hold',
    key: 'f',
    peak: { vFreqHz: 56, vHold: 0.05, hDetuneHz: 260, hHold: 0.08 },
    frames: 16,
  },
]

// While a sound plays, each kick drags the dancer sideways and punches the
// camera in.
const KICKED = [
  wobble(1, 'hvSagUs', 'hit', 1, 0.3, [0, 90]),
  wobble(2, 'fbZoom', 'hit', 1, 0.03, [0.85, 1.3]),
]

const knocked = () => ({
  magField: either() * between(1.2, 1.8),
  magPull: between(0.15, 0.3),
  magReach: 0.4,
  magX: between(0.2, 0.8),
  magY: between(0.2, 0.8),
  hvSagUs: 70,
})

const PRESET = slugCodec(STACKS.map(s => s.slug))

// A person's outline from the segmenter, for the reader's own picture on B.
const BY_PERSON = { bKeySource: 1, bKeyClip: 0.6, bKeySoft: 0.02 }

const PLACED: readonly ControlKey[] = ['magX', 'magY', 'bHPosUs', 'bVPosLines']

const placeOn = (axis: PadAxis, board: Controls) =>
  clamp(board[axis.key], ...limitsOf(axis))

const unit = (v: number) => clamp(v, 0, 1)

export function StackPanel({ engine, onWhack }: StoryProps) {
  const deck = useDeckB()
  const notice = useNotice()
  const [chosen, setChosen] = useHashState('preset', PRESET, 0)
  const [on, setOn] = useHashState('on', onCodec, STACKS[chosen]!.on)
  const reopened = useReopened()
  const own =
    deck.spec?.kind === 'camera' || deck.spec?.kind === 'file'
      ? deck.spec
      : null
  const board = { ...boardOf(on), ...(own === null ? {} : BY_PERSON) }
  const [lost, setLost] = useState(
    () => reopened && !holds(engine.getControls(), board, PLACED),
  )
  // Counts the picks, so picking the preset already chosen puts it on again.
  const [take, setTake] = useState(0)
  useJolt({ engine, onWhack }, knocked)

  const dance = (dancer: number) => {
    if (own === null) deck.set({ kind: 'clip', clip: dancer })
  }
  const putOn = (next: On) => {
    setOn(next)
    setLost(false)
    setTake(n => n + 1)
  }
  const pick = (index: number) => {
    setChosen(index)
    putOn(STACKS[index]!.on)
    dance(STACKS[index]!.dancer)
  }
  const flip = (slug: string) => {
    setOn(flipped(on, slug))
    setLost(false)
  }

  useEffect(() => {
    if (!reopened) dance(STACKS[chosen]!.dancer)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  // A preset puts the magnet where it belongs, and clears the copies the last
  // dancer left.
  const placed = useRef(-1)
  useEffect(() => {
    if (lost) return
    const now = engine.getControls()
    const kept = placed.current === take ? PLACED : []
    engine.applyControls({
      ...board,
      ...Object.fromEntries(kept.map(key => [key, now[key]])),
    })
    engine.setModSlots(KICKED)
    if (placed.current !== take) engine.retakeFreeze()
    placed.current = take
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, on, take, own?.kind])

  const asPicked =
    !lost && onCodec.write(on) === onCodec.write(STACKS[chosen]!.on)
  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <SetMenu
          tag="Preset"
          name={asPicked ? STACKS[chosen]!.name : 'your own'}
          off={false}
          disabled={false}
          bands={[
            {
              head: null,
              choices: STACKS.map((stack, i) => ({
                label: stack.name,
                chosen: asPicked && i === chosen,
                pick: () => pick(i),
              })),
            },
          ]}
        />
        <Button
          type="button"
          onClick={() => {
            putOn(anyOn())
            dance(anyDancer())
          }}
        >
          Randomize
        </Button>
        <Button
          type="button"
          onClick={() => {
            if (own === null) cameraOnB(deck, 'person', notice)
            else deck.set({ kind: 'clip', clip: STACKS[chosen]!.dancer })
          }}
        >
          {own === null ? 'Dance in it yourself' : 'Bring back the dancer'}
        </Button>
      </div>
      {lost ? <Changed onPutBack={() => putOn(on)} /> : null}
      <div className={styles.row} role="group" aria-label="Circuits">
        {CIRCUITS.map(({ slug, name }) => (
          <ToggleButton
            key={slug}
            label={name}
            pressed={slug in on}
            onChange={() => flip(slug)}
          />
        ))}
      </div>
      <div className={styles.row} role="group" aria-label="Hold to wreck it">
        <span className={styles.lineLabel} aria-hidden="true">
          Hold
        </span>
        <ThrowButtons engine={engine} throws={THROWS} />
      </div>
      <Pads>
        {CIRCUITS.filter(c => c.slug in on).map(circuit => {
          const { slug, name, x, y } = circuit
          const preset = STACKS[chosen]!.on[slug] ?? {}
          const stock = boardOf({ [slug]: preset })
          return (
            <XYPad
              key={slug}
              label={`${name} joystick`}
              title={name}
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
      <div className={styles.row}>
        <p className={styles.stickHint}>
          Drag the picture to move{' '}
          {'magnet' in on ? 'the magnet' : 'the dancer'}.
        </p>
        <ResetPlace
          engine={engine}
          label="Reset position"
          home={Object.fromEntries(PLACED.map(key => [key, board[key]]))}
        />
      </div>
    </div>
  )
}

const ACTIVE_US = 52.66
const ACTIVE_LINES = 480
const NUDGE = 0.02

// Dragging the picture carries the magnet while it is on, and the dancer while
// it is off.
export function StackStage({ engine }: StoryProps) {
  const from = useRef<{ x: number; y: number; h: number; v: number } | null>(
    null,
  )
  const { ref, handlers } = usePress<HTMLDivElement>({
    down: (hand, el) => {
      const { bHPosUs, bVPosLines, magField } = engine.getControls()
      from.current = {
        x: hand.clientX,
        y: hand.clientY,
        h: bHPosUs,
        v: bVPosLines,
      }
      if (magField === 0) return
      const r = el.getBoundingClientRect()
      engine.applyControls({
        magX: unit((hand.clientX - r.left) / r.width),
        magY: unit((hand.clientY - r.top) / r.height),
      })
    },
    move: (hand, el) => {
      const was = from.current
      if (was === null) return
      const r = el.getBoundingClientRect()
      engine.applyControls(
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
        engine.applyControls(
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
