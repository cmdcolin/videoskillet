import { useEffect, useRef, useState } from 'react'

import { hearSong, hearSound } from '../core/signal/hearsong'
import { scorePlayer, songScore } from '../core/signal/songscore'
import { usePersistedString } from './storage'

import type { EngineApi } from '../core/gpu/engineapi'
import type { Score } from '../core/signal/songscore'

export const AUDIO_MODES = ['off', 'mic', 'system', 'file', 'video'] as const
export type AudioMode = (typeof AUDIO_MODES)[number]

export const AUDIO_DESC: Record<AudioMode, string> = {
  off: 'Off — no audio in',
  mic: 'Microphone — live room sound',
  system: 'System audio — a shared tab or screen, in Chrome and Edge',
  file: 'File… — play a music or video file',
  video: 'Video — the clip on screen, its own sound',
}

// What a share with no sound in it needs said. The browser gives no way to ask
// for audio and be told in advance whether this surface can carry it, so the
// picker is the only place the answer arrives, and by then the share is made.
const NO_SHARE_AUDIO =
  'no sound in that share — pick a tab and tick “Also share tab audio”. Firefox and Safari share no sound, so pick a loopback device as the microphone there.'

// Backing out of the share picker rejects exactly like a failure does. The
// screen *source* draws the same distinction for the same reason (useEngine's
// startScreen): a picker the user closed is a decision, not a fault, and a
// banner over the picture is the wrong answer to it.
const isAbort = (e: unknown): boolean =>
  e instanceof DOMException &&
  (e.name === 'AbortError' || e.name === 'NotAllowedError')

