import { useEffect, useState } from 'react'

import { PICTURE_FAILED, useNotice } from './notice'
import guide from './tvGuide.json'

import type { Engine } from '../core/gpu/pipeline'
import type { Cutter } from './cutout'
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

const playFrom = (video: HTMLVideoElement, from: string | MediaStream) => {
  if (typeof from === 'string') video.src = from
  else video.srcObject = from
  void video.play().catch(() => {})
}

const unload = (video: HTMLVideoElement) => {
  video.pause()
  video.srcObject = null
  video.removeAttribute('src')
  video.load()
}

const anyCut = (channel: number) => {
  const cuts = CUTS.get(channel) ?? []
  return cuts[Math.floor(Math.random() * cuts.length)]
}

const tuneIn = (
  video: HTMLVideoElement,
  channel: number,
  failed: () => void,
) => {
  const cut = anyCut(channel)
  const start = () => playFromMiddle(video)
  video.addEventListener('loadedmetadata', start, { once: true })
  video.addEventListener('error', failed)
  if (cut !== undefined) video.src = cut
  return () => {
    video.removeEventListener('loadedmetadata', start)
    video.removeEventListener('error', failed)
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
}

// A second picture on the engine's B input, for stories that mix two sources.
export function useSecondPicture(engine: Engine, channel: number) {
  const [video] = useState(tvVideo)
  const notice = useNotice()

  useEffect(() => {
    const tuneOut = tuneIn(video, channel, () => notice(PICTURE_FAILED))
    const patchIn = () => {
      engine.setVideoSourceB(video)
      engine.setSourceBEnabled(true)
    }
    video.addEventListener('loadeddata', patchIn, { once: true })
    return () => {
      video.removeEventListener('loadeddata', patchIn)
      engine.setSourceBEnabled(false)
      engine.setVideoSourceB(null)
      tuneOut()
    }
  }, [engine, channel, video, notice])
}

// The reader's own picture on the engine's B input.
export function usePictureOnB(engine: Engine, picture: Picture) {
  useEffect(() => {
    if (picture.kind === 'video') engine.setVideoSourceB(picture.el)
    else engine.setImageSourceB(picture.bitmap)
    engine.setSourceBEnabled(true)
    return () => {
      engine.setSourceBEnabled(false)
      engine.setVideoSourceB(null)
    }
  }, [engine, picture])
}

// A still on the engine's A input, for a story set somewhere other than a
// station.
export function useBackdrop(
  url: string,
  showPicture: (picture: Picture) => void,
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
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [url])
}

// A clip from the bucket or a camera's stream on the engine's B input, for a
// story that keys it over input A. A cutter takes the frames on their way to
// B, and until its first frame arrives B shows the picture whole. Changing the
// cutter leaves the clip playing where it was.
export function useForeground(
  engine: Engine,
  from: string | MediaStream,
  cutter: Cutter | null = null,
) {
  const [video] = useState(tvVideo)
  const notice = useNotice()

  useEffect(() => {
    let live = true
    let stop = () => {}
    const whole = () => {
      if (live) engine.setVideoSourceB(video)
    }
    if (cutter !== null)
      void cutter(
        video,
        canvas => {
          if (live) engine.setImageSourceB(canvas)
        },
        whole,
      ).then(halt => {
        if (live) stop = halt
        else halt()
      }, whole)
    return () => {
      live = false
      stop()
      engine.setVideoSourceB(video)
    }
  }, [engine, video, cutter])

  useEffect(() => {
    const failed = () => notice(PICTURE_FAILED)
    video.addEventListener('error', failed)
    playFrom(video, from)
    engine.setVideoSourceB(video)
    engine.setSourceBEnabled(true)
    return () => {
      video.removeEventListener('error', failed)
      engine.setSourceBEnabled(false)
      engine.setVideoSourceB(null)
      unload(video)
    }
  }, [engine, from, video, notice])

  return video
}

export function useBroadcast(
  engine: Engine,
  channel: number,
  showPicture: (picture: Picture) => void,
) {
  const [video] = useState(tvVideo)
  const notice = useNotice()

  useEffect(() => {
    const tuneOut = tuneIn(video, channel, () => notice(PICTURE_FAILED))
    showPicture({ kind: 'video', el: video })
    return () => {
      tuneOut()
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, channel, video])

  return video
}
