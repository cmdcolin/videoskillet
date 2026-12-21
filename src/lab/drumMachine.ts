import {
  createContext,
  createElement,
  use,
  useEffect,
  useRef,
  useState,
} from 'react'

import { ROOM } from './broadcast'
import { slugCodec } from './hashParams'
import { useNotice } from './notice'
import {
  ACID_TOP,
  BAR,
  BREAKBEAT_SCORE,
  FAST_SCORE,
  SONG_SCORE,
  TECHNO_SCORE,
} from './scores'
import { FIRST_PATTERN, patternCodec, stepsScore, withStep } from './steps'
import {
  bassHit,
  breakbeatLoop,
  fastTechnoLoop,
  songLoop,
  stepsLoop,
  technoLoop,
} from './techno'
import { useHashState } from './useHashState'

import type { Engine } from '../core/gpu/pipeline'
import type { Score } from './scores'
import type { ComponentType } from 'react'

export const TRACKS = [
  { name: 'Techno', make: technoLoop, score: TECHNO_SCORE },
  { name: 'Breakbeat', make: breakbeatLoop, score: BREAKBEAT_SCORE },
  { name: 'Fast techno', make: fastTechnoLoop, score: FAST_SCORE },
  { name: 'Song', make: songLoop, score: SONG_SCORE },
] as const

// The bar beat falls on each bar's downbeat, and the phrase beat on the
// downbeat that starts each two bars.
export type Voice = 'kick' | 'backbeat' | 'hat' | 'bar' | 'phrase'

// The climb's phrase: two bars of sixteenths.
const PHRASE_STEPS = 32
// The most steps one look at the loop plays, so a tab that was hidden for a
// while comes back on the beat and leaves the steps it missed unplayed.
const MOST_STEPS = 4

// After the lab's loops comes the step sequencer's loop, which the reader
// writes. Then come the reader's own sounds: a file they pick, which plays
// through the speakers and loops like the loops do, and a microphone, which
// the engine analyses and keeps off the speakers.
export const FAST = 2
export const SONG = 3
export const STEPS = TRACKS.length
export const STEPS_NAME = 'Steps'
export const OWN = STEPS + 1
export const MIC = OWN + 1

// Only the kind of sound goes in the address bar, with the sequencer's
// pattern. A picked file stays on the reader's machine, so a link to it says
// "own" and asks for a file again.
const SOUND = slugCodec([
  'techno',
  'breakbeat',
  'fast',
  'song',
  'steps',
  'own',
  'mic',
])

const FILE_FAILED = 'That file has no sound this browser can play.'
const MIC_FAILED =
  'The microphone did not open. Allow this page to use a microphone and pick Microphone again.'
const SHARE_SILENT =
  'That share carried no sound. Share a tab and tick "Also share tab audio".'
const MIC_KEY = 'videoskillet-lab-mic'

// A tab's sound comes through a screen share, which Chrome and Edge offer on a
// desktop. Firefox and Safari share pictures without sound, so there the
// machine's output reaches the page as a loopback input picked under Mic.
export const CAN_SHARE_SOUND =
  typeof navigator !== 'undefined' &&
  'mediaDevices' in navigator &&
  typeof navigator.mediaDevices.getDisplayMedia === 'function' &&
  navigator.userAgent.includes('Chrome/') &&
  !/Mobi|Android/.test(navigator.userAgent)

export interface Input {
  id: string
  label: string
}

const savedMic = () => {
  try {
    return localStorage.getItem(MIC_KEY)
  } catch {
    return null
  }
}

const speaker = () => {
  const el = new Audio()
  el.preload = 'auto'
  return el
}

const setLoop = (el: HTMLAudioElement) => {
  el.loop = true
}

const setSource = (el: HTMLAudioElement, url: string) => {
  el.src = url
}

const rewind = (el: HTMLAudioElement) => {
  el.currentTime = 0
}

