// Cuts the picture on A to a record as sound, plays it through bender, and draws
// it again on a set that runs off the turntable (`beltedSet.ts`).
//
// The lathe cuts a little way ahead of the needle, so a record on its own speed
// plays the clip as it goes by and always holds the last few seconds of it. A
// hand on the record, or another speed, stops the cutting and plays what is
// there.

import { createBeltedSet } from './beltedSet'
import { createReader } from './pictureReader'
import { formatAt, samplesIn, writeSound } from './soundPicture'
import { show } from './useLabEngine'
import { pictureOnSet } from './watch'

import type { Engine } from '../core/gpu/pipeline'
import type { Bender } from './bender'
import type { PicturePlayer, PlayerEvents } from './picturePlayer'

// Frames round the record, and times round it. At this many the record turns
// about 37 times a minute.
export const PER_TURN = 12
export const TURNS = 3
export const FRAMES = PER_TURN * TURNS

// The needle is further on than the room has heard, by up to a frame or so of
// speaker delay.
const AHEAD = 2

export interface RecordEvents extends Pick<
  PlayerEvents,
  'report' | 'onRefused' | 'onSound'
> {
  // A frame has gone on the record, at one of its `FRAMES` places.
  onCut: (place: number, image: ImageData) => void
  // How many times the record has gone round, less those it has gone back.
  onTurn: (turns: number) => void
}

export interface RecordPlayer extends PicturePlayer {
  // The motor's speed: 1 as it was cut, under 0 backwards.
  turn: (speed: number) => void
  // Drags the record `by` turns from where the hand went on, or lets go.
  hand: (by: number | null) => void
  cut: (on: boolean) => void
  tighten: (hz: number) => void
}

// Runs until it is stopped. bender has to be playing.
export function playRecord(
  engine: Engine,
  bender: Bender,
  { report, onRefused, onSound, onCut, onTurn }: RecordEvents,
): RecordPlayer {
  const audio = engine.audioState
  const { sampleRate } = audio.context()
  const format = formatAt(sampleRate)
  const { wide, high } = format
  const frame = samplesIn(format)
  const length = frame * FRAMES
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  const reader = createReader(format, onRefused)
  const set = createBeltedSet(format, sampleRate)
  let on = false
  let drawing = false
  let cutting = true
  // Where the hand has the record, in turns, and where bender last heard it was.
  let held: number | null = null
  let told: number | null = null
  let speed = 1
  let travel = 0
  let last = -1

  const press = (place: number, rgba: Uint8ClampedArray<ArrayBuffer>) => {
    const from = place * frame
    writeSound(
      format,
      rgba,
      left.subarray(from, from + frame),
      right.subarray(from, from + frame),
    )
    onCut(place, new ImageData(rgba, wide, high))
  }
  const send = () =>
    bender.film(length, (l, r) => {
      l.set(left)
      r.set(right)
    })

  // The first frame goes all the way round, so there is a picture to scratch
  // from the start.
  const start = () => {
    const rgba = reader.now()
    if (rgba === null) return
    for (let place = 0; place < FRAMES; place++) press(place, rgba)
    set.rgba.set(rgba)
    on = true
    send()
    bender.turn(speed)
  }

  const cut = () => {
    if (!cutting || held !== null || speed !== 1) return
    const place = (Math.max(Math.floor(travel / frame), 0) + AHEAD) % FRAMES
    if (place === last) return
    const rgba = reader.now()
    if (rgba === null) return
    last = place
    press(place, rgba)
    send()
  }

  const deafen = bender.listen((l, r, along) => {
    const now = along.at(-1)!
    if (!on || (!drawing && now === 0)) return
    drawing = true
    travel = now
    set.take(l, r, along)
    onSound?.(l, format)
    onTurn(travel / (frame * PER_TURN))
  })

  const tell = () => {
    if (held === told) return
    told = held
    bender.hand(held === null ? null : held * frame * PER_TURN)
  }

  const offFrame = audio.onFrame(() => {
    // Once a frame, because a mouse can move many times in one and bender paces
    // the record by the time between two reports.
    tell()
    if (on) cut()
    else start()
    if (drawing) engine.setImagePixels(set.rgba, wide, high)
  })

  return {
    // The lathe goes over the whole record with the picture as it stands.
    take: () => {
      on = false
    },
    turn: to => {
      speed = to
      bender.turn(to)
    },
    hand: by => {
      const changed = (by === null) !== (held === null)
      held = by
      if (changed) tell()
    },
    cut: to => {
      cutting = to
    },
    tighten: set.tighten,
    stop: () => {
      offFrame()
      deafen()
      bender.noFilm()
      if (drawing && engine.stopFault === null)
        show(engine, pictureOnSet(), report)
    },
  }
}
