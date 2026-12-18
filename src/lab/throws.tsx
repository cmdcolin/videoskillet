import { useEffect, useEffectEvent, useRef, useState } from 'react'

import styles from './lab.module.css'
import { useOnScreen } from './onScreen'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { MouseEvent } from 'react'

// A fault the hand puts in and takes out: the board travels to `peak` over the
// first half of `frames`, stays there while the button or key is held, and
// travels back over the second half when it is let go.
export interface Throw {
  name: string
  key: string
  peak: Partial<Controls>
  frames: number
}

// A tap holds the fault this long, so it reads as one beat and not a blip.
export const BEAT_MS = 220

const noCut = () => {}

const typing = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement

function useThrows(engine: Engine, throws: readonly Throw[]) {
  const [held, setHeld] = useState<string | null>(null)
  const live = useRef<{ throw: Throw; at: number; let: () => void } | null>(
    null,
  )
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const tapping = useRef(false)

  const press = (t: Throw) => {
    clearTimeout(timer.current)
    tapping.current = false
    live.current = {
      throw: t,
      at: performance.now(),
      let: engine.startFault({
        peak: t.peak,
        frames: t.frames,
        cut: 0.5,
        held: true,
        onCut: noCut,
      }),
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

  const onScreen = useOnScreen()
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!onScreen || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey)
      return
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
  const names = throws.map(t => t.name).join('|')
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
      }
    },
    [engine],
  )

  return { held, press, release }
}

// The throws as buttons, for a row of hits: press and hold puts the fault in,
// and letting go springs it back. Each also answers to its key, held the same
// way.
export function ThrowButtons({
  engine,
  throws,
}: {
  engine: Engine
  throws: readonly Throw[]
}) {
  const { held, press, release } = useThrows(engine, throws)
  return throws.map(t => (
    <button
      key={t.name}
      type="button"
      data-throw
      aria-keyshortcuts={t.key.toUpperCase()}
      className={`${styles.throw} ${held === t.name ? styles.thrown : ''}`}
      onPointerDown={e => {
        if (e.button !== 0) return
        // The press stays with the button while the finger drifts, so a held
        // throw lets go only when the finger lifts.
        e.currentTarget.setPointerCapture(e.pointerId)
        press(t)
      }}
      onContextMenu={e => e.preventDefault()}
      onPointerUp={() => release(t.name)}
      onPointerCancel={() => release(t.name)}
      onClick={(e: MouseEvent) => {
        // A click from Enter or Space carries no pointer press of its own.
        if (e.detail === 0) {
          press(t)
          release(t.name)
        }
      }}
    >
      {t.name} <kbd aria-hidden="true">{t.key.toUpperCase()}</kbd>
    </button>
  ))
}

// A row of throws on its own, for a story with no hits beside them.
export function Throws({
  engine,
  throws,
  label = 'Throws',
}: {
  engine: Engine
  throws: readonly Throw[]
  label?: string
}) {
  return (
    <div className={styles.row} role="group" aria-label={label}>
      <ThrowButtons engine={engine} throws={throws} />
    </div>
  )
}
