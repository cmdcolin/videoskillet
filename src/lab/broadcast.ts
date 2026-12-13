import { useEffect, useState } from 'react'

import { PICTURE_FAILED, useNotice } from './notice'
import { tuner } from './tuner'
import guide from './tvGuide.json'

import type { Engine } from '../core/gpu/pipeline'
import type { Tape } from './tuner'
import type { Picture } from './useLabEngine'

export const NEXT_STORY_GRACE_MS = 1500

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

const SHOWS = new Map(Object.entries(guide.shows))

const SHOW_OF_CUT = new Map(
  guide.channels.flatMap(c =>
    c.cuts.map(cut => [cut.base + SUFFIX, SHOWS.get(cut.show)] as const),
  ),
)

export const showOfCut = (url: string) => SHOW_OF_CUT.get(url)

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
  const notice = useNotice()

  useEffect(() => {
    const tapes = tuner(CUTS)
    let tape: Tape | null = null
    let live = true
    const start = () => playFromMiddle(video)
    video.addEventListener('loadedmetadata', start, { once: true })
    tapes.once(channel)?.then(
      t => {
        if (live) {
          tape = t
          video.src = t.blob
          engine.setVideoSourceB(video)
          engine.setSourceBEnabled(true)
        }
      },
      () => {
        if (live) notice(PICTURE_FAILED)
      },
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
  }, [engine, channel, video, notice])
}

// A still on the engine's A input, for a story set somewhere other than a
// station.
export function useBackdrop(
  url: string,
  showPicture: (picture: Picture) => void,
  showPortrait: (graceMs?: number) => void,
) {
  const notice = useNotice()

  useEffect(() => {
    let live = true
    void fetch(url)
      .then(r => r.blob())
      .then(blob => createImageBitmap(blob))
      .then(
        bitmap => {
          if (live) showPicture({ kind: 'image', bitmap })
        },
        () => {
          if (live) notice(PICTURE_FAILED)
        },
      )
    return () => {
      live = false
      showPortrait(NEXT_STORY_GRACE_MS)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [url])
}

// A clip from the bucket or a camera's stream on the engine's B input, for a
// story that keys it over input A.
export function useForeground(engine: Engine, from: string | MediaStream) {
  const [video] = useState(tvVideo)
  const notice = useNotice()

  useEffect(() => {
    const failed = () => notice(PICTURE_FAILED)
    video.addEventListener('error', failed)
    if (typeof from === 'string') video.src = from
    else video.srcObject = from
    void video.play().catch(() => {})
    engine.setVideoSourceB(video)
    engine.setSourceBEnabled(true)
    return () => {
      video.removeEventListener('error', failed)
      engine.setSourceBEnabled(false)
      engine.setVideoSourceB(null)
      video.pause()
      video.srcObject = null
      video.removeAttribute('src')
      video.load()
    }
  }, [engine, from, video, notice])

  return video
}

export function useBroadcast(
  engine: Engine,
  channel: number,
  showPicture: (picture: Picture) => void,
  showPortrait: (graceMs?: number) => void,
) {
  const [video] = useState(tvVideo)
  const notice = useNotice()

  useEffect(() => {
    const tapes = tuner(CUTS)
    let tape: Tape | null = null
    let live = true
    const start = () => playFromMiddle(video)
    video.addEventListener('loadedmetadata', start, { once: true })
    showPicture({ kind: 'video', el: video })
    tapes.once(channel)?.then(
      t => {
        if (live) {
          tape = t
          video.src = t.blob
        }
      },
      () => {
        if (live) notice(PICTURE_FAILED)
      },
    )
    return () => {
      live = false
      video.removeEventListener('loadedmetadata', start)
      video.pause()
      video.removeAttribute('src')
      video.load()
      if (tape !== null) tapes.release(tape)
      tapes.dispose()
      showPortrait(NEXT_STORY_GRACE_MS)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, channel, video])

  return video
}
