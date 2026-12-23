import { useEffect, useRef, useState } from 'react'

import { useControlReading } from './ControlsContext'
import { AUDIO_HELP_URL } from './links'
import { Meter } from './Meter'
import { targetLabel } from './modSlots'
import { useModSlotsApi } from './ModSlotsContext'
import { matchPreset } from './presets'
import styles from './SoundLine.module.css'

import type { Controls } from '../core/controls'
import type { AudioState } from '../core/signal/audiostate'
import type { ModSource } from '../core/signal/modstate'
import type { AudioMode } from './useAudio'

// The controls that patch the sound into the set, by what each one does to the
// picture.
const PATCHED_BY = [
  ['audioRoll', 'roll'],
  ['audioTear', 'tear'],
  ['audioSagUs', 'sag'],
  ['audioLoad', 'ringing'],
  ['audioBendUs', 'bend'],
  ['audioIre', 'video level'],
  ['audioHueDeg', 'hue'],
  ['synthAudioFm', 'synth pitch'],
] as const

// How many of them the line names before it counts the rest, to stay short.
const NAMED = 3

const HEARING: ReadonlySet<ModSource> = new Set([
  'level',
  'hit',
  'climb',
  'note',
])

// Added on top of the board on screen. The offer shows only while every
// control in PATCHED_BY is at 0, so it overwrites no setting. `audioLoad` and
// `audioBendUs` stay out because a low note draws a clean sine down the raster
// through either one.
const MOVE_WITH_SOUND = {
  audioRoll: 5,
  audioTear: 400,
  audioSagUs: 24,
}

// Added with it on the clean preset only, where the picture would otherwise
// shift and bend with no damage on it. The tape's chroma noise and timing
// faults stay out because the hold faults turn them into rainbow rows.
const TAPE_WEAR = {
  noiseIre: 3,
  lumaMHz: 2.6,
  headSwitchNoise: 0.8,
  headSwitchShiftUs: 1.5,
  dropoutRate: 8,
  dropoutLenUs: 9,
  ghostGain: 0.2,
  ghostDelayUs: 2.5,
  hvSagUs: 4,
}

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
  mic: 'no sound from the microphone.',
  system: 'no sound from the shared tab.',
  file: 'no sound from the file.',
  video: 'no sound from the clip.',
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
  onMove: (patch: Partial<Controls>) => void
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
  const clean = useControlReading(c => matchPreset(c)?.name === 'clean')
  const { slots, master } = useModSlotsApi()
  const routed = slots.flatMap(s =>
    s.target !== '' &&
    s.on &&
    s.depth !== 0 &&
    master > 0 &&
    HEARING.has(s.source)
      ? [targetLabel(s.target)]
      : [],
  )
  const driven = [...new Set([...patched.split(', '), ...routed])].filter(
    t => t !== '',
  )
  const named =
    driven.length <= NAMED
      ? driven.join(', ')
      : `${driven.slice(0, NAMED).join(', ')} and ${driven.length - NAMED} more`
  const offer = !quiet && driven.length === 0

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
      {/* The button says this to the eye, so the sentence is for a screen
          reader alone while the offer is up. */}
      <span className={offer ? styles.unseen : styles.text} role="status">
        {quiet
          ? SILENT[props.mode]
          : offer
            ? 'nothing in the picture follows the sound yet.'
            : `sound drives ${named}.`}
      </span>
      {props.audioState === null ? null : (
        <span className={offer ? styles.meterWide : styles.meter} aria-hidden>
          <Meter audio={props.audioState} orient="h" />
        </span>
      )}
      {offer ? (
        <button
          type="button"
          className={styles.act}
          onClick={() => {
            // This button goes away once the sound moves something, so the
            // focus is handed to its neighbour.
            settings.current?.focus()
            props.onMove(
              clean ? { ...MOVE_WITH_SOUND, ...TAPE_WEAR } : MOVE_WITH_SOUND,
            )
          }}
        >
          move the picture with it
        </button>
      ) : null}
      <button
        ref={settings}
        type="button"
        className={styles.more}
        aria-label="audio settings"
        onClick={props.onSettings}
      >
        adjust
      </button>
    </div>
  )
}
