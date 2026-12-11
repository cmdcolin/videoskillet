import { useEffect, useState } from 'react'

import { tuner } from './tuner'
import guide from './tvGuide.json'

import type { Engine } from '../core/gpu/pipeline'
import type { Tape } from './tuner'
import type { Picture } from './useLabEngine'

const AV1 =
  document
    .createElement('video')
    .canPlayType('video/mp4; codecs="av01.0.04M.08, mp4a.40.2"') !== ''

export const SUFFIX = AV1 ? '.av1.mp4' : '.h264.mp4'

export const CUTS: ReadonlyMap<number, readonly string[]> = new Map(
  guide.channels.map(c => [
    c.number,
    c.cuts.map(cut => `${cut.base}${SUFFIX}`),
  ]),
)

export const ROOM = { dry: 1, reverb: 0 }

export function tvVideo() {
  const el = document.createElement('video')
  el.crossOrigin = 'anonymous'
  el.muted = true
  el.loop = true
  el.playsInline = true
  return el
}

const playFromMiddle = (video: HTMLVideoElement) => {
  video.currentTime = video.duration * (0.05 + Math.random() * 0.7)
  void video.play().catch(() => {})
}

// A second picture on the engine's B input, for stories that mix two sources.
export function useSecondPicture(engine: Engine, channel: number) {
  const [video] = useState(tvVideo)

  useEffect(() => {
    const tapes = tuner(CUTS)
    let tape: Tape | null = null
    let live = true
    const start = () => playFromMiddle(video)
    video.addEventListener('loadedmetadata', start, { once: true })
    tapes.take(channel)?.then(
      t => {
        if (live) {
          tape = t
          video.src = t.blob
          engine.setVideoSourceB(video)
          engine.setSourceBEnabled(true)
        }
      },
      () => {},
    )
    return () => {
      live = false
      video.removeEventListener('loadedmetadata', start)
      engine.setSourceBEnabled(false)
      engine.setVideoSourceB(null)
      video.pause()
      video.removeAttribute('src')
      video.load()
      if (tape !== null) tapes.release(tape)
      tapes.dispose()
    }
  }, [engine, channel, video])
}

export function useBroadcast(
  engine: Engine,
  channel: number,
  showPicture: (picture: Picture) => void,
  showPortrait: () => void,
) {
  const [video] = useState(tvVideo)
  const [heard, setHeard] = useState(false)

  useEffect(() => {
    const tapes = tuner(CUTS)
    let tape: Tape | null = null
    let live = true
    const start = () => playFromMiddle(video)
    video.addEventListener('loadedmetadata', start, { once: true })
    tapes.take(channel)?.then(
      t => {
        if (live) {
          tape = t
          video.src = t.blob
          showPicture({ kind: 'video', el: video })
        }
      },
      () => {},
    )
    return () => {
      live = false
      video.removeEventListener('loadedmetadata', start)
      video.pause()
      video.removeAttribute('src')
      video.load()
      engine.audioState.routeMedia([], ROOM)
      engine.audioState.releaseMedia(video)
      engine.setSoundOut(false)
      if (tape !== null) tapes.release(tape)
      tapes.dispose()
      showPortrait()
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, channel, video])

  const listen = () => {
    if (!heard) {
      engine.audioState.routeMedia([video], ROOM)
      engine.setSoundOut(true)
      video.muted = false
      setHeard(true)
    }
  }

  return { heard, listen }
}
