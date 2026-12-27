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

const still = () => {}

// A control-voltage recorder: arm it, move the control by hand, and it plays
// the move back on a loop until the hand takes the control again. `lapOf` makes a
// lap longer than the move, for one that has to keep time with something.
export function createGestureLoop(
  now: () => number = () => performance.now(),
  lapOf: (ms: number) => number = ms => ms,
) {
  let state: LoopState = 'idle'
  let path: Sample[] = []
  let started = 0
  let frame = 0
  let move: (to: HandAt) => void = still
  const listeners = new Set<() => void>()

  const set = (next: LoopState) => {
    state = next
    for (const l of listeners) l()
  }

  const halt = () => {
    cancelAnimationFrame(frame)
    frame = 0
  }

  const play = () => {
    const lap = lapOf(path.at(-1)!.t + SEAM_MS)
    started = now()
    set('playing')
    const step = () => {
      move(at(path, (now() - started) % lap))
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
    // Where playback sends the control.
    drive: (to: (at: HandAt) => void) => {
      move = to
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

// One recorder for the life of the component, playing into `onMove`.
export function useGestureLoop(
  onMove: (at: HandAt) => void,
  lapOf?: (ms: number) => number,
) {
  const [loop] = useState(() => createGestureLoop(undefined, lapOf))
  const moved = useEffectEvent(onMove)
  useEffect(() => {
    loop.drive(to => moved(to))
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
