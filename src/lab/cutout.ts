import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../core/signal/constants'

import type { FromHost, Frame as Sent } from './cutoutHost'

const MIN_GAP_MS = 30

export type Frame = HTMLVideoElement | HTMLCanvasElement

type Reply = Exclude<FromHost, { ready: true } | { failed: true }>

interface Link {
  send: (frame: Sent, reply: (r: Reply) => void) => void
  lost: Set<() => void>
}

let linked: Promise<Link> | null = null
let sent = 0

// The worker that holds the segmenter. Its runtime and model come to several
// megabytes, so one worker serves every cut on the page. If it fails, every
// cut hears of it and the next cut asked for opens a new one.
function link(): Promise<Link> {
  const worker = new Worker(new URL('./cutoutWorker.ts', import.meta.url), {
    type: 'module',
  })
  const replies = new Map<number, (r: Reply) => void>()
  const lost = new Set<() => void>()
  const opening = new Promise<Link>((ready, fail) => {
    let gone = false
    const lose = () => {
      if (gone) return
      gone = true
      worker.terminate()
      linked = null
      fail(new Error('the person cutout did not load'))
      for (const hear of lost) hear()
    }
    worker.addEventListener('error', lose)
    worker.addEventListener('message', ({ data }: MessageEvent<FromHost>) => {
      if ('ready' in data)
        ready({
          send: (frame, reply) => {
            const id = ++sent
            try {
              worker.postMessage({ id, frame }, [frame])
              replies.set(id, reply)
            } catch {
              frame.close()
              reply({ id, dropped: true })
            }
          },
          lost,
        })
      else if ('failed' in data) lose()
      else {
        replies.get(data.id)?.(data)
        replies.delete(data.id)
      }
    })
  })
  return opening
}

const opened = () => (linked ??= link())

const canvas2d = (canvas: OffscreenCanvas) => {
  const g = canvas.getContext('2d')
  if (g === null) throw new Error('no 2D canvas for the person cutout')
  return g
}

// A frame to hand to the worker, null when the element has none to give yet,
// or 'refused' for a picture from another site that the page may not read.
// A VideoFrame passes the decoder's picture across without a copy.
async function grab(frame: Frame): Promise<Sent | null | 'refused'> {
  try {
    return typeof VideoFrame === 'undefined'
      ? await createImageBitmap(frame)
      : new VideoFrame(frame, { timestamp: 0 })
  } catch (e) {
    return e instanceof DOMException && e.name === 'SecurityError'
      ? 'refused'
      : null
  }
}

// Cuts the person out of one frame at a time onto `canvas`, whose alpha is the
// segmenter's confidence that a point is part of them. A keyer on its external
// key input cuts by that alpha, so the person needs no backing behind them.
// The canvas is the raster's size with the frame cropped to 4:3, the way the
// engine crops source B. The segmenter runs in a worker, one frame at a time,
// and a cut comes at most once per NTSC frame, about 30 times a second,
// because that is all the set shows, and a phone's display may run at 120 Hz.
// `cut` says whether it sent the frame, and `done` hears whether the frame
// came back cut. If the segmenter fails, `onFail` hears of it once and later
// frames are dropped.
export async function personCut(
  onFrame: (canvas: OffscreenCanvas) => void,
  onFail: () => void,
) {
  const { send, lost } = await opened()
  const canvas = new OffscreenCanvas(ACTIVE_WIDTH, ACTIVE_HEIGHT)
  const g = canvas2d(canvas)
  g.globalCompositeOperation = 'copy'
  let live = true
  let busy = false
  let ran = -Infinity
  const failed = () => {
    if (live) {
      live = false
      onFail()
    }
  }
  lost.add(failed)
  const cut = (
    frame: Frame,
    width: number,
    height: number,
    done: (taken: boolean) => void = () => {},
  ) => {
    const now = performance.now()
    if (!live || busy || width === 0 || height === 0 || now - ran < MIN_GAP_MS)
      return false
    ran = now
    busy = true
    void grab(frame).then(grabbed => {
      if (grabbed === 'refused') failed()
      else if (grabbed === null || !live) {
        grabbed?.close()
        busy = false
        done(false)
      } else
        send(grabbed, reply => {
          busy = false
          if ('bitmap' in reply) {
            if (live) {
              g.drawImage(reply.bitmap, 0, 0)
              onFrame(canvas)
            }
            reply.bitmap.close()
          }
          done('bitmap' in reply)
        })
    })
    return true
  }
  const stop = () => {
    live = false
    lost.delete(failed)
  }
  return { canvas, cut, stop }
}

export type Cutter = (
  video: HTMLVideoElement,
  onFrame: (canvas: OffscreenCanvas) => void,
  onFail: () => void,
) => Promise<() => void>

// The person in each frame of `video`, looked for on the display's frames.
// requestVideoFrameCallback would match the video's own frames, but Firefox
// fires it for a video outside the page at a fraction of the clip's rate. A
// paused video is cut once and left alone until it moves or takes a new
// source.
export const cutOutPerson: Cutter = async (video, onFrame, onFail) => {
  let live = true
  const { cut, stop } = await personCut(onFrame, () => {
    live = false
    onFail()
  })
  let pending = 0
  let at = NaN
  const reload = () => {
    at = NaN
  }
  video.addEventListener('emptied', reload)
  const missed = (taken: boolean) => {
    if (!taken) at = NaN
  }
  const frame = () => {
    const moved = !video.paused || video.currentTime !== at
    if (
      video.readyState >= 2 &&
      !video.seeking &&
      moved &&
      cut(video, video.videoWidth, video.videoHeight, missed)
    )
      at = video.currentTime
    if (live) pending = requestAnimationFrame(frame)
  }
  pending = requestAnimationFrame(frame)
  return () => {
    live = false
    stop()
    video.removeEventListener('emptied', reload)
    cancelAnimationFrame(pending)
  }
}
