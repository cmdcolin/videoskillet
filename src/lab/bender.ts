// bender, the lab's sibling app, as one of the lab's sounds. Its engine runs
// here in the page's own audio graph, and it says what it does as it does it:
// each drum it strikes, the note its bass line is on, the voltage of its cells
// and each time its glitch buffer jumps back. The picture is played from that,
// so a hit that a bend adds, drops or moves shows as it sounds.
//
// A page can also play a loop of its own, the film, through bender's effects and
// listen to what comes out.

import { BAR } from '../core/signal/songscore'
import workletUrl from './bender/bender.worklet.js?url'

import type { AudioState } from '../core/signal/audiostate'
import type { Voice } from '../core/signal/songscore'
import type { Hearing, Player, Report, Voice as Drum } from './bender/player'
import type { PadAxis, PadPoint } from './XYPad'

export type { Drum, Report }

const HOME = 'https://cmdcolin.github.io/bender/app/'

// The climb's phrase: two bars of sixteenths.
const PHRASE = 2 * BAR

// Two seconds of reports, which is longer than any speaker's delay. A hidden
// tab draws no frames to take them, so the oldest are dropped. The sound comes
// in fewer and longer pieces, so as many of those last a little longer.
const MOST_WAITING = 120

// The loudness glides to a new level, because a step in it clicks.
const LOUDNESS_GLIDE = 0.02

const BACKBEAT: readonly Drum[] = ['snare', 'clap']
const HATS: readonly Drum[] = ['hat', 'open hat']

// One way across a pad that turns bender's settings, several at once, from 0 to
// 1. The key only satisfies the pad, which reads no control.
export const benderAxis = (low: string, high: string): PadAxis => ({
  key: 'chromaGain',
  low,
  high,
  min: 0,
  max: 1,
  step: 0.01,
})

export type Settings = Readonly<Record<string, number>>

// One of bender's tunes with its pad at a point, or settings on a board with no
// tune, for a page that puts a sound of its own through them.
export type BenderBoard = { tune: string; at: PadPoint } | { patch: Settings }

type FillSound = (l: Float32Array, r: Float32Array) => void

const load = async (audio: AudioState, hear: (report: Report) => void) => {
  const ctx = audio.context()
  const [{ createPlayer }] = await Promise.all([
    import('./bender/player.js'),
    ctx.audioWorklet.addModule(workletUrl),
  ])
  const player = createPlayer(ctx, hear)
  const volume = ctx.createGain()
  player.node.connect(volume)
  return { player, volume }
}

type Rig = Awaited<ReturnType<typeof load>>

