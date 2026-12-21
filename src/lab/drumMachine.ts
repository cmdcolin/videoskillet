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
import { BREAKBEAT_SCORE, FAST_SCORE, TECHNO_SCORE } from './scores'
import { bassHit, breakbeatLoop, fastTechnoLoop, technoLoop } from './techno'
import { useHashState } from './useHashState'

import type { Engine } from '../core/gpu/pipeline'
import type { ComponentType } from 'react'

export const TRACKS = [
  { name: 'Techno', make: technoLoop, score: TECHNO_SCORE },
  { name: 'Breakbeat', make: breakbeatLoop, score: BREAKBEAT_SCORE },
  { name: 'Fast techno', make: fastTechnoLoop, score: FAST_SCORE },
] as const

export type Voice = 'kick' | 'backbeat'

// The climb's phrase: two bars of sixteenths.
const PHRASE_STEPS = 32
// The most steps one look at the loop plays, so a tab that was hidden for a
// while comes back on the beat and leaves the steps it missed unplayed.
const MOST_STEPS = 4

// The reader's own sounds, after the loops: a file they pick, which plays
// through the speakers and loops like the loops do, and a microphone, which
// the engine analyses and keeps off the speakers.
export const FAST = 2
export const OWN = TRACKS.length
export const MIC = OWN + 1

// Only the kind of sound goes in the address bar. A picked file stays on the
// reader's machine, so a link to it says "own" and asks for a file again.
const SOUND = slugCodec(['techno', 'breakbeat', 'fast', 'own', 'mic'])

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
  const [playing, setPlaying] = useState<number | null>(null)
  const [chosen, setChosen] = useHashState('sound', SOUND, 0)
  const [ownName, setOwnName] = useState('')
  const [started, setStarted] = useState(false)
  const [inputs, setInputs] = useState<readonly Input[]>([])
  const [micId, setMicId] = useState('')
  const [sharing, setSharing] = useState(false)
  const [ready, setReady] = useState(false)
  const [wired, setWired] = useState(false)
  const hitWaiting = useRef(false)
  const micOn = useRef(false)
  const heard = useRef(new Set<(voice: Voice) => void>())
  const players = [...tracks, own]

  // A loop of the lab's own is played from its score: each frame reads how far
  // the loop has played, strikes the engine's onset envelope on every kick
  // step it has reached, and tells the climb where the phrase is. A file or a
  // microphone has no score, so the engine's detector listens for those.
  useEffect(() => {
    if (playing === null || playing >= OWN) return undefined
    const { score } = TRACKS[playing]!
    const el = tracks[playing]!
    let last = -1
    let frame = requestAnimationFrame(function look() {
      frame = requestAnimationFrame(look)
      if (el.paused) return
      const at = el.currentTime / score.stepSeconds
      const step = Math.floor(at) % score.steps
      engine.audioState.phrase = (at % PHRASE_STEPS) / PHRASE_STEPS
      if (step === last) return
      const behind = (step - last + score.steps) % score.steps
      const from = last < 0 || behind > MOST_STEPS ? step : last + 1
      for (let n = from; ; n++) {
        const s = n % score.steps
        if (score.kick.includes(s)) {
          engine.audioState.strike()
          heard.current.forEach(hear => hear('kick'))
        }
        if (score.backbeat.includes(s))
          heard.current.forEach(hear => hear('backbeat'))
        if (s === step) break
      }
      last = step
    })
    return () => {
      cancelAnimationFrame(frame)
      engine.audioState.phrase = null
    }
  }, [engine, playing, tracks])

  useEffect(() => {
    let live = true
    for (const el of [...tracks, own]) setLoop(el)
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
      for (const el of [...tracks, own, hit]) {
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
    if (ready && playing !== null && playing < OWN && tracks[playing]!.paused)
      void tracks[playing]!.play().catch(() => {})
  }, [ready, playing, tracks])

  useEffect(() => {
    if (ready && hitWaiting.current) {
      hitWaiting.current = false
      void hit.play().catch(() => {})
    }
  }, [ready, hit])

  const wire = () => {
    engine.audioState.routeMedia([...tracks, own, hit], ROOM)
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
    players.forEach(el => el.pause())
    micOff()
  }

  const play = (i: number) => {
    wire()
    setStarted(true)
    setChosen(i)
    quiet()
    if (i < OWN) rewind(players[i]!)
    setPlaying(i)
    void players[i]!.play().catch((e: unknown) => {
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
    // Calls `hear` on each kick and each backbeat of a loop played from its
    // score, and hands back the way to stop.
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
      setSource(own, URL.createObjectURL(file))
      setOwnName(file.name)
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
