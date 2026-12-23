import { useEffect, useRef, useState } from 'react'

import { BAR } from '../core/signal/songscore'
import { ResetButton } from '../ui/LabDiagram'
import { STEPS } from './drumMachine'
import styles from './lab.module.css'
import { FIRST_PATTERN, patternCodec, VOICES } from './steps'

import type { Drums } from './drumMachine'
import type { CSSProperties, KeyboardEvent } from 'react'

// Each voice takes the colour of the pin board column it drives: the kick
// the kick's, the clap the envelope's, which it strikes.
const COLOURS: Record<string, string> = {
  kick: '#3f6fd6',
  clap: '#e7b324',
  hat: '#ece6d6',
  acid: '#3d9a4f',
}

const STEPS_KEYS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

const pinColour = (pin: string): CSSProperties & Record<'--pin', string> => ({
  '--pin': pin,
})

const key = (voice: number, step: number) => voice * BAR + step

// The sequencer: a bar of sixteenths for each voice, which the Steps loop
// repeats, laid out as the drum grid in bender is. A press or a drag sets or
// clears steps and starts the Steps loop when
// something else, or nothing, is playing. The column the loop is on lights.
export function StepGrid({ drums }: { drums: Drums }) {
  const keys = useRef<(HTMLButtonElement | null)[]>([])
  const [focusAt, setFocusAt] = useState(0)
  const { pattern } = drums
  const live = useRef(drums)
  useEffect(() => {
    live.current = drums
  })

  useEffect(() => {
    let shown: number | null = null
    let frame = requestAnimationFrame(function draw() {
      frame = requestAnimationFrame(draw)
      const at = live.current.step()
      const now = at === null ? null : at % BAR
      if (now === shown) return
      VOICES.forEach((_, v) => {
        if (shown !== null)
          keys.current[key(v, shown)]?.removeAttribute('data-now')
        if (now !== null)
          keys.current[key(v, now)]?.setAttribute('data-now', '')
      })
      shown = now
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  // A press writes on the way down, and a drag across the row writes the
  // same to every step it crosses: off a dark step it draws a run, off a lit
  // one it clears one. A drag can end anywhere, so the window hears the
  // release.
  const paint = useRef<boolean | null>(null)
  useEffect(() => {
    const release = () => {
      paint.current = null
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [])

  const write = (voice: number, n: number, on: boolean) => {
    if (pattern[voice]![n] !== on) drums.setStep(voice, n, on)
    if (drums.playing !== STEPS) drums.toggleTrack(STEPS)
  }

  const move = (
    e: KeyboardEvent<HTMLButtonElement>,
    voice: number,
    n: number,
  ) => {
    const by = STEPS_KEYS[e.key]
    if (by === undefined) return
    e.preventDefault()
    const v = Math.min(VOICES.length - 1, Math.max(0, voice + by[0]))
    const s = Math.min(BAR - 1, Math.max(0, n + by[1]))
    setFocusAt(key(v, s))
    keys.current[key(v, s)]?.focus()
  }

  const first =
    patternCodec.write(pattern) === patternCodec.write(FIRST_PATTERN)

  return (
    <div className={styles.stepLine}>
      <div className={styles.stepGrid} role="group" aria-label="Step sequencer">
        {VOICES.map((voice, v) => (
          <div
            key={voice.slug}
            className={styles.stepRow}
            style={pinColour(COLOURS[voice.slug]!)}
          >
            <span className={styles.stepVoice}>{voice.name}</span>
            {pattern[v]!.map((on, n) => (
              <button
                key={n}
                ref={el => {
                  keys.current[key(v, n)] = el
                }}
                type="button"
                className={styles.stepKey}
                data-beat={n % 4 === 0 ? '' : undefined}
                aria-label={`${voice.name} step ${n + 1}`}
                aria-pressed={on}
                tabIndex={key(v, n) === focusAt ? 0 : -1}
                onFocus={() => setFocusAt(key(v, n))}
                onPointerDown={e => {
                  if (e.button !== 0) return
                  // A touch captures the pointer to the key it landed on,
                  // and a captured pointer never enters the next key.
                  if (e.currentTarget.hasPointerCapture(e.pointerId))
                    e.currentTarget.releasePointerCapture(e.pointerId)
                  paint.current = !on
                  write(v, n, !on)
                }}
                onPointerEnter={e => {
                  if ((e.buttons & 1) !== 0 && paint.current !== null)
                    write(v, n, paint.current)
                }}
                // A key worked by Enter or the space bar; a pointer's press
                // was written on the way down.
                onClick={e => {
                  if (e.detail === 0) write(v, n, !on)
                }}
                onKeyDown={e => move(e, v, n)}
              />
            ))}
          </div>
        ))}
      </div>
      <button
        type="button"
        className={styles.stepPlay}
        onClick={() => drums.toggleTrack(STEPS)}
      >
        {drums.playing === STEPS ? 'Stop steps' : 'Play steps'}
      </button>
      <ResetButton
        label="Reset steps"
        disabled={first}
        onClick={() => drums.setPattern(FIRST_PATTERN)}
      />
    </div>
  )
}