export function useDrumMachine(engine: Engine, level: number) {
  const warn = useNotice()
  const [tracks] = useState(() => TRACKS.map(speaker))
  const [own] = useState(speaker)
  const [hit] = useState(speaker)
  // The sequencer's loop plays from one of two elements. An edited pattern
  // is rendered into the other, which starts at the same place in the loop
  // as the first stops, so an edit is heard without a gap.
  const [decks] = useState(() => [speaker(), speaker()] as const)
  const deck = useRef(0)
  const rendered = useRef(0)
  const [stepsReady, setStepsReady] = useState(false)
  const [pattern, setPattern] = useHashState(
    'beat',
    patternCodec,
    FIRST_PATTERN,
  )
  const scoreNow = useRef<Score>(stepsScore(pattern))
  const stepNow = useRef<number | null>(null)
  const barNow = useRef<{ at: number; of: number } | null>(null)
  const [playing, setPlaying] = useState<number | null>(null)
  const [chosen, setChosen] = useHashState('sound', SOUND, 0)
  const [ownName, setOwnName] = useState('')
  // A song a script hands over with its score plays from that score, as the
  // lab's loops do. A file the reader picks has none.
  const [ownScore, setOwnScore] = useState<Score | null>(null)
  const [started, setStarted] = useState(false)
  const [inputs, setInputs] = useState<readonly Input[]>([])
  const [micId, setMicId] = useState('')
  const [sharing, setSharing] = useState(false)
  const [ready, setReady] = useState(false)
  const [wired, setWired] = useState(false)
  const hitWaiting = useRef(false)
  const micOn = useRef(false)
  const heard = useRef(new Set<(voice: Voice) => void>())
  const playingNow = useRef(playing)
  useEffect(() => {
    playingNow.current = playing
  }, [playing])
  const elOf = (i: number) =>
    i === STEPS ? decks[deck.current]! : i === OWN ? own : tracks[i]!
  const readyFor = (i: number) => (i === STEPS ? stepsReady : ready)

  // A loop of the lab's own, or a song with a score, is played from its
  // score: each frame reads how far the sound has played, strikes the
  // engine's onset envelope on every kick step it has reached, sets the note
  // pins to each note as it starts, and tells the climb where the phrase is.
  // A file with no score or a microphone has none, so the engine's detector
  // listens for those.
  useEffect(() => {
    if (playing === null || playing === MIC) return undefined
    if (playing === OWN && ownScore === null) return undefined
    const scoreOf = () =>
      playing === STEPS
        ? scoreNow.current
        : playing === OWN
          ? ownScore!
          : TRACKS[playing]!.score
    let last = -1
    let frame = requestAnimationFrame(function look() {
      frame = requestAnimationFrame(look)
      const el = elOf(playing)
      const score = scoreOf()
      if (el.paused) return
      const at = (el.currentTime - (score.start ?? 0)) / score.stepSeconds
      if (at < 0) return
      const step = Math.floor(at) % score.steps
      stepNow.current = step
      barNow.current = { at: Math.floor(step / BAR), of: score.steps / BAR }
      engine.audioState.phrase = (at % PHRASE_STEPS) / PHRASE_STEPS
      if (step === last) return
      const behind = (step - last + score.steps) % score.steps
      const from = last < 0 || behind > MOST_STEPS ? step : last + 1
      for (let n = from; ; n++) {
        const s = n % score.steps
        if (last >= 0 && s % BAR === 0)
          heard.current.forEach(hear => hear('bar'))
        if (last >= 0 && s % PHRASE_STEPS === 0)
          heard.current.forEach(hear => hear('phrase'))
        if (score.kick.includes(s)) {
          engine.audioState.strike()
          heard.current.forEach(hear => hear('kick'))
        }
        if (score.backbeat.includes(s))
          heard.current.forEach(hear => hear('backbeat'))
        if (score.hat.includes(s)) heard.current.forEach(hear => hear('hat'))
        const note = score.notes[s]
        if (note !== null && note !== undefined)
          engine.audioState.note = (note / ACID_TOP) * 2 - 1
        if (s === step) break
      }
      last = step
    })
    return () => {
      cancelAnimationFrame(frame)
      engine.audioState.phrase = null
      engine.audioState.note = null
      stepNow.current = null
      barNow.current = null
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, playing, tracks, ownScore])

  // Each pattern is rendered once. While the sequencer plays, the new loop
  // takes over on the other deck from the place the old one had reached; the
  // two loops are the same length, so the beat carries on. Only the latest
  // render takes over, so a run of quick edits lands on the last.
  useEffect(() => {
    const turn = ++rendered.current
    const score = stepsScore(pattern)
    void stepsLoop(pattern).then(url => {
      if (turn !== rendered.current) {
        URL.revokeObjectURL(url)
        return
      }
      const was = decks[deck.current]!
      if (playingNow.current !== STEPS || was.paused) {
        URL.revokeObjectURL(was.src)
        setSource(was, url)
        scoreNow.current = score
        setStepsReady(true)
        return
      }
      const next = decks[1 - deck.current]!
      URL.revokeObjectURL(next.src)
      setSource(next, url)
      next.addEventListener(
        'canplay',
        () => {
          if (turn !== rendered.current || was.paused) return
          next.currentTime = was.currentTime
          void next.play().then(
            () => {
              was.pause()
              deck.current = 1 - deck.current
              scoreNow.current = score
            },
            () => {},
          )
        },
        { once: true },
      )
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [pattern])

  useEffect(() => {
    let live = true
    for (const el of [...tracks, ...decks, own]) setLoop(el)
    void Promise.all([...TRACKS.map(t => t.make()), bassHit()]).then(urls => {
      const els = [...tracks, hit]
      urls.forEach((url, i) => {
        if (live) setSource(els[i]!, url)
        else URL.revokeObjectURL(url)
      })
      if (live) setReady(true)
    })
    return () => {
      live = false
      for (const el of [...tracks, ...decks, own, hit]) {
        el.pause()
        URL.revokeObjectURL(el.src)
        engine.audioState.releaseMedia(el)
      }
      if (micOn.current) engine.audioState.disconnect()
      engine.audioState.routeMedia([], ROOM)
      engine.audioState.setVolume(1)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [tracks, own, hit])

  useEffect(() => {
    engine.audioState.setVolume(level)
  }, [engine, level])

  useEffect(() => {
    if (playing !== null && playing < OWN && readyFor(playing)) {
      const el = elOf(playing)
      if (el.paused) void el.play().catch(() => {})
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [ready, stepsReady, playing, tracks])

  useEffect(() => {
    if (ready && hitWaiting.current) {
      hitWaiting.current = false
      void hit.play().catch(() => {})
    }
  }, [ready, hit])

  const wire = () => {
    engine.audioState.routeMedia([...tracks, ...decks, own, hit], ROOM)
    setWired(true)
  }

  const micOff = () => {
    if (micOn.current) {
      micOn.current = false
      engine.audioState.disconnect()
    }
  }

  // Everything that was sounding stops before the next sound starts, so one
  // source at a time drives the picture.
  const quiet = () => {
    for (const el of [...tracks, ...decks, own]) el.pause()
    micOff()
  }

  const play = (i: number) => {
    wire()
    setStarted(true)
    setChosen(i)
    quiet()
    const el = elOf(i)
    if (i < OWN) rewind(el)
    setPlaying(i)
    if (i === STEPS && !stepsReady) return
    void el.play().catch((e: unknown) => {
      if (
        i === OWN &&
        e instanceof DOMException &&
        e.name === 'NotSupportedError'
      ) {
        setPlaying(p => (p === OWN ? null : p))
        setOwnName('')
        warn(FILE_FAILED)
      }
    })
  }

  // Device names are readable only once the page holds a microphone, so the
  // list is read after each input opens.
  const readInputs = () =>
    Promise.resolve()
      .then(() => navigator.mediaDevices.enumerateDevices())
      .then(all =>
        setInputs(
          all
            .filter(d => d.kind === 'audioinput' && d.deviceId !== '')
            .map((d, i) => ({
              id: d.deviceId,
              label: d.label || `Input ${i + 1}`,
            })),
        ),
      )
      .catch(() => {})

  const lost = () => {
    micOn.current = false
    setSharing(false)
    setPlaying(p => (p === MIC ? null : p))
  }

  const begin = () => {
    wire()
    setStarted(true)
    setChosen(MIC)
    quiet()
    setPlaying(MIC)
    micOn.current = true
  }

  const listen = (deviceId: string | null = savedMic()) => {
    begin()
    setSharing(false)
    engine.audioState.enableMic(deviceId, lost).then(
      device => {
        if (device === null) micOn.current = false
        else {
          setMicId(device)
          void readInputs()
        }
      },
      () => {
        lost()
        warn(MIC_FAILED)
      },
    )
  }

  const shareTab = () => {
    begin()
    engine.audioState.enableSystem(lost).then(
      got => {
        if (got === 'ok') setSharing(true)
        else {
          lost()
          if (got === 'no-audio') warn(SHARE_SILENT)
        }
      },
      () => lost(),
    )
  }

  return {
    playing,
    chosen,
    started,
    wired,
    ownName,
    inputs,
    micId,
    sharing,
    pickInput: (id: string) => {
      try {
        localStorage.setItem(MIC_KEY, id)
      } catch {
        // A private window keeps no choice; the pick still applies now.
      }
      listen(id)
    },
    shareTab,
    kick: () => Math.min(engine.audioState.hit, 1),
    // The sequencer's pattern, one bar of sixteenths for each of its voices,
    // and the step its loop has reached while it plays.
    pattern,
    setPattern,
    setStep: (voice: number, step: number, on: boolean) =>
      setPattern(now => withStep(now, voice, step, on)),
    step: () => (playingNow.current === STEPS ? stepNow.current : null),
    // The length of a sixteenth in the loop that is playing from its score.
    stepSeconds: () => {
      const i = playingNow.current
      if (i === OWN) return ownScore?.stepSeconds ?? null
      if (i === null || i >= OWN) return null
      return (i === STEPS ? scoreNow.current : TRACKS[i]!.score).stepSeconds
    },
    // The bar a loop played from its score has reached, and how many bars the
    // loop runs.
    bar: () => barNow.current,
    // Calls `hear` on each kick, backbeat, hat, bar and phrase of a loop played
    // from its score, and hands back the way to stop.
    onBeat: (hear: (voice: Voice) => void) => {
      heard.current.add(hear)
      return () => {
        heard.current.delete(hear)
      }
    },
    // One key per sound: a press starts that sound and stops the others, and
    // a second press stops it. The file key needs a file first (`openOwn`).
    stop: () => {
      quiet()
      setPlaying(null)
    },
    toggleTrack: (i: number) => {
      if (playing === i) {
        quiet()
        setPlaying(null)
      } else if (i === MIC) listen()
      else play(i)
    },
    openOwn: (file: File) => {
      URL.revokeObjectURL(own.src)
      own.removeAttribute('crossorigin')
      setSource(own, URL.createObjectURL(file))
      setOwnName(file.name)
      setOwnScore(null)
      play(OWN)
    },
    // Plays a song from a link, from the top, and plays the picture from its
    // score. The host has to let this page read the file.
    playSong: (url: string, score: Score) => {
      URL.revokeObjectURL(own.src)
      own.crossOrigin = 'anonymous'
      setSource(own, url)
      rewind(own)
      setOwnName(
        decodeURIComponent(
          url
            .replace(/[?#].*$/, '')
            .split('/')
            .pop() ?? '',
        ) || url,
      )
      setOwnScore(score)
      play(OWN)
    },
    thump: () => {
      wire()
      rewind(hit)
      if (ready) void hit.play().catch(() => {})
      else hitWaiting.current = true
    },
  }
}

export type Drums = ReturnType<typeof useDrumMachine>

// The lab's own drum machine, which keeps playing as the reader moves from one
// experiment to the next. An experiment rendered on its own gets a machine of
// its own.
export const DrumsContext = createContext<Drums | null>(null)

export function withDrums<P extends { engine: Engine; on: boolean }>(
  Inner: ComponentType<P & { drums: Drums }>,
) {
  function OwnDrums(props: P) {
    const drums = useDrumMachine(props.engine, props.on ? 1 : 0)
    return createElement(Inner, { ...props, drums })
  }
  return function WithLabDrums(props: P) {
    const shared = use(DrumsContext)
    return shared === null
      ? createElement(OwnDrums, props)
      : createElement(Inner, { ...props, drums: shared })
  }
}
