import { useRef, useSyncExternalStore } from 'react'

import { clamp } from '../core/math'
import { ACTIVE_WIDTH, SAMPLE_RATE } from '../core/signal/constants'
import { publicUrl } from '../publicUrl'
import { PORTRAIT_FILE } from './portrait'
import { headAt, startOf, stripsRead } from './tapeTracks'
import styles from './TapeTracks.module.css'
import { usePress } from './usePress'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

const WIDE = 372
const TOP = 26
const HIGH = 165
const TAPE = { x: 2, w: 150 }
const TAB = { x: 168, w: 8 }
const PICTURE = { x: 180, w: 190 }
const IMAGE_W = (HIGH * 640) / 480
const SLANT = 30
const WIDEST = 22
const ACTIVE_US = (ACTIVE_WIDTH / SAMPLE_RATE) * 1e6
const COLOURS = [
  styles.colour0,
  styles.colour1,
  styles.colour2,
  styles.colour3,
  styles.colour4,
]
const colourOf = (track: number) => COLOURS[((track % 5) + 5) % 5]

const useControl = (engine: Engine, key: keyof Controls) =>
  useSyncExternalStore(
    engine.subscribeControls,
    () => engine.getControls()[key],
  )

// The tape as the heads cross it, beside the picture they put together from it.
// Dragging the tape sideways pulls it.
export function TapeTracks({
  engine,
  range,
  onPull,
}: {
  engine: Engine
  range: { min: number; max: number }
  onPull: (tracks: number) => void
}) {
  const pull = useControl(engine, 'loosePull')
  const uneven = useControl(engine, 'looseUnevenUs')
  const whole = useControl(engine, 'looseAt')

  const from = useRef({ x: 0, pull: 0 })
  const { ref, handlers } = usePress<SVGSVGElement>({
    down: hand => {
      from.current = { x: hand.clientX, pull }
    },
    move: (hand, el) => {
      const across = (hand.clientX - from.current.x) / el.clientWidth
      onPull(
        Math.round(
          clamp(
            from.current.pull + across * (range.max - range.min),
            range.min,
            range.max,
          ),
        ),
      )
    },
  })

  const strips = stripsRead(pull, whole)
  const start = headAt(pull, whole, 0)
  const end = headAt(pull, whole, 1)
  const pitch = Math.min(WIDEST, (TAPE.w - SLANT - 8) / (end - start + 1))
  const x = (tracks: number, y: number) =>
    TAPE.x +
    TAPE.w / 2 +
    (tracks - (start + end) / 2) * pitch +
    SLANT * (0.5 - y)
  const reach = Math.ceil((TAPE.w + SLANT) / 2 / pitch) + 1
  const middle = Math.round((start + end) / 2)
  const read = new Set(strips.map(s => s.track))
  const tracks = Array.from(
    { length: 2 * reach + 1 },
    (_, i) => middle - reach + i,
  )
  const path = [0, whole - 1 / pull, whole + 1 / pull, 1]
    .filter(y => y >= 0 && y <= 1)
    .map(y => `${x(headAt(pull, whole, y), y)} ${TOP + y * HIGH}`)
    .join('L')
  const HEAD_AT = 0.95

  return (
    <svg
      ref={ref}
      {...handlers}
      viewBox={`0 0 ${WIDE} ${TOP + HIGH}`}
      className={`${styles.figure} ${styles.tape}`}
      role="img"
      aria-label={`The head crosses ${strips.length} ${strips.length === 1 ? 'track' : 'tracks'} of the tape, and each one gives a strip of the picture`}
    >
      <text x={TAPE.x} y={16}>
        tape tracks
      </text>
      <text x={PICTURE.x} y={16}>
        picture
      </text>
      <svg
        x={TAPE.x}
        y={TOP}
        width={TAPE.w}
        height={HIGH}
        viewBox={`${TAPE.x} ${TOP} ${TAPE.w} ${HIGH}`}
      >
        {tracks.map(track => {
          const half = 0.5 - Math.min(0.05, 0.75 / pitch)
          return (
            <polygon
              key={track}
              points={`${x(track - half, 0)},${TOP} ${x(track + half, 0)},${TOP} ${x(track + half, 1)},${TOP + HIGH} ${x(track - half, 1)},${TOP + HIGH}`}
              className={read.has(track) ? colourOf(track) : styles.blank}
            />
          )
        })}
        <path d={`M${path}`} className={styles.path} />
        <circle
          cx={x(headAt(pull, whole, HEAD_AT), HEAD_AT)}
          cy={TOP + HEAD_AT * HIGH}
          r={6}
          className={styles.head}
        />
      </svg>
      <rect
        x={PICTURE.x}
        y={TOP}
        width={PICTURE.w}
        height={HIGH}
        className={styles.black}
      />
      {strips.map(({ track, top, bottom }) => {
        const y = TOP + top * HIGH
        const h = (bottom - top) * HIGH
        const late = (startOf(track) * uneven * PICTURE.w) / ACTIVE_US
        return (
          <g key={track}>
            <rect
              x={TAB.x}
              y={y}
              width={TAB.w}
              height={h}
              className={colourOf(track)}
            />
            <svg
              x={PICTURE.x}
              y={y}
              width={PICTURE.w}
              height={h}
              viewBox={`${-late} ${top * HIGH} ${PICTURE.w} ${h}`}
            >
              <image
                href={publicUrl(`lab/${PORTRAIT_FILE}`)}
                x={(PICTURE.w - IMAGE_W) / 2 - 8}
                width={IMAGE_W}
                height={HIGH}
              />
            </svg>
          </g>
        )
      })}
    </svg>
  )
}
