// Cuts the picture on A to a record as sound, plays it through bender, and draws
// it again on a set that runs off the turntable (`beltedSet.ts`).
//
// The lathe cuts a little way ahead of the needle, so a record on its own speed
// plays the clip as it goes by and always holds the last few seconds of it. A
// hand on the record, or another speed, stops the cutting and plays what is
// there.
//
// It is a looper as well. A loop is the last few frames cut over and over all the
// way round the record, so the needle goes on as it was and has no jump to make.

import { wrap } from '../core/math'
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
// Four beats go round it, and bender's kit is set to keep time with them.
export const PER_BEAT = PER_TURN / 4
export const BPM = (60 * 48_000) / (PER_BEAT * samplesIn(formatAt(48_000)))

// The needle is further on than the room has heard, by up to a frame or so of
// speaker delay.
const AHEAD = 2

export interface VideoLoop {
  // How many frames go round, which has to go into `FRAMES`.
  frames: number
  // Plays back from the last frame and forward to it again.
  bounce: boolean
  // Lays the clip over the loop as it goes by, once more on every pass.
  layer: boolean
}

// Which frame of the last `frames` a loop shows `step` frames in.
export const loopFrame = (
  step: number,
  { frames, bounce }: Pick<VideoLoop, 'frames' | 'bounce'>,
) => {
  if (!bounce) return wrap(step, frames)
  // The last frame has just been shown, so it starts one back from there.
  const back = wrap(step + 1, frames)
  return frames - 1 - Math.min(back, frames - back)
}

type Frame = Uint8ClampedArray<ArrayBuffer>

// The difference of the two, so a layer shows wherever it is unlike what is
// under it, and layer after layer never fills up with white.
export const layered = (under: Frame, over: Frame): Frame =>
  under.map((v, i) => (i % 4 === 3 ? 255 : Math.abs(v - over[i]!)))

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
  // Goes round on the last few frames, or back to cutting the clip with null.
  loop: (to: VideoLoop | null) => void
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
  // The picture at each place on the record, how many have been cut, and the
  // last one cut, counted along the record from where it began.
  const pictures: Frame[] = []
  let cuts = 0
  // The place last cut or laid over, on the same count.
  let done = -1
  let newest = 0
  // The loop asked for, and once it has been caught, the frames it was caught
  // from with the oldest first.
  let loop: VideoLoop | null = null
  let caught: Frame[] | null = null
  // Where the hand has the record, in turns, and where bender last heard it was.
  let held: number | null = null
  let told: number | null = null
  let speed = 1
  let travel = 0

  const press = (place: number, rgba: Frame) => {
    if (pictures[place] === rgba) return
    pictures[place] = rgba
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
    cuts = 0
    caught = null
    on = true
    send()
    bender.turn(speed)
  }

  // The frame of `caught` that a loop has at a place counted along the record.
  // The loop follows on from the last frame cut.
  const inLoop = (along: number, to: VideoLoop) =>
    FRAMES - to.frames + loopFrame(along - newest - 1, to)

  const lay = (to: VideoLoop, frames: readonly Frame[]) => {
    for (let place = 0; place < FRAMES; place++)
      press(place, frames[inLoop(place, to)]!)
    send()
  }

  const cut = () => {
    if (loop !== null && caught === null && cuts >= loop.frames) {
      caught = Array.from(
        { length: FRAMES },
        (_, i) => pictures[wrap(newest + 1 + i, FRAMES)]!,
      )
      lay(loop, caught)
    }
    if (held !== null || speed !== 1 || (caught !== null && !loop?.layer))
      return
    const along = Math.floor(travel / frame) + AHEAD
    if (along === done) return
    const rgba = reader.now()
    if (rgba === null) return
    done = along
    if (loop !== null && caught !== null) {
      const at = inLoop(along, loop)
      caught[at] = layered(caught[at]!, rgba)
      lay(loop, caught)
      return
    }
    newest = along
    cuts++
    press(wrap(along, FRAMES), rgba)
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
    loop: to => {
      loop = to
      if (to === null) caught = null
      else if (caught !== null) lay(to, caught)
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
