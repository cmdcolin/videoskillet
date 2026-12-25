import { useEffect, useRef, useState } from 'react'

import { useCapture } from '../ui/useCapture'
import { useToast } from '../ui/useToast'

import type { InputTap } from '../core/signal/audiostate'
import type { Shot } from '../ui/deliver'
import type { FrameSource } from '../ui/useCapture'
import type { Failure } from './failure'
import type { Mode } from './Modes'
import type { RefObject } from 'react'

const DOUBLE_TAP_MS = 600

// The shutter: a still or a take of the canvas, the last one held as a shot.
export function useShutter(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  name: string,
  onError: (failure: Failure | null) => void,
  audio: () => InputTap | null,
  engine: () => FrameSource | null,
) {
  const [mode, setMode] = useState<Mode>('photo')
  const [shot, setShot] = useState<Shot | null>(null)
  const [recSince, setRecSince] = useState(0)
  const [toast, setToast] = useToast()
  const shotRef = useRef<Shot | null>(null)
  const told = useRef(false)

  const capture = useCapture(
    canvasRef,
    name,
    message => onError({ during: 'shutter', error: message }),
    (blob, file) => {
      // The first time a shot nobody saved is replaced, say how saving works.
      if (shotRef.current?.saved === false && !told.current) {
        told.current = true
        setToast(
          'Tap the small picture to save a shot. The next one replaces it.',
        )
      }
      const next = {
        blob,
        name: file,
        url: URL.createObjectURL(blob),
        video: blob.type.startsWith('video/'),
        saved: false,
      }
      shotRef.current = next
      setShot(next)
    },
    // 30fps, which is what a phone's own camera records, and half the
    // encoding a phone's encoder has to keep up with. Frames come off the
    // engine into memory, because Chrome on Mali phones cannot read a frame
    // built on the WebGPU canvas back for the encoder.
    {
      clock: true,
      fps: { num: 30, den: 1 },
      audio,
      engine,
      onLowStorage: setToast,
    },
  )

  useEffect(() => {
    if (shot === null) return undefined
    const url = shot.url
    return () => URL.revokeObjectURL(url)
  }, [shot])

  // A second tap on record close behind the first is a doubled tap, which
  // would cancel the take before it starts or stop it at once.
  const lastRecordPress = useRef(-Infinity)
  const press = () => {
    onError(null)
    if (mode === 'photo') {
      capture.grabStill()
    } else {
      const at = performance.now()
      if (at - lastRecordPress.current < DOUBLE_TAP_MS) return
      lastRecordPress.current = at
      if (!capture.recording) setRecSince(at)
      capture.toggleRecord()
    }
  }

  // A take ends when the page is hidden, so locking the phone saves what was
  // shot instead of holding a frozen frame for as long as it is locked.
  const recording = useRef(capture.recording)
  const toggle = useRef(capture.toggleRecord)
  useEffect(() => {
    recording.current = capture.recording
    toggle.current = capture.toggleRecord
  })
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && recording.current) toggle.current()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  const markSaved = () => {
    setShot(s => {
      const next = s === null ? s : { ...s, saved: true }
      shotRef.current = next
      return next
    })
  }

  return {
    toast,
    markSaved,
    mode,
    setMode,
    shot,
    recSince,
    recording: capture.recording,
    finishing: capture.finishing,
    press,
  }
}
