// bender, the lab's sibling app, as one of the lab's sounds. Its engine runs
// here in the page's own audio graph, and it says what it does as it does it:
// each drum it strikes, the note its bass line is on, the voltage of its cells
// and each time its glitch buffer jumps back. The picture is played from that,
// so a hit that a bend adds, drops or moves shows as it sounds.

import { BAR } from '../core/signal/songscore'
import workletUrl from './bender/bender.worklet.js?url'

import type { AudioState } from '../core/signal/audiostate'
import type { Voice } from '../core/signal/songscore'
import type { Player, Report, Voice as Drum } from './bender/player'
import type { PadPoint } from './XYPad'

export type { Drum, Report }

const HOME = 'https://cmdcolin.github.io/bender/app/'

// The climb's phrase: two bars of sixteenths.
const PHRASE = 2 * BAR

// Two seconds of reports, which is longer than any speaker's delay. A hidden
// tab draws no frames to take them, so the oldest are dropped.
const MOST_WAITING = 120

const BACKBEAT: readonly Drum[] = ['snare', 'clap']
const HATS: readonly Drum[] = ['hat', 'open hat']

export interface BenderBoard {
  tune: string
  at: PadPoint
}

const load = async (audio: AudioState, hear: (report: Report) => void) => {
  const ctx = audio.context()
  const [{ createPlayer }] = await Promise.all([
    import('./bender/player.js'),
    ctx.audioWorklet.addModule(workletUrl),
  ])
  return createPlayer(ctx, hear)
}

export const benderOn = (audio: AudioState, first: BenderBoard) => {
  let board = first
  let player: Player | null = null
  let loading: Promise<Player> | null = null
  let unplug: (() => void) | null = null
  let running = false
  let waiting: Report[] = []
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
      if (!running) return
      waiting.push(report)
      if (waiting.length > MOST_WAITING) waiting.shift()
    }).catch((e: unknown) => {
      loading = null
      throw e
    })
    return loading
  }

  const stop = () => {
    running = false
    waiting = []
    early.clear()
    player?.run(false)
    unplug?.()
    unplug = null
    tell(null)
  }

  return {
    // Resolves once it plays, or once a stop has called it off.
    start: async () => {
      running = true
      player = await loaded()
      // oxlint-disable-next-line typescript/no-unnecessary-condition -- a stop while it loaded cleared it
      if (!running || unplug !== null) return
      player.load(board.tune, board.at.x, board.at.y)
      unplug = audio.playNode(player.node)
      player.run(true)
      for (const drum of early) player.strike(drum)
      early.clear()
    },
    stop,
    board: () => board,
    put: (next: BenderBoard) => {
      const other = next.tune !== board.tune
      board = next
      if (other) player?.load(next.tune, next.at.x, next.at.y)
      else player?.move(next.at.x, next.at.y)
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
      // A pattern with no kick leaves the picture to the detector.
      if (player.kicks()) audio.holdDetector()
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
