import { useEffect, useRef, useState } from 'react'

import { useControlReading } from './ControlsContext'
import { AUDIO_HELP_URL } from './links'
import { Meter } from './Meter'
import { targetLabel } from './modSlots'
import { useModSlotsApi } from './ModSlotsContext'
import styles from './SoundLine.module.css'

import type { Controls } from '../core/controls'
import type { AudioState } from '../core/signal/audiostate'
import type { ModSource } from '../core/signal/modstate'
import type { AudioMode } from './useAudio'

// The controls that patch the sound into the set, by what each one moves.
const PATCHED_BY = [
  ['audioRoll', 'vertical hold'],
  ['audioTear', 'horizontal hold'],
  ['audioSagUs', 'high voltage'],
  ['audioLoad', 'HV tank'],
  ['audioBendUs', 'deflection'],
  ['audioIre', 'video in'],
  ['audioHueDeg', 'hue'],
  ['synthAudioFm', 'synth pitch'],
] as const

const HEARING: ReadonlySet<ModSource> = new Set([
  'level',
  'hit',
  'climb',
  'note',
])

// Added on top of the board on screen. It is applied only while every one of
// these controls is at 0, so it overwrites no setting. `audioLoad` and
// `audioBendUs` stay out because a low note draws a clean sine down the raster
// through either one.
const MOVE_WITH_SOUND = {
  audioRoll: 5,
  audioTear: 400,
  audioSagUs: 24,
} satisfies Partial<Controls>

// How long the input has to stay silent before the line says so.
const QUIET_MS = 3000
// `level` is relative to the input's recent peak, with a floor under the peak,
// so room noise on an open microphone reads below this.
const AUDIBLE = 0.1

function useQuiet(audio: AudioState | null) {
  const [quiet, setQuiet] = useState(false)
  useEffect(() => {
    if (audio === null) return undefined
    let heard = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      if (audio.level > AUDIBLE) heard = now
      setQuiet(now - heard > QUIET_MS)
    }, 250)
    return () => clearInterval(id)
  }, [audio])
  return quiet
}

const SILENT: Record<Exclude<AudioMode, 'off'>, string> = {
  mic: 'no sound is reaching the microphone. Turn the sound up, or pick another input under audio settings.',
  system:
    'no sound is coming from the share. Start something playing in the shared tab.',
  file: 'no sound is coming from the file. It may be paused or silent here.',
  video:
    'no sound is coming from the picture. Load a video with sound as source A or B.',
}

const plainError = (error: string) =>
  error.startsWith('microphone') && error.includes('NotAllowedError')
    ? 'the browser blocked the microphone. Allow it from the address bar, then pick microphone again.'
    : error.startsWith('microphone') && error.includes('NotFoundError')
      ? 'no microphone was found. Plug one in, then pick microphone again.'
      : error.startsWith('playback failed')
        ? 'the browser could not play that file. Try an mp3 or a wav.'
        : error

// One line under the source pickers, saying whether sound is arriving and what
// in the picture follows it. The Sound stage is folded when a sound is picked
// from those pickers, so a refusal or a silent input has to be said here.
export function SoundLine(props: {
  mode: AudioMode
  audioState: AudioState | null
  error: string | null
  onMove: (patch: typeof MOVE_WITH_SOUND) => void
  onSettings: () => void
}) {
  const on = props.mode !== 'off'
  const settings = useRef<HTMLButtonElement>(null)
  const quiet = useQuiet(on ? props.audioState : null)
  const patched = useControlReading(c =>
    PATCHED_BY.filter(([key]) => c[key] !== 0)
      .map(([, name]) => name)
      .join(', '),
  )
  const { slots, master } = useModSlotsApi()
  const routed = slots.flatMap(s =>
    s.target !== '' &&
    s.on &&
    s.depth > 0 &&
    master > 0 &&
    HEARING.has(s.source)
      ? [targetLabel(s.target)]
      : [],
  )
  const driven = [...new Set([patched, ...routed])].filter(t => t !== '')

  if (props.error !== null)
    return (
      <div className={styles.line} role="status">
        <span className={styles.text}>
          {plainError(props.error)}{' '}
          <a href={AUDIO_HELP_URL} target="_blank" rel="noreferrer">
            troubleshooting
          </a>
        </span>
      </div>
    )
  if (props.mode === 'off') return null
  return (
    <div className={styles.line}>
      <span className={styles.text} role="status">
        {quiet
          ? SILENT[props.mode]
          : driven.length === 0
            ? 'nothing in the picture follows the sound yet.'
            : `sound moves ${driven.join(', ')}.`}
      </span>
      {props.audioState === null ? null : (
        <span className={styles.meter} aria-hidden>
          <Meter audio={props.audioState} orient="h" />
        </span>
      )}
      {quiet || driven.length > 0 ? null : (
        <button
          type="button"
          className={styles.act}
          onClick={() => {
            // This button goes away once the sound moves something, so the
            // focus is handed to its neighbour.
            settings.current?.focus()
            props.onMove(MOVE_WITH_SOUND)
          }}
        >
          move the picture with it
        </button>
      )}
      <button
        ref={settings}
        type="button"
        className={styles.more}
        onClick={props.onSettings}
      >
        audio settings
      </button>
    </div>
  )
}
