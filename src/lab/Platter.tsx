import { useEffect, useEffectEvent, useImperativeHandle, useRef } from 'react'

import { useGestureLoop, useLoopState } from './gestureLoop'
import styles from './lab.module.css'
import { LoopButton } from './LoopButton'
import { BPM, FRAMES, PER_TURN } from './recordPlayer'

import type { KeyboardEvent, PointerEvent, Ref } from 'react'

export interface PlatterScreen {
  // Lays a frame on the disc at its place.
  cut: (place: number, image: ImageData) => void
  // Shows the record after so many turns.
  turnTo: (turns: number) => void
}

const SIZE = 640
const MID = SIZE / 2
const VINYL = '#17171b'
const GROOVE = '#26262c'
const LABEL = '#7fd6a2'
const HOLE = '#0e0e11'
const LABEL_R = 0.28
const HOLE_R = 0.03

// Each ring's frames, as shares of the disc's radius: how far out their middles
// are and how wide they are. They are as large as they go side by side without
// covering a corner of the next or of the ring outside.
const RINGS = [
  { out: 0.815, wide: 0.355 },
  { out: 0.56, wide: 0.243 },
  { out: 0.383, wide: 0.165 },
]
const STEP = (2 * Math.PI) / PER_TURN

const ringAt = (turns: number) => {
  const lap = Math.floor(turns) % RINGS.length
  return RINGS[(lap + RINGS.length) % RINGS.length]!
}

const disc = (g: CanvasRenderingContext2D, r: number, fill: string) => {
  g.fillStyle = fill
  g.beginPath()
  g.arc(MID, MID, r * MID, 0, 2 * Math.PI)
  g.fill()
}

const blank = (g: CanvasRenderingContext2D) => {
  disc(g, 1, VINYL)
  g.strokeStyle = GROOVE
  for (let r = LABEL_R + 0.03; r < 0.98; r += 0.02) {
    g.beginPath()
    g.arc(MID, MID, r * MID, 0, 2 * Math.PI)
    g.stroke()
  }
  disc(g, LABEL_R, LABEL)
  disc(g, HOLE_R, HOLE)
}

// How far a key drags the record, in turns, and how long the hand stays on.
const NUDGE = 1 / PER_TURN
const NUDGE_MS = 160

// Where on the disc a pointer is, in turns.
const angleOf = (e: PointerEvent<HTMLElement>) => {
  const box = e.currentTarget.getBoundingClientRect()
  return (
    Math.atan2(
      e.clientY - box.top - box.height / 2,
      e.clientX - box.left - box.width / 2,
    ) /
    (2 * Math.PI)
  )
}

// A scratch that repeats does so on the beat.
const BEAT_MS = 60_000 / BPM
const toBeats = (ms: number) => Math.ceil(ms / BEAT_MS) * BEAT_MS

// The record. `onHand` hears how many turns a hand has dragged it since it went
// on, and null when it lets go.
export function Platter({
  ref,
  onHand,
}: {
  ref: Ref<PlatterScreen>
  onHand: (turns: number | null) => void
}) {
  const face = useRef<HTMLCanvasElement>(null)
  const arm = useRef<SVGGElement>(null)
  const stamp = useRef<HTMLCanvasElement | null>(null)
  // Where the record is shown, and where it was when a hand went on.
  const shown = useRef(0)
  const hand = useRef<{ from: number } | null>(null)
  // Where the pointer was last, and how far the hand has dragged the record.
  const pointer = useRef<number | null>(null)
  const dragged = useRef(0)
  const nudge = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    const g = face.current?.getContext('2d')
    if (g) blank(g)
    return () => clearTimeout(nudge.current)
  }, [])

  const lay = (turns: number) => {
    shown.current = turns
    if (face.current !== null)
      face.current.style.transform = `rotate(${((turns % 1) * 360).toFixed(2)}deg)`
    const { out } = ringAt(turns)
    arm.current?.setAttribute('transform', `translate(0 ${50 - out * 50})`)
  }

  useImperativeHandle(
    ref,
    () => ({
      cut: (place, image) => {
        const g = face.current?.getContext('2d')
        const print = (stamp.current ??= document.createElement('canvas'))
        if (!g || place >= FRAMES) return
        print.width = image.width
        print.height = image.height
        print.getContext('2d')?.putImageData(image, 0, 0)
        const { out, wide } = ringAt(place / PER_TURN)
        const w = wide * MID
        g.save()
        g.translate(MID, MID)
        // The record turns clockwise, so the next frame is laid the other way.
        g.rotate(-(place % PER_TURN) * STEP)
        g.drawImage(print, -w / 2, -out * MID - (w * 3) / 8, w, (w * 3) / 4)
        g.restore()
      },
      // The sound is a little behind the hand, so while the hand is on, the
      // record is shown where the hand has it, and it eases back after.
      turnTo: turns => {
        if (hand.current !== null) return
        const off = turns - shown.current
        lay(Math.abs(off) > 1 ? turns : shown.current + off * 0.4)
      },
    }),
    [],
  )

  // Puts the record `by` turns from where a hand went on, or lets go of it.
  const hold = (by: number | null) => {
    if (by === null) {
      if (hand.current === null) return
      hand.current = null
    } else {
      hand.current ??= { from: shown.current }
      lay(hand.current.from + by)
    }
    onHand(by)
  }
  // A recorded scratch has the turns across and whether the hand is on up. A
  // moment between two samples of a hand that is on has it on in full, and any
  // other moment has it off.
  const loop = useGestureLoop(({ x, y }) => hold(y === 1 ? x : null), toBeats)
  // A loop stopped in the middle of a scratch has left its hand on.
  const state = useLoopState(loop)
  const stopped = useEffectEvent(() => {
    if (pointer.current === null) hold(null)
  })
  useEffect(() => {
    if (state === 'idle') stopped()
  }, [state])
  const byHand = (by: number | null) => {
    if (by === null) {
      if (hand.current !== null) loop.hand({ x: dragged.current, y: 0 })
    } else {
      dragged.current = by
      loop.hand({ x: by, y: 1 })
    }
    hold(by)
  }

  const grab = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointer.current = angleOf(e)
    byHand(0)
  }
  const drag = (e: PointerEvent<HTMLElement>) => {
    if (pointer.current === null) return
    const at = angleOf(e)
    const step = at - pointer.current
    pointer.current = at
    byHand(dragged.current + step - Math.round(step))
  }
  const letGo = () => {
    pointer.current = null
    byHand(null)
  }
  const onKey = (e: KeyboardEvent) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (way === undefined) return
    e.preventDefault()
    clearTimeout(nudge.current)
    byHand((hand.current === null ? 0 : dragged.current) + way * NUDGE)
    nudge.current = setTimeout(letGo, NUDGE_MS)
  }

  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrow keys scratch it as a drag does */}
      <div
        className={styles.platter}
        role="application"
        aria-label="Record. Drag it round, or press the left and right arrows, to scratch it."
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- see above
        tabIndex={0}
        onPointerDown={grab}
        onPointerMove={drag}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onKeyDown={onKey}
      >
        <canvas width={SIZE} height={SIZE} ref={face} />
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <g ref={arm} transform={`translate(0 ${50 - RINGS[0]!.out * 50})`}>
            <path className={styles.needle} d="M104 -4 L78 -4 L50 9" />
            <circle className={styles.needleHead} cx="50" cy="9" r="1.8" />
          </g>
        </svg>
      </div>
      <div className={styles.row}>
        <LoopButton loop={loop} of="record" idle="Loop a scratch" />
      </div>
    </>
  )
}
