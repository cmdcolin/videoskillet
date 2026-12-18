import { useEffect, useRef, useState } from 'react'

import { PICTURE_FAILED, useNotice } from './notice'
import { useOnScreen } from './onScreen'
import guide from './tvGuide.json'

import type { Engine } from '../core/gpu/pipeline'
import type { Cutter } from './cutout'
import type { Picture } from './useLabEngine'

const AV1 =
  document
    .createElement('video')
    .canPlayType('video/mp4; codecs="av01.0.04M.08, mp4a.40.2"') !== ''

export const SUFFIX = AV1 ? '.av1.mp4' : '.h264.mp4'

const CUTS: ReadonlyMap<number, readonly string[]> = new Map(
  guide.channels.map(c => [
    c.number,
    c.cuts.map(cut => `${cut.base}${SUFFIX}`),
  ]),
)

export const ROOM = { dry: 1, reverb: 0 }

function tvVideo() {
  const el = document.createElement('video')
  el.crossOrigin = 'anonymous'
  el.muted = true
  el.loop = true
  el.playsInline = true
  return el
}

// Starts past the title cards that open some of the films.
const startOf = (video: HTMLVideoElement) =>
  video.duration * (0.2 + Math.random() * 0.6)

const playFromMiddle = (video: HTMLVideoElement) => {
  video.currentTime = startOf(video)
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

const cutOn = (channel: number, take: number) => {
  const cuts = CUTS.get(channel) ?? []
  return cuts[take % cuts.length]
}

const tuneIn = (
  video: HTMLVideoElement,
  channel: number,
  take: number,
  failed: () => void,
) => {
  const cut = cutOn(channel, take)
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

type Feed = HTMLVideoElement | OffscreenCanvas | ImageBitmap

// Deck B has one input, and the experiments running in the lab take turns at
// it. The one that put its picture there last holds it, and one coming back on
// screen puts its own picture back. An experiment behind the screen keeps
// feeding the input while it holds it, and lets it go when it is taken out.
let holder: object | null = null

const feed = (engine: Engine, picture: Feed | null) => {
  if (picture === null) return
  if (picture instanceof HTMLVideoElement) engine.setVideoSourceB(picture)
  else engine.setImageSourceB(picture)
  engine.setSourceBEnabled(true)
}

function makeDeck(engine: Engine) {
  const token = {}
  let shown: Feed | null = null
  const put = (picture: Feed | null) => {
    shown = picture
    if (holder === token) feed(engine, picture)
  }
  return {
    put,
    take: (picture: Feed | null) => {
      holder = token
      put(picture)
    },
    retake: () => {
      if (shown === null) return
      holder = token
      feed(engine, shown)
    },
    release: () => {
      if (holder !== token) return
      holder = null
      engine.setSourceBEnabled(false)
      engine.setVideoSourceB(null)
    },
  }
}

function useDeckB(engine: Engine) {
  const [deck] = useState(() => makeDeck(engine))
  const onScreen = useOnScreen()
  useEffect(() => {
    if (onScreen) deck.retake()
  }, [onScreen, deck])
  return deck
}

// A second picture on the engine's B input, for stories that mix two sources.
export function useSecondPicture(
  engine: Engine,
  channel: number,
  take: number,
) {
  const [video] = useState(tvVideo)
  const notice = useNotice()
  const deck = useDeckB(engine)

  useEffect(() => {
    const tuneOut = tuneIn(video, channel, take, () => notice(PICTURE_FAILED))
    const patchIn = () => deck.take(video)
    video.addEventListener('loadeddata', patchIn, { once: true })
    return () => {
      video.removeEventListener('loadeddata', patchIn)
      deck.release()
      tuneOut()
    }
  }, [engine, channel, take, video, notice, deck])
}

// The reader's own picture on the engine's B input.
export function usePictureOnB(engine: Engine, picture: Picture) {
  const deck = useDeckB(engine)
  useEffect(() => {
    deck.take(picture.kind === 'video' ? picture.el : picture.bitmap)
    return () => deck.release()
  }, [engine, picture, deck])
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
  const deck = useDeckB(engine)

  useEffect(() => {
    const failed = () => notice(PICTURE_FAILED)
    video.addEventListener('error', failed)
    playFrom(video, from)
    deck.take(video)
    return () => {
      video.removeEventListener('error', failed)
      deck.release()
      unload(video)
    }
  }, [engine, from, video, notice, deck])

  useEffect(() => {
    let live = true
    let stop = () => {}
    const whole = () => {
      if (live) deck.put(video)
    }
    if (cutter !== null)
      void cutter(
        video,
        canvas => {
          if (live) deck.put(canvas)
        },
        whole,
      ).then(halt => {
        if (live) stop = halt
        else halt()
      }, whole)
    return () => {
      live = false
      stop()
      deck.put(video)
    }
  }, [engine, video, cutter, deck])

  return video
}

// Loads a cut and parks it, paused, at the place it will play from.
const warmUp = (channel: number, take: number) => {
  const video = tvVideo()
  const cut = cutOn(channel, take)
  video.preload = 'auto'
  video.addEventListener(
    'loadedmetadata',
    () => {
      video.currentTime = startOf(video)
    },
    { once: true },
  )
  if (cut !== undefined) video.src = cut
  return video
}

interface Warm {
  channel: number
  take: number
  video: HTMLVideoElement
}

// Plays a station's clip on the set. The clip before it stays on the set until
// this one can play, and then the clip after it is loaded, so asking for the
// next clip rarely waits. Returns the clip that is on the set.
export function useBroadcast(
  channel: number,
  take: number,
  showPicture: (picture: Picture) => void,
) {
  const onAir = useRef<HTMLVideoElement | null>(null)
  const spare = useRef<Warm | null>(null)
  const [shown, setShown] = useState<{ channel: number; take: number } | null>(
    null,
  )
  const notice = useNotice()

  useEffect(() => {
    const warm = spare.current
    spare.current = null
    const warmed = warm?.channel === channel && warm.take === take
    if (warm !== null && !warmed) unload(warm.video)
    const video = warmed ? warm.video : warmUp(channel, take)

    const failed = () => notice(PICTURE_FAILED)
    const air = () => {
      const before = onAir.current
      onAir.current = video
      void video.play().catch(() => {})
      showPicture({ kind: 'video', el: video })
      setShown({ channel, take })
      if (before !== null) unload(before)
      spare.current = {
        channel,
        take: take + 1,
        video: warmUp(channel, take + 1),
      }
    }
    video.addEventListener('error', failed)
    if (video.error !== null) failed()
    else if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) air()
    else video.addEventListener('canplay', air, { once: true })
    return () => {
      video.removeEventListener('error', failed)
      video.removeEventListener('canplay', air)
      if (onAir.current !== video) unload(video)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [channel, take])

  useEffect(
    () => () => {
      if (onAir.current !== null) unload(onAir.current)
      if (spare.current !== null) unload(spare.current.video)
      onAir.current = null
      spare.current = null
    },
    [],
  )

  return shown
}
