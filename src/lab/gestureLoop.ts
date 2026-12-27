import {
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
} from 'react'

import { createCycle } from './cycle'

import type { Circle } from './cycle'

// A point on a control surface, 0 to 1 along each of its two axes, so a move
// recorded on one pad plays back on another with different ranges.
export interface HandAt {
  x: number
  y: number
}

interface Sample extends HandAt {
  t: number
}

export type LoopState = 'idle' | 'recording' | 'playing' | 'cycling'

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
// the move back on a loop until the hand takes the control again.
export function createGestureLoop(now: () => number = () => performance.now()) {
  let state: LoopState = 'idle'
  let path: Sample[] = []
  let started = 0
  let frame = 0
  let round: ReturnType<typeof createCycle> | null = null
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

  const running = () => state === 'playing' || state === 'cycling'

  const run = (as: LoopState, to: (t: number) => HandAt) => {
    set(as)
    const step = () => {
      move(to(now() - started))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  const play = () => {
    const lap = path.at(-1)!.t + SEAM_MS
    started = now()
    run('playing', t => at(path, t % lap))
  }

  const finish = () => {
    if (path.length >= 2 && path.at(-1)!.t > 0) play()
    else set('idle')
  }

  return {
    get state() {
      return state
    },
    // Whether the control is moving by itself.
    get running() {
      return running()
    },
    // The circle it is cycling on, or null.
    get ring() {
      return state === 'cycling' && round !== null ? round.ring : null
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
      if (state === 'idle' || state === 'cycling') {
        halt()
        path = []
        set('recording')
      } else if (state === 'recording') {
        finish()
      } else {
        halt()
        set('idle')
      }
    },
    // The other button: send the control round and round from where it stands,
    // or stop it there.
    cycle: (from: HandAt, circle?: Circle) => {
      const stopping = state === 'cycling'
      halt()
      if (stopping) set('idle')
      else {
        started = now()
        round = createCycle(from, circle)
        run('cycling', round.at)
      }
    },
    // A kick throws a cycling control on round its circle at once.
    kick: () => {
      if (state === 'cycling' && round !== null)
        move(round.kick(now() - started))
    },
    // Every move the hand makes. A hand on a control that is moving by itself
    // takes it back.
    hand: (to: HandAt) => {
      if (running()) {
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

// Plays a recorder into `onMove` for the life of the component.
export function useDriven(loop: GestureLoop, onMove: (at: HandAt) => void) {
  const moved = useEffectEvent(onMove)
  useEffect(() => {
    loop.drive(to => moved(to))
    return () => loop.stop()
  }, [loop])
}

// One recorder for the life of the component, playing into `onMove`.
export function useGestureLoop(onMove: (at: HandAt) => void) {
  const [loop] = useState(() => createGestureLoop())
  useDriven(loop, onMove)
  return loop
}

const LABELS: Record<LoopState, string> = {
  idle: 'Record a move',
  recording: 'Stop recording',
  playing: 'Stop the loop',
  cycling: 'Record a move',
}

export const loopLabel = (state: LoopState) => LABELS[state]
