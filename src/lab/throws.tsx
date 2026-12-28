import { useEffect, useEffectEvent, useRef, useState } from 'react'

import styles from './lab.module.css'
import { useMore } from './moreContext'
import { typing } from './typing'
import { usePress } from './usePress'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

// The keys that play throws, in order. The page has F for full screen.
export type ThrowKey = 'a' | 's' | 'd' | 'g' | 'h' | 'j'

// A fault the hand puts in and takes out: the board travels to `peak` over the
// first half of `frames`, stays there while the button or key is held, and
// travels back over the second half when it is let go.
export interface Throw {
  name: string
  key: ThrowKey
  peak: Partial<Controls>
  frames: number
  // Holds something besides the board for as long as the throw is in, and hands
  // back the way to let it go.
  hold?: () => () => void
}

// A tap holds the fault this long, so it reads as one beat and not a blip.
export const BEAT_MS = 220

const noCut = () => {}

function useThrows(
  engine: Engine,
  throws: readonly Throw[],
  // How many have a button.
  show: number,
) {
  const [held, setHeld] = useState<string | null>(null)
  const live = useRef<{ throw: Throw; at: number; let: () => void } | null>(
    null,
  )
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const tapping = useRef(false)
  // Lets go of what the last throw held besides the board.
  const dropped = useRef(noCut)

  const press = (t: Throw) => {
    clearTimeout(timer.current)
    // One throw is in at a time, so the last one's hold goes as this one comes.
    if (tapping.current || live.current !== null) dropped.current()
    tapping.current = false
    const heal = engine.startFault({
      peak: t.peak,
      frames: t.frames,
      cut: 0.5,
      held: true,
      onCut: noCut,
    })
    const drop = t.hold?.() ?? noCut
    dropped.current = drop
    live.current = {
      throw: t,
      at: performance.now(),
      let: () => {
        heal()
        drop()
      },
    }
    setHeld(t.name)
  }

  const release = (name: string) => {
    const running = live.current
    if (running?.throw.name !== name) return
    live.current = null
    setHeld(null)
    const wait = BEAT_MS - (performance.now() - running.at)
    if (wait <= 0) {
      running.let()
      return
    }
    tapping.current = true
    timer.current = setTimeout(() => {
      tapping.current = false
      running.let()
    }, wait)
  }

  // Heals the fault at once, for a press that was the start of a scroll.
  const drop = (name: string) => {
    const running = live.current
    if (running?.throw.name !== name) return
    live.current = null
    setHeld(null)
    running.let()
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (e.type === 'keyup') {
      const running = live.current?.throw
      if (running?.key === key) release(running.name)
      return
    }
    const t = throws.find(x => x.key === key)
    if (t === undefined) return
    e.preventDefault()
    if (!e.repeat) press(t)
  })

  const onBlur = useEffectEvent(() => {
    if (live.current !== null) release(live.current.throw.name)
  })

  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e)
    const blur = () => onBlur()
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', blur)
    }
  }, [])

  // A throw taken off the row while it is held is let go.
  const names = throws
    .slice(0, show)
    .map(t => t.name)
    .join('|')
  useEffect(() => {
    const running = live.current?.throw.name
    if (running !== undefined && !names.split('|').includes(running)) {
      release(running)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [names])

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      if (live.current !== null || tapping.current) {
        engine.startFault({ peak: {}, frames: 1, cut: 0, onCut: noCut })
        dropped.current()
      }
    },
    [engine],
  )

  return { held, press, release, drop }
}

// A finger takes the button at once and keeps it while it drifts, so a held
// throw lets go only when the finger lifts. A quick swipe over it scrolls.
function ThrowButton({
  name,
  hotkey,
  thrown,
  onPress,
  onRelease,
  onDrop,
}: {
  name: string
  hotkey: string
  thrown: boolean
  onPress: () => void
  onRelease: () => void
  onDrop: () => void
}) {
  const { ref, handlers } = usePress<HTMLButtonElement>({
    eager: true,
    down: onPress,
    move: () => {},
    up: onRelease,
    cancel: onDrop,
  })
  return (
    <button
      ref={ref}
      type="button"
      data-throw
      aria-keyshortcuts={hotkey}
      className={`${styles.throw} ${thrown ? styles.thrown : ''}`}
      {...handlers}
      onContextMenu={e => e.preventDefault()}
      onClick={e => {
        // A click from Enter or Space carries no pointer press of its own.
        if (e.detail === 0) {
          onPress()
          onRelease()
        }
      }}
    >
      {name} <kbd aria-hidden="true">{hotkey}</kbd>
    </button>
  )
}

// The throws as buttons, for a line that has others beside them: press and hold
// puts the fault in, and letting go springs it back. Each also answers to its
// key, held the same way, whether its button shows or not.
export function ThrowButtons({
  engine,
  throws,
  show,
}: {
  engine: Engine
  throws: readonly Throw[]
  // How many of them, from the first, have a button.
  show?: number
}) {
  const { held, press, release, drop } = useThrows(
    engine,
    throws,
    show ?? throws.length,
  )
  return throws
    .slice(0, show)
    .map(t => (
      <ThrowButton
        key={t.name}
        name={t.name}
        hotkey={t.key.toUpperCase()}
        thrown={held === t.name}
        onPress={() => press(t)}
        onRelease={() => release(t.name)}
        onDrop={() => drop(t.name)}
      />
    ))
}

// How many of a page's throws show before More controls is pressed.
const OUT_FRONT = 3

// A page's throws in a row of their own.
export function Throws({
  engine,
  throws,
  label = 'Hold to wreck it',
}: {
  engine: Engine
  throws: readonly Throw[]
  label?: string
}) {
  const more = useMore()
  return (
    <div className={styles.row} role="group" aria-label={label}>
      <span className={styles.lineLabel} aria-hidden="true">
        Hold
      </span>
      <ThrowButtons
        engine={engine}
        throws={throws}
        show={more ? throws.length : OUT_FRONT}
      />
    </div>
  )
}
