import { useEffect, useEffectEvent, useRef } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ResetButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { PlayKey } from '../DrumKeys'
import { soundToPlay } from '../drumMachine'
import styles from '../lab.module.css'
import { Range } from '../Range'
import { usePress } from '../usePress'

import type { Controls } from '../../core/controls'
import type { Drums } from '../drumMachine'
import type { PressAt } from '../usePress'
import type { CSSProperties, KeyboardEvent } from 'react'

export interface WheelHome {
  // The backing's hue, and how wide a slice cuts it cleanly.
  hue: number
  width: number
  // The hue of the outline round the key.
  edge: number
}

const DEG = Math.PI / 180
const RADIUS = 100
// Closer in than this a hand's angle is too jumpy to turn anything.
const HUB = 0.14
const PUCK_AT = 0.84
const STEP_DEG = 2
const LONGEST_FRAME_S = 0.1

export const wrapped = (deg: number) => ((deg % 360) + 360) % 360

const trim = (deg: number) => wrapped(deg + 180) - 180

export const homeOf = ({ hue, width, edge }: WheelHome) => ({
  bHueDeg: DEFAULT_CONTROLS.bHueDeg,
  bKeyHueDeg: hue,
  bKeyAcceptDeg: width,
  bKeyEdgeHueDeg: edge,
})

const swing = (turns: number) => Math.sin(2 * Math.PI * turns)

interface Spin {
  slug: string
  name: string
  // Seconds a turn takes at speed 1. Left off for the wheel that moves on the
  // kick and rests between kicks.
  lap?: number
  at: (turns: number, home: WheelHome) => Partial<Controls>
}

// B's hue trim carries the backing round the wheel and the key goes with it, so
// the cut holds while B and its outline run through every colour.
const colours: Spin['at'] = (turns, { hue, edge }) => ({
  bHueDeg: trim(turns * 360),
  bKeyHueDeg: wrapped(hue + turns * 360),
  bKeyEdgeHueDeg: wrapped(edge + turns * 360),
})

// How far one kick turns the colours. This share of a turn lands every kick far
// from the few before it.
const KICK_TURN = 0.382

// Each spin gives the wheel's controls after so many turns. The controls it
// leaves out stay where the hand put them.
export const SPINS: readonly Spin[] = [
  { slug: 'still', name: 'still', lap: 1, at: () => ({}) },
  { slug: 'colours', name: 'cycle colours', lap: 4, at: colours },
  { slug: 'kick', name: 'on the kick', at: colours },
  // The key alone goes round, slowly past the backing and quickly past the
  // hues that cut little.
  {
    slug: 'round',
    name: 'full turn',
    lap: 5,
    at: (turns, { hue }) => ({
      bKeyHueDeg: wrapped(hue + turns * 360 - 50 * swing(turns)),
    }),
  },
  {
    slug: 'rock',
    name: 'rock',
    lap: 2.4,
    at: (turns, { hue }) => ({ bKeyHueDeg: wrapped(hue + 55 * swing(turns)) }),
  },
  {
    slug: 'fan',
    name: 'open and close',
    lap: 2.6,
    at: (turns, { width }) => ({
      bKeyAcceptDeg: width + (160 - width) * (0.5 - 0.5 * swing(turns + 0.25)),
    }),
  },
]

export const STILL = 0
export const ON_KICK = SPINS.findIndex(s => s.slug === 'kick')

// The colour at an angle on the U/V plane, at middle grey.
const colourAt = (deg: number) => {
  const u = 0.32 * Math.cos(deg * DEG)
  const v = 0.32 * Math.sin(deg * DEG)
  const r = 0.5 + v / 0.877
  const b = 0.5 + u / 0.492
  const g = (0.5 - 0.299 * r - 0.114 * b) / 0.587
  return `rgb(${[r, g, b].map(c => Math.round(255 * Math.min(Math.max(c, 0), 1))).join(' ')})`
}

// CSS turns a conic gradient clockwise from the top, and the plane turns the
// other way from the right.
const COLOURS = `conic-gradient(${Array.from({ length: 37 }, (_, i) => colourAt(90 - i * 10)).join(', ')})`

const xy = (deg: number, r: number) =>
  `${(r * Math.cos(deg * DEG)).toFixed(2)} ${(-r * Math.sin(deg * DEG)).toFixed(2)}`

// The part of the disc outside the slice.
const outside = (hue: number, width: number) => {
  if (width >= 180) return ''
  const from = hue + width
  const to = hue + 360 - width
  const half = hue + 180
  return `M0 0 L${xy(from, RADIUS)} A${RADIUS} ${RADIUS} 0 0 0 ${xy(half, RADIUS)} A${RADIUS} ${RADIUS} 0 0 0 ${xy(to, RADIUS)} Z`
}

const puckAt = (
  hue: number,
): CSSProperties & Record<'--x' | '--y', string> => ({
  '--x': `${50 + 50 * PUCK_AT * Math.cos(hue * DEG)}%`,
  '--y': `${50 - 50 * PUCK_AT * Math.sin(hue * DEG)}%`,
})

const TURNS: Record<string, number> = {
  ArrowLeft: 1,
  ArrowUp: 1,
  ArrowRight: -1,
  ArrowDown: -1,
}

