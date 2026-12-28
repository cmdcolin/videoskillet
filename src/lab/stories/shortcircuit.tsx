import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { clamp } from '../../core/math'
import { Button, useMediaQuery } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { KICK_HOLD_MS } from '../cycle'
import { useCycling } from '../cycling'
import { withDrums } from '../drumMachine'
import { numberCodec, pointCodec } from '../hashParams'
import styles from '../lab.module.css'
import { wear, wobble, WORN_TAPE } from '../looks'
import { MoveButton } from '../LoopButton'
import { Extra } from '../more'
import { holds, useReopened } from '../reopened'
import { typing } from '../typing'
import { useHashState } from '../useHashState'
import { useKicked } from '../useKicked'
import { usePress } from '../usePress'
import { CircuitBoard, GroundWire, PinNames } from './CircuitBoard'
import { BOARD, PINS, VIEW } from './circuitPins'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { Drums } from '../drumMachine'
import type { StoryProps } from '../story'
import type { PressAt } from '../usePress'
import type { PadPoint } from '../XYPad'

// A worn tape on a set whose colour circuits hold their reference for dozens of
// lines, so a short that moves the picture leaves its hues behind. Its level
// loops are off. They chase a rolling picture up to white, which flashes.
const SET: Partial<Controls> = {
  ...WORN_TAPE,
  syncSlicer: 1,
  hHold: 0.25,
  hvSagUs: 5,
  hvRing: 0.6,
  abl: 0,
  agc: 0,
  accLagLines: 30,
  afpcLagLines: 40,
  chromaGain: 1.35,
  crtSat: 1.35,
}

const OFF_THE_BOARD: Partial<Controls> = {
  clipHz: 0,
  clipDwellMs: 90,
  clipBite: 1,
  clipChatter: 0,
}

// Held down, the metal stays on but for a scrape now and then.
const HELD: Partial<Controls> = {
  clipHz: 12,
  clipDwellMs: 800,
  clipChatter: 0.2,
}

// Left where it was put, the wire springs about and touches at random.
const DANGLING: Partial<Controls> = {
  clipHz: 3.2,
  clipDwellMs: 200,
  clipChatter: 0.25,
}

// While a sound plays, the wire lies just clear of the point and each kick
// presses it down. The rate rests under zero, so the contact ends as the kick
// fades and the next kick starts a new one on its first frame. The contact
// clears by the frame, so a slow machine has fewer frames to let go in. This
// far under, the short ends soon enough for the picture to come back between
// beats down to 20 frames a second.
const CLEAR = -8
const WAITING: Partial<Controls> = {
  clipHz: CLEAR,
  clipDwellMs: 260,
  clipChatter: 0,
}
const KICK_PRESSES = wobble(1, 'clipHz', 'hit', 1, 1, [CLEAR, 12])

// How far from the middle of a point the wire still touches it.
const REACH = 24
const NUDGE = 6

const pinAt = ({ x, y }: PadPoint) => {
  const i = PINS.findIndex(p => Math.hypot(p.x - x, p.y - y) <= REACH)
  return i < 0 ? null : i
}

// The wire shorts hardest on the middle of a point.
const biteAt = ({ x, y }: PadPoint, pin: number) => {
  const { x: px, y: py } = PINS[pin]!
  return 1 - 0.5 * (Math.hypot(px - x, py - y) / REACH)
}

const onPin = (pin: number): PadPoint => ({ x: PINS[pin]!.x, y: PINS[pin]!.y })

const START = onPin(0)
// Bare board, clear of every point.
const ASIDE: PadPoint = { x: 160, y: 176 }

const AT = pointCodec(numberCodec(0, BOARD.w), numberCodec(0, BOARD.h))

const touching = (
  at: PadPoint,
  pressed: boolean,
  playing: boolean,
): Partial<Controls> => {
  const pin = pinAt(at)
  return pin === null
    ? OFF_THE_BOARD
    : {
        ...(pressed ? HELD : playing ? WAITING : DANGLING),
        clipPoint: pin,
        clipBite: biteAt(at, pin),
      }
}

const onBoard = (engine: Engine): PadPoint => {
  const { clipHz, clipPoint } = engine.getControls()
  return clipHz !== 0 ? onPin(clamp(clipPoint, 0, PINS.length - 1)) : ASIDE
}

// How long a cycle leaves the wire on each point.
const VISIT_MS = 1200

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-NUDGE, 0],
  ArrowRight: [NUDGE, 0],
  ArrowUp: [0, -NUDGE],
  ArrowDown: [0, NUDGE],
}

