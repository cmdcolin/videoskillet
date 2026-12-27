// Plays the picture on A as a sound through bender, and puts what comes out back
// on the set as a picture (`soundPicture.ts`).
//
// The clip, the still or the camera goes on as it was. Its pixels go to bender
// as a loop of sound, with a new loop for each new frame. bender hands the sound
// back as the room hears it, and the set shows what the sound draws.
//
// Or one frame goes in on a tape loop, finer and slower, and what comes out is
// recorded over it, so every lap has been through the pedals once more.
//
// Or nothing goes in. A camera points at the set, and what it sees is the next
// frame of the sound.

import { createReader } from './pictureReader'
import {
  createReceiver,
  fedAt,
  formatAt,
  samplesIn,
  stillAt,
  writeSound,
} from './soundPicture'
import { show } from './useLabEngine'
import { pictureOnSet } from './watch'

import type { Engine } from '../core/gpu/pipeline'
import type { Bender } from './bender'
import type { Report } from './report'
import type { Format } from './soundPicture'
import type { Picture } from './useLabEngine'

// A little under a thirtieth of a second, so a clip at 30 frames a second sends
// every one and a faster clip sends as many.
const SEND_EVERY_MS = 30

// bender is silent until the picture goes in, so the first sample over this is
// the top of the first frame.
const SOUND = 0.02

export interface PlayerEvents {
  report: Report
  // The browser keeps the pixels of the picture on A from the page.
  onRefused: () => void
  // The left side of the sound as the room hears it, a piece at a time, and how
  // it is laid out.
  onSound?: (l: Float32Array, format: Format) => void
  // Puts one frame on a tape loop, and hears of each lap with what the set
  // shows as it ends.
  onLap?: (image: ImageData) => void
  // Builds a camera to point at the set.
  camera?: (format: Format) => Camera
}

// Is handed what the set shows as each lap ends, and gives the next frame.
// `picture` reads the picture on A, for a camera that mixes some of it in, and
// gives null while there is none to read.
export type Camera = (
  set: Uint8Array,
  picture: () => Uint8ClampedArray | null,
) => Uint8ClampedArray

export interface PicturePlayer {
  // Puts a new frame on the loop: the picture on A as it stands, or one that
  // `onLap` handed over. With a camera, the set goes black and starts again.
  take: (image?: ImageData) => void
  // Puts the picture itself back on A.
  stop: () => void
}

// Runs until it is stopped. bender has to be playing.
export function playPicture(
  engine: Engine,
  bender: Bender,
  events: PlayerEvents,
): PicturePlayer {
  const { report, onRefused, onSound, onLap } = events
  const audio = engine.audioState
  const looping = onLap !== undefined
  const scan =
    events.camera !== undefined ? fedAt : looping ? stillAt : formatAt
  const format = scan(audio.context().sampleRate)
  const { wide, high } = format
  const frame = samplesIn(format)
  const camera = events.camera?.(format)
  let receiver = createReceiver(format)
  const reader = createReader(format, onRefused)
  let playing: Picture | null = null
  // Whether the camera is running.
  let fed = false
  let time = -1
  let sentAt = -Infinity
  // Whether the sound has reached the set, which it takes over then.
  let drawing = false
  // Samples heard of the lap going round.
  let heard = 0

  const putBack = () => {
    if (!drawing) return
    drawing = false
    if (engine.stopFault === null) show(engine, pictureOnSet(), report)
  }

  const isNew = (picture: Picture) =>
    picture !== playing ||
    (!looping &&
      picture.kind === 'video' &&
      picture.el.currentTime !== time &&
      performance.now() - sentAt >= SEND_EVERY_MS)

  // Puts a frame on the loop from the place the last one had reached.
  const feed = (rgba: Uint8ClampedArray) =>
    bender.film(frame, (l, r) => writeSound(format, rgba, l, r), looping)

  const film = (rgba: Uint8ClampedArray) => {
    heard = 0
    feed(rgba)
  }

  const startCamera = () => {
    if (fed) return
    fed = true
    film(new Uint8ClampedArray(wide * high * 4))
  }

  const send = () => {
    const picture = reader.onA()
    if (picture === null || !isNew(picture)) return
    const rgba = reader.read(picture)
    if (rgba === null) {
      playing = null
      bender.noFilm()
      putBack()
      return
    }
    playing = picture
    sentAt = performance.now()
    if (picture.kind === 'video') time = picture.el.currentTime
    // The first lines of sound draw over the picture as it went in.
    if (!drawing) {
      receiver = createReceiver(format)
      receiver.rgba.set(rgba)
    }
    film(rgba)
  }

  const deafen = bender.listen((l, r) => {
    if (playing === null && !fed) return
    const from = drawing ? 0 : l.findIndex(v => Math.abs(v) > SOUND)
    if (from < 0) return
    drawing = true
    receiver.take(l.subarray(from), r.subarray(from))
    onSound?.(l.subarray(from), format)
    heard += l.length - from
    if (heard >= frame) {
      heard -= frame
      onLap?.(new ImageData(new Uint8ClampedArray(receiver.rgba), wide, high))
      if (camera !== undefined) feed(camera(receiver.rgba, reader.now))
    }
  })

  const offFrame = audio.onFrame(() => {
    if (camera === undefined) send()
    else startCamera()
    // On every frame, because a picture picked meanwhile goes on A as well.
    if (drawing) engine.setImagePixels(receiver.rgba, wide, high)
  })

  return {
    take: image => {
      if (camera !== undefined) {
        receiver.rgba.fill(0)
        fed = false
      } else if (image === undefined) playing = null
      else if (playing !== null) film(image.data)
    },
    stop: () => {
      offFrame()
      deafen()
      bender.noFilm()
      putBack()
    },
  }
}
