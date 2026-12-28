import { useEffect, useRef, useState } from 'react'

import { canShare, deliver, useCapture, useMediaQuery } from '../ui/LabDiagram'

import type { Engine } from '../core/gpu/pipeline'
import type { RefObject } from 'react'

interface Shot {
  blob: Blob
  name: string
  url: string
}

export interface Clip {
  filming: boolean
  // A stopped clip still being written to its file.
  finishing: boolean
  since: number
  // A finished clip waiting for the reader to share it.
  shot: Shot | null
  press: () => void
  share: () => void
  discard: () => void
}

// How wide a clip is filmed at the least. A phone's screen is this sharp
// already, so filming asks no more of its GPU.
const FILM_WIDTH = { phone: 720, desk: 960 }

// Films the picture with whatever sound is playing. A phone holds the finished
// clip, because its share sheet opens only from a tap and that is also the way
// into its photo library. Anything else downloads the file.
export function useClip(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  engine: Engine | null,
  name: string,
  drawAtLeast: (width: number) => void,
  onSay: (message: string) => void,
): Clip {
  const coarse = useMediaQuery('(pointer: coarse)')
  const engineRef = useRef(engine)
  useEffect(() => {
    engineRef.current = engine
  }, [engine])
  const [shot, setShot] = useState<Shot | null>(null)
  const [since, setSince] = useState(0)
  const capture = useCapture(
    canvasRef,
    name,
    message => {
      drawAtLeast(0)
      onSay(message)
    },
    (blob, file) => {
      drawAtLeast(0)
      const made = { blob, name: file }
      if (coarse && canShare(made))
        setShot({ ...made, url: URL.createObjectURL(blob) })
      else void deliver(made)
    },
    {
      // A phone's own camera records 30 frames a second, and its encoder has
      // half the work to keep up with.
      fps: { num: coarse ? 30 : 60, den: 1 },
      channels: 2,
      audio: () => engineRef.current?.audioState.recorded() ?? null,
      engine: () => engineRef.current,
      onLowStorage: onSay,
    },
  )
  const { recording, finishing, toggleRecord } = capture

  useEffect(() => {
    if (shot === null) return undefined
    const { url } = shot
    return () => URL.revokeObjectURL(url)
  }, [shot])

  // A clip ends when the page is hidden, so locking the phone keeps what was
  // filmed and adds no frozen frames to it.
  const live = useRef({ recording, toggleRecord })
  useEffect(() => {
    live.current = { recording, toggleRecord }
  })
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && live.current.recording) live.current.toggleRecord()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  return {
    filming: recording,
    finishing,
    since,
    shot,
    press: () => {
      if (!recording) {
        setShot(null)
        setSince(performance.now())
        drawAtLeast(coarse ? FILM_WIDTH.phone : FILM_WIDTH.desk)
      }
      toggleRecord()
    },
    share: () => {
      if (shot === null) return
      void deliver(shot).then(went => {
        if (went) setShot(null)
      })
    },
    discard: () => setShot(null),
  }
}