// Audio input state for the UI. The per-line waveform goes straight to the GPU
// each frame without touching React, and so does the level: the meter reads
// engine.audioState itself every animation frame, and the seek bar reads the
// element's position the same way. Only the file's duration comes back through
// state, polled at 10 Hz while a source is on; an unchanged value does not
// re-render.
//
// One source at a time, which is what makes this a picker rather than a set of
// switches: the clip's own sound track is a mode here (routeVideo, into the same
// analyser) rather than a button in Vaporwave, so picking a mic mutes the clip
// instead of leaving both on the wire. That exclusion is also the safe answer —
// a mic listening to a room with the clip playing out loud is a howl.
export function useAudio(
  engine: Pick<EngineApi, 'audioState'> | null,
  routeVideo: (on: boolean) => void,
) {
  const [mode, setMode] = useState<AudioMode>('off')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  // A file source's length; 0 until metadata lands.
  const [duration, setDuration] = useState(0)
  const [chosenMic, setChosenMic] = usePersistedString('audioInputDevice')
  const [micId, setMicId] = useState('')
  const [mics, setMics] = useState<{ id: string; label: string }[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  // The playing file, held to pause it and free its blob URL on the next pick.
  const elRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    let id = 0
    if (mode !== 'off' && engine !== null) {
      id = window.setInterval(() => {
        const el = elRef.current
        if (el !== null) {
          setDuration(Number.isFinite(el.duration) ? el.duration : 0)
        }
      }, 100)
    }
    return () => clearInterval(id)
  }, [mode, engine])

  // A microphone, a shared tab or a clip has no file to read ahead, so its beat
  // is learned from the last half minute of it.
  useEffect(() => engine?.audioState.learnBeat(hearSound), [engine])

  // A song with a steady beat plays the picture from its score, which takes a
  // few seconds to work out. Until then, and for any other sound, the engine's
  // detector follows it.
  const [score, setScore] = useState<Score | null>(null)
  useEffect(() => {
    if (score === null || engine === null) return undefined
    const audio = engine.audioState
    const follow = scorePlayer(audio)
    let frame = requestAnimationFrame(function look() {
      frame = requestAnimationFrame(look)
      const el = elRef.current
      if (el !== null && !el.paused) follow(score, el.currentTime)
    })
    return () => {
      cancelAnimationFrame(frame)
      audio.phrase = null
      audio.note = null
    }
  }, [score, engine])

  const stop = () => {
    const el = elRef.current
    if (el !== null) {
      el.pause()
      URL.revokeObjectURL(el.src)
      elRef.current = null
    }
    // Mutes and unroutes the clips too: they are one of the things this
    // picker picks between, so leaving them on the analyser while something
    // else is selected would put two sources on one wire.
    routeVideo(false)
    engine?.audioState.disconnect()
    setMode('off')
    setScore(null)
    setName('')
    setDuration(0)
  }

  // The list keeps what it had when the browser will not enumerate: the mic
  // already granted goes on working either way.
  const listMics = () => {
    navigator.mediaDevices.enumerateDevices().then(
      devices =>
        setMics(
          devices
            .filter(d => d.kind === 'audioinput' && d.deviceId !== '')
            .map((d, i) => ({
              id: d.deviceId,
              label: d.label === '' ? `Input ${i + 1}` : d.label,
            })),
        ),
      () => {},
    )
  }

  useEffect(() => {
    const devices = 'mediaDevices' in navigator ? navigator.mediaDevices : null
    devices?.addEventListener('devicechange', listMics)
    return () => devices?.removeEventListener('devicechange', listMics)
  }, [])

  const enableMic = (deviceId: string | null) => {
    if (engine !== null) {
      stop()
      engine.audioState
        .enableMic(deviceId, () => stop())
        .then(
          active => {
            if (active !== null) {
              setMode('mic')
              setMicId(active)
              listMics()
            }
          },
          (e: unknown) => setError(`microphone unavailable: ${String(e)}`),
        )
    }
  }

  // Like the mic, this gives up the current input before asking rather than
  // after: the picker is the browser's, and what it hands back is a whole new
  // input either way. Backing out of it therefore leaves the sound off, which
  // is one click from wherever it was.
  const enableSystem = () => {
    if (engine !== null) {
      stop()
      engine.audioState
        .enableSystem(() => stop())
        .then(
          got => {
            if (got === 'ok') setMode('system')
            else if (got === 'no-audio') setError(NO_SHARE_AUDIO)
          },
          (e: unknown) => {
            if (!isAbort(e)) setError(`system audio unavailable: ${String(e)}`)
          },
        )
    }
  }

  const playFile = (file: File | undefined) => {
    if (file !== undefined && engine !== null) {
      stop()
      const el = new Audio(URL.createObjectURL(file))
      el.loop = true
      elRef.current = el
      engine.audioState.enableElement(el)
      void hearSong(file).then(found => {
        if (elRef.current === el && found !== null) setScore(songScore(found))
      })
      el.play().then(
        () => {
          setMode('file')
          setName(file.name)
        },
        (e: unknown) => setError(`playback failed: ${String(e)}`),
      )
    }
  }

  return {
    mode,
    name,
    // The picked track as a transport something else can drive — today the
    // strip's ▶, so a rundown and the song it was cut to start together.
    //
    // Only a picked *file* offers this. 'mic' has no position to start from,
    // and 'video' is the clip's own sound — which the strip is already cutting,
    // so restarting it would fight the source change the row just made.
    //
    // Two verbs and no state of its own: the element is already here, the
    // analyser is already wired to it, and the whole of what was missing was
    // somebody else being able to say "from the top".
    track: {
      loaded: mode === 'file',
      name,
      // From the top, which is what makes the pairing worth anything: the walk
      // and the track are locked at frame zero, and a tempo that is right keeps
      // them together from there.
      restart: () => {
        const el = elRef.current
        if (el !== null && mode === 'file') {
          el.currentTime = 0
          // Rejections are ignored rather than surfaced: this is a second
          // gesture on an element that is already playing under a grant the
          // pick established, so the autoplay refusal `playFile` reports cannot
          // arise here — and a banner over the picture at the top of a take is
          // the worse failure either way.
          el.play().catch(() => {})
        }
      },
      pause: () => {
        if (mode === 'file') elRef.current?.pause()
      },
    },
    audioState: engine === null ? null : engine.audioState,
    error,
    readTime: () => {
      const el = elRef.current
      return el === null ? 0 : el.currentTime
    },
    duration,
    active: mode !== 'off',
    mics,
    micId,
    pickMic: (id: string) => {
      setError(null)
      setChosenMic(id)
      enableMic(id)
    },
    fileInputRef,
    onFile: playFile,
    seek: (time: number) => {
      const el = elRef.current
      if (el !== null) el.currentTime = time
    },
    // Picking 'file' only opens the dialog; state moves once a file is actually
    // chosen, so cancelling leaves whatever is playing alone.
    select: (next: AudioMode) => {
      setError(null)
      if (next === 'off') {
        stop()
      } else if (next === 'mic') {
        enableMic(chosenMic)
      } else if (next === 'system') {
        enableSystem()
      } else if (next === 'video') {
        // Nothing to adopt here: the clips are already elements the engine
        // owns, and it routes whichever slots are live — including ones picked
        // after this, since it re-applies the routing as sources change.
        stop()
        routeVideo(true)
        setMode('video')
      } else {
        fileInputRef.current?.click()
      }
    },
  }
}
