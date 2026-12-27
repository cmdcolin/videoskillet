import {
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
} from 'react'

// A point on a control surface, 0 to 1 along each of its two axes, so a move
// recorded on one pad plays back on another with different ranges.
export interface HandAt {
  x: number
  y: number
}

interface Sample extends HandAt {
  t: number
}

export type LoopState = 'idle' | 'recording' | 'playing'

// A recording longer than this stops and starts playing by itself.
export const LONGEST_MS = 12_000

// Each lap holds its last point for a moment, so a loop that ends where it
// began does not jump straight back.
const SEAM_MS = 40

const at = (path: readonly Sample[], t: number): HandAt => {
  let i = 1
  while (i < path.length - 1 && path[i]!.t < t) i++
  const a = path[i - 1]!
  const b = path[i]!
  const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

const lastAt = (path: readonly Sample[], t: number): HandAt =>
  path.findLast(sample => sample.t <= t)!

const still = () => {}

export interface LoopTiming {
  // Keeps each point until the next one, with no glide between the two, so a
  // hand that stays still in the middle of a move stays still in the loop.
  stepped?: boolean
  // Makes a lap longer than the move, for one that has to keep time with
  // something. Laps count from when the move began, so it comes round in the
  // time it was played in.
  lapOf?: (ms: number) => number
}

// A control-voltage recorder: arm it, move the control by hand, and it plays
// the move back on a loop until the hand takes the control again.
export function createGestureLoop(
  now: () => number = () => performance.now(),
  { stepped = false, lapOf }: LoopTiming = {},
) {
  const pointAt = stepped ? lastAt : at
  let state: LoopState = 'idle'
  let path: Sample[] = []
  let started = 0
  let frame = 0
  let move: (to: HandAt) => void = still
  let rest: () => void = still
  const listeners = new Set<() => void>()

  const set = (next: LoopState) => {
    state = next
    for (const l of listeners) l()
  }

  const halt = () => {
    cancelAnimationFrame(frame)
    frame = 0
    if (state === 'playing') rest()
  }

  const play = () => {
    const moved = path.at(-1)!.t + SEAM_MS
    const lap = lapOf?.(moved) ?? moved
    // A loop that keeps time waits for its next lap to come round.
    started =
      lapOf === undefined
        ? now()
        : started + Math.ceil((now() - started) / lap) * lap
    set('playing')
    const step = () => {
      const t = now() - started
      if (t >= 0) move(pointAt(path, t % lap))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  const finish = () => {
    if (path.length >= 2 && path.at(-1)!.t > 0) play()
    else set('idle')
  }

  return {
    get state() {
      return state
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    // Where playback sends the control, and what it calls as it stops.
    drive: (to: (at: HandAt) => void, stopped: () => void = still) => {
      move = to
      rest = stopped
    },
    // The button: arm, then stop recording and play, then stop playing.
    toggle: () => {
      if (state === 'idle') {
        path = []
        set('recording')
      } else if (state === 'recording') {
        finish()
      } else {
        halt()
        set('idle')
      }
    },
    // Every move the hand makes. A hand on a playing loop takes it back.
    hand: (to: HandAt) => {
      if (state === 'playing') {
        halt()
        set('idle')
      } else if (state === 'recording') {
        if (path.length === 0) started = now()
        const t = now() - started
        path.push({ ...to, t })
        if (t >= LONGEST_MS) finish()
      }
    },
    stop: () => {
      halt()
      if (state !== 'idle') set('idle')
    },
  }
}

export type GestureLoop = ReturnType<typeof createGestureLoop>

export function useLoopState(loop: GestureLoop) {
  return useSyncExternalStore(
    loop.subscribe,
    () => loop.state,
    () => loop.state,
  )
}

// One recorder for the life of the component, playing into `onMove`. `onStop`
// hears playback stop, before the hand that stopped it moves the control.
export function useGestureLoop(
  onMove: (at: HandAt) => void,
  { onStop = still, ...timing }: LoopTiming & { onStop?: () => void } = {},
) {
  const [loop] = useState(() => createGestureLoop(undefined, timing))
  const moved = useEffectEvent(onMove)
  const stopped = useEffectEvent(onStop)
  useEffect(() => {
    loop.drive(
      to => moved(to),
      () => stopped(),
    )
    return () => loop.stop()
  }, [loop])
  return loop
}

const LABELS: Record<LoopState, string> = {
  idle: 'Record a move',
  recording: 'Stop recording',
  playing: 'Stop the loop',
}

export const loopLabel = (state: LoopState) => LABELS[state]