export const benderOn = (audio: AudioState, first: BenderBoard) => {
  let board = first
  let loudness = 1
  let player: Player | null = null
  let volume: GainNode | null = null
  let loading: Promise<Rig> | null = null
  let unplug: (() => void) | null = null
  let running = false
  let filming = false
  let waiting: Report[] = []
  // What a page listening has yet to hear, with the time of the report before
  // each piece.
  let ear: Hearing | null = null
  let deafen: (() => void) | null = null
  let sound: { at: number; piece: Parameters<Hearing> }[] = []
  let reported = 0
  // Drums struck by hand while the sound loads, which it plays as it begins.
  const early = new Set<Drum>()
  let now: Report | null = null
  const heard = new Set<(report: Report | null) => void>()
  const tell = (report: Report | null) => {
    now = report
    for (const hear of heard) hear(report)
  }

  const loaded = () => {
    loading ??= load(audio, report => {
      reported = report.at
      if (!running) return
      waiting.push(report)
      if (waiting.length > MOST_WAITING) waiting.shift()
    }).catch((e: unknown) => {
      loading = null
      throw e
    })
    return loading
  }

  // Puts the board on the player. A tune that is on already only has its pad
  // moved, so its echoes ring on.
  const lay = (was: BenderBoard | null) => {
    if ('patch' in board) player?.put(board.patch)
    else if (was !== null && 'tune' in was && was.tune === board.tune)
      player?.move(board.at.x, board.at.y)
    else player?.load(board.tune, board.at.x, board.at.y)
  }

  // Listens while a page has asked to and bender is up, and at no other time.
  const listen = () => {
    deafen?.()
    deafen = null
    sound = []
    if (ear === null || unplug === null || player === null) return
    deafen = player.listen((...piece) => {
      sound.push({ at: reported, piece })
      if (sound.length > MOST_WAITING) sound.shift()
    })
  }

  const noFilm = () => {
    if (filming) player?.noFilm()
    filming = false
  }

  const stop = () => {
    running = false
    waiting = []
    early.clear()
    noFilm()
    player?.run(false)
    unplug?.()
    unplug = null
    listen()
    tell(null)
  }

  return {
    // Resolves once it plays, or once a stop has called it off.
    start: async () => {
      running = true
      const rig = await loaded()
      player = rig.player
      volume = rig.volume
      // oxlint-disable-next-line typescript/no-unnecessary-condition -- a stop while it loaded cleared it
      if (!running || unplug !== null) return
      lay(null)
      volume.gain.value = loudness
      unplug = audio.playNode(volume)
      player.run(true)
      for (const drum of early) player.strike(drum)
      early.clear()
      listen()
    },
    stop,
    board: () => board,
    put: (next: BenderBoard) => {
      const was = board
      board = next
      lay(was)
    },
    // How loud the room hears bender, from 0 to 1. `listen` hands over the sound
    // from ahead of this.
    setLoudness: (level: number) => {
      loudness = level
      volume?.gain.setTargetAtTime(
        level,
        volume.context.currentTime,
        LOUDNESS_GLIDE,
      )
    },
    // Plays a stereo loop of `length` samples through the board, until the sound
    // stops. `fill` writes both sides of it. A loop the length of the last one
    // carries on from the place that one had reached. A printed one has what
    // comes out of the board recorded back onto it, lap after lap.
    film: (length: number, fill: FillSound, print = false) => {
      if (unplug === null) return
      filming = true
      player?.film(length, fill, print)
    },
    noFilm,
    // Turns that loop as a record turns, at 1 as it was recorded and under 0
    // backwards, until it is taken off.
    turn: (speed: number) => player?.turn(speed),
    // Drags it by hand to `by` samples past where the hand went on, or lets go
    // with null.
    hand: (by: number | null) => player?.hand(by),
    // Calls `take` with what comes out of the board as the room hears it, a
    // piece at a time and in order, with how far the loop had gone at even steps
    // through the piece, and hands back the way to stop.
    listen: (take: Hearing) => {
      ear = take
      listen()
      return () => {
        if (ear !== take) return
        ear = null
        listen()
      }
    },
    strike: (drum: Drum) => {
      if (unplug !== null) player?.strike(drum)
      else if (running) early.add(drum)
    },
    hold: (name: string) => player?.hold(name) ?? (() => {}),
    now: () => now,
    link: () => (player === null ? HOME : `${HOME}#${player.hash()}`),
    // Calls `hear` with each report as the room hears what it tells of, and
    // with null when the sound stops.
    onReport: (hear: (report: Report | null) => void) => {
      heard.add(hear)
      return () => {
        heard.delete(hear)
      }
    },
    // Plays the picture from the reports the room has now heard. Called at the
    // top of each frame the engine draws.
    follow: (hear: (voice: Voice) => void) => {
      const upTo = audio.nodeTime()
      if (player === null || upTo === null) return
      // A tune with no kick in its pattern leaves the picture to the detector.
      // A page's own sound has no beat for the detector to find.
      if ('patch' in board || player.kicks()) audio.holdDetector()
      while (sound[0] !== undefined && sound[0].at <= upTo) {
        ear?.(...sound.shift()!.piece)
      }
      while (waiting[0] !== undefined && waiting[0].at <= upTo) {
        const report = waiting.shift()!
        const bar = Math.floor(report.steps / BAR)
        const before = now === null ? bar : Math.floor(now.steps / BAR)
        if (bar !== before) {
          hear('bar')
          if (bar % (PHRASE / BAR) === 0) hear('phrase')
        }
        if (report.hits.includes('kick')) {
          audio.strike()
          hear('kick')
        }
        if (BACKBEAT.some(drum => report.hits.includes(drum))) hear('backbeat')
        if (HATS.some(drum => report.hits.includes(drum))) hear('hat')
        if (report.note !== null) audio.note = report.note
        audio.phrase = (report.steps % PHRASE) / PHRASE
        tell(report)
      }
    },
  }
}

export type Bender = ReturnType<typeof benderOn>