// The chroma key's colour wheel, which a hand turns from anywhere on it. The
// coloured ring takes a finger at once, and a quick swipe over the middle
// scrolls the page.
export function KeyWheel({
  board,
  home,
  spin,
  speed,
  onSpin,
  onSpeed,
  onKick,
  drums,
  patchBench,
}: {
  board: Controls
  home: WheelHome
  spin: number
  speed: number
  onSpin: (spin: number) => void
  onSpeed: (speed: number) => void
  // Hears each kick of the sound that is playing, and hands back the way to stop.
  onKick: (heard: () => void) => () => void
  drums: Drums
  patchBench: (patch: Partial<Controls>) => void
}) {
  const hue = board.bKeyHueDeg
  const width = board.bKeyAcceptDeg
  const turns = useRef(0)

  // A wheel with the keyer off does nothing, so turning it switches it on.
  const turn = (patch: Partial<Controls>) =>
    patchBench(board.bKey === 0 ? { ...patch, bKey: 1 } : patch)

  const advance = useEffectEvent((seconds: number) => {
    const { lap = 1, at } = SPINS[spin]!
    turns.current += (Math.min(seconds, LONGEST_FRAME_S) * speed) / lap
    turn(at(turns.current, home))
  })
  const kicked = useEffectEvent(() => {
    turns.current += KICK_TURN
    turn(SPINS[spin]!.at(turns.current, home))
  })
  const hearKicks = useEffectEvent(() => onKick(kicked))
  useEffect(() => {
    if (spin === STILL) return undefined
    turns.current = 0
    if (spin === ON_KICK) return hearKicks()
    let last = performance.now()
    let frame = requestAnimationFrame(function step() {
      const now = performance.now()
      advance((now - last) / 1000)
      last = now
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [spin])

  const byHand = (patch: Partial<Controls>) => {
    if (spin !== STILL) onSpin(STILL)
    turn(patch)
  }

  const point = (hand: PressAt, el: HTMLDivElement) => {
    const r = el.getBoundingClientRect()
    const x = (2 * (hand.clientX - r.left)) / r.width - 1
    const y = 1 - (2 * (hand.clientY - r.top)) / r.height
    if (Math.hypot(x, y) >= HUB)
      byHand({ bKeyHueDeg: Math.round(wrapped(Math.atan2(y, x) / DEG)) })
  }
  const { ref, handlers } = usePress<HTMLDivElement>({
    down: point,
    move: point,
  })

  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    const way = TURNS[e.key]
    if (way === undefined) return
    e.preventDefault()
    byHand({
      bKeyHueDeg: wrapped(
        Math.round(hue) + way * STEP_DEG * (e.shiftKey ? 5 : 1),
      ),
    })
  }

  const rest = homeOf(home)
  const movesWidth = SPINS[spin]!.at(0, home).bKeyAcceptDeg !== undefined
  // A spin starts from the backing at the width the hand set.
  const pick = (index: number) => {
    const keepsWidth = index !== STILL && !movesWidth
    patchBench(keepsWidth ? { ...rest, bKeyAcceptDeg: width } : rest)
    onSpin(index)
    if (index === ON_KICK && drums.playing === null)
      drums.toggleTrack(soundToPlay(drums))
  }
  const backing = home.hue + board.bHueDeg
  const atHome =
    spin === STILL &&
    hue === rest.bKeyHueDeg &&
    width === rest.bKeyAcceptDeg &&
    board.bHueDeg === rest.bHueDeg

  return (
    <div className={styles.keyWheel}>
      <div className={styles.wheelLine}>
        <div
          ref={ref}
          className={styles.wheel}
          role="slider"
          aria-roledescription="wheel"
          tabIndex={0}
          aria-label="Colour to cut"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hue)}
          aria-valuetext={`${Math.round(hue)} degrees, the backing is at ${Math.round(wrapped(backing))}`}
          style={puckAt(hue)}
          {...handlers}
          onKeyDown={nudge}
        >
          <span className={styles.wheelPuck} data-grip />
          <span
            className={styles.wheelColours}
            style={{ backgroundImage: COLOURS }}
          />
          <svg viewBox="-100 -100 200 200" aria-hidden="true">
            <path d={outside(hue, width)} className={styles.wheelDim} />
            <circle
              r={PUCK_AT * RADIUS}
              className={styles.wheelRing}
              data-grip
            />
            <path
              d={`M${xy(backing, 104)} L${xy(backing, 111)}`}
              className={styles.wheelBacking}
            />
          </svg>
        </div>
        <ToggleButtonGroup
          label="Spin"
          className={styles.spins}
          options={SPINS.map(s => s.name)}
          value={spin}
          onChange={pick}
        />
      </div>
      <div className={styles.wheelSays}>
        <p className={styles.stickHint}>
          Turn the wheel. The lit colours are{' '}
          {board.bKey < 0 ? 'all that stays' : 'cut out'} of B. The white mark
          is its backing.
        </p>
        <ResetButton
          label="Reset wheel"
          disabled={atHome}
          onClick={() => pick(STILL)}
        />
      </div>
      <label className={styles.fader}>
        Width
        <Range
          min={0}
          max={180}
          step={1}
          value={width}
          onTurn={to => {
            if (movesWidth) byHand({ bKeyAcceptDeg: to })
            else turn({ bKeyAcceptDeg: to })
          }}
        />
      </label>
      {(spin === ON_KICK || drums.playing !== null) && (
        <div className={styles.row}>
          <PlayKey drums={drums} />
        </div>
      )}
      {SPINS[spin]!.lap !== undefined && spin !== STILL && (
        <label className={styles.fader}>
          Speed
          <Range
            min={0.25}
            max={4}
            step={0.05}
            value={speed}
            onTurn={onSpeed}
          />
        </label>
      )}
    </div>
  )
}
