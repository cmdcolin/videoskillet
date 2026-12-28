import { useEffect, useEffectEvent, useRef } from 'react'

import { hueColour, ResetButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { PlayKey } from '../DrumKeys'
import { soundToPlay } from '../drumMachine'
import styles from '../lab.module.css'
import { Extra } from '../more'
import { useMore } from '../moreContext'
import { Range } from '../Range'
import { usePress } from '../usePress'
import { homeOf, KICK_TURN, ON_KICK, SPINS, STILL, wrapped } from './keySpins'

import type { Controls } from '../../core/controls'
import type { Drums } from '../drumMachine'
import type { PressAt } from '../usePress'
import type { WheelHome } from './keySpins'
import type { CSSProperties, KeyboardEvent } from 'react'

const DEG = Math.PI / 180
const RADIUS = 100
// Closer in than this a hand's angle is too jumpy to turn anything.
const HUB = 0.14
const PUCK_AT = 0.84
const STEP_DEG = 2
const LONGEST_FRAME_S = 0.1

// CSS turns a conic gradient clockwise from the top, and the plane turns the
// other way from the right.
const COLOURS = `conic-gradient(${Array.from({ length: 37 }, (_, i) => hueColour(90 - i * 10)).join(', ')})`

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
// How many spins show before More controls is pressed.
const OUT_FRONT = 3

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

  const more = useMore()
  const spins = more || spin >= OUT_FRONT ? SPINS : SPINS.slice(0, OUT_FRONT)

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
          options={spins.map(s => s.name)}
          value={spin}
          onChange={pick}
        />
      </div>
      <div className={styles.wheelSays}>
        <p className={styles.stickHint}>
          Turn the wheel. The lit colours are{' '}
          {board.bKey < 0 ? 'all that stays' : 'cut out'}.
        </p>
        <ResetButton
          label="Reset wheel"
          disabled={atHome}
          onClick={() => pick(STILL)}
        />
      </div>
      <Extra>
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
      </Extra>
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