export const ShortcircuitPanel = withDrums(function ShortcircuitBench({
  engine,
  onWhack,
  drums,
}: StoryProps & { drums: Drums }) {
  const [at, setAt] = useHashState('wire', AT, START, () => onBoard(engine))
  const [held, setHeld] = useState(false)
  // The point a number key holds the wire on. The wire goes back when it is let
  // go, so the keys play the shorts like notes.
  const [keyed, setKeyed] = useState<number | null>(null)
  const [cycling, setCycling] = useCycling('wire')
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () => reopened && !holds(engine.getControls(), SET),
  )
  const playing = drums.playing !== null
  const tip = keyed === null ? at : onPin(keyed)
  const pressed = held || keyed !== null
  const pin = pinAt(tip)

  useEffect(() => {
    if (lost) return
    const contact = touching(tip, pressed, playing)
    wear(engine, {
      patch: { ...SET, ...contact },
      mod: pin !== null && playing && !pressed ? [KICK_PRESSES] : [],
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, tip.x, tip.y, pressed, playing, lost])

  // A cycle carries the wire from point to point until a hand or a key takes it.
  const onNext = () => {
    setLost(false)
    setAt(onPin(((pin ?? -1) + 1) % PINS.length))
  }
  const visitNext = useEffectEvent(onNext)
  const kickedUntil = useRef(-Infinity)
  useEffect(() => {
    if (!cycling) return undefined
    visitNext()
    const timer = setInterval(() => {
      if (performance.now() > kickedUntil.current) visitNext()
    }, VISIT_MS)
    return () => clearInterval(timer)
  }, [cycling])
  // While a sound plays, the kicks carry it.
  useKicked(cycling, () => {
    kickedUntil.current = performance.now() + KICK_HOLD_MS
    onNext()
  })

  // A knock throws the wire onto another point.
  useEffect(() =>
    onWhack(() => {
      const others = PINS.map((_, i) => i).filter(i => i !== pin)
      setLost(false)
      setAt(onPin(others[Math.floor(Math.random() * others.length)]!))
    }),
  )

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const i = '1234'.indexOf(e.key)
    if (e.key.length !== 1 || i < 0) return
    if (e.type === 'keyup') {
      setKeyed(k => (k === i ? null : k))
      return
    }
    if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey || e.repeat)
      return
    setLost(false)
    setCycling(false)
    setKeyed(i)
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e)
    const letGo = () => setKeyed(null)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', letGo)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', letGo)
    }
  }, [])

  const move = (x: number, y: number) =>
    setAt({
      x: Math.round(clamp(x, 0, BOARD.w)),
      y: Math.round(clamp(y, 0, BOARD.h)),
    })
  const follow = (hand: PressAt, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    move(
      ((hand.clientX - r.left) / r.width) * VIEW.w,
      ((hand.clientY - r.top) / r.height) * VIEW.h,
    )
  }
  const coarse = useMediaQuery('(pointer: coarse)')
  const { ref, handlers } = usePress<SVGSVGElement>({
    down: (hand, el) => {
      setLost(false)
      setCycling(false)
      setHeld(true)
      follow(hand, el)
    },
    move: follow,
    up: () => setHeld(false),
    cancel: () => setHeld(false),
  })

  return (
    <div className={styles.booth}>
      <svg
        ref={ref}
        className={styles.circuitBoard}
        viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
        role="application"
        aria-roledescription="circuit board"
        aria-label={`Wire from ground, ${pin === null ? 'touching nothing' : `on ${PINS[pin]!.name}`}`}
        aria-keyshortcuts="1 2 3 4"
        tabIndex={0}
        data-held={pressed}
        {...handlers}
        onKeyDown={e => {
          const d = ARROWS[e.key]
          if (d === undefined) return
          e.preventDefault()
          setLost(false)
          setCycling(false)
          move(at.x + d[0], at.y + d[1])
        }}
      >
        <CircuitBoard on={pin} />
        <GroundWire at={tip} pressed={pressed} />
        <PinNames />
        <circle
          className={styles.grip}
          data-grip
          cx={tip.x}
          cy={tip.y}
          r={28}
        />
      </svg>
      <div className={styles.row}>
        <MoveButton
          label={cycling ? 'Stop cycling' : 'Cycle'}
          of="wire"
          title="Goes from point to point by itself, and on each kick while a sound plays"
          state={cycling ? 'playing' : 'idle'}
          onClick={() => setCycling(c => !c)}
        />
        <Button
          type="button"
          disabled={pinAt(at) === null}
          onClick={() => {
            setCycling(false)
            setAt(ASIDE)
          }}
        >
          Take the wire off
        </Button>
      </div>
      {lost ? <Changed onPutBack={() => setLost(false)} /> : null}
      <Extra>
        <p className={styles.stickHint}>
          One end of the wire is screwed to ground. Drag the bare end onto a
          circuit to short it out{coarse ? '' : ', or hold 1 to 4'}. Left there,
          it touches at random. Play a sound and each kick presses it down.
        </p>
      </Extra>
    </div>
  )
})
