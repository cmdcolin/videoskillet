import { useEffect, useRef, useState } from 'react'

import { ROOM } from './broadcast'
import { slugCodec } from './hashParams'
import { useNotice } from './notice'
import { bassHit, breakbeatLoop, technoLoop } from './techno'
import { useHashState } from './useHashState'

import type { Engine } from '../core/gpu/pipeline'

export const TRACKS = [
  { name: 'Techno', make: technoLoop },
  { name: 'Breakbeat', make: breakbeatLoop },
] as const

// The reader's own sounds, after the loops: a file they pick, which plays
// through the speakers and loops like the loops do, and a microphone, which
// the engine analyses and keeps off the speakers.
export const OWN = TRACKS.length
export const MIC = OWN + 1

// Only the kind of sound goes in the address bar. A picked file stays on the
// reader's machine, so a link to it says "own" and asks for a file again.
const SOUND = slugCodec(['techno', 'breakbeat', 'own', 'mic'])

const FILE_FAILED = 'That file has no sound this browser can play.'
const MIC_FAILED =
  'The microphone did not open. Allow this page to use a microphone and pick Microphone again.'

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

export function useDrumMachine(
  engine: Engine,
  level: number,
  setSound: (sound: boolean) => void,
) {
  const warn = useNotice()
  const [tracks] = useState(() => TRACKS.map(speaker))
  const [own] = useState(speaker)
  const [hit] = useState(speaker)
  const [playing, setPlaying] = useState<number | null>(null)
  const [chosen, setChosen] = useHashState('sound', SOUND, 0)
  const [ownName, setOwnName] = useState('')
  const [started, setStarted] = useState(false)
  const [ready, setReady] = useState(false)
  const [wired, setWired] = useState(false)
  const hitWaiting = useRef(false)
  const micOn = useRef(false)
  const players = [...tracks, own]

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
    setSound(true)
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

  const listen = () => {
    wire()
    setStarted(true)
    setChosen(MIC)
    quiet()
    setPlaying(MIC)
    micOn.current = true
    const lost = () => {
      micOn.current = false
      setPlaying(p => (p === MIC ? null : p))
    }
    engine.audioState.enableMic(null, lost).then(
      device => {
        if (device === null) micOn.current = false
      },
      () => {
        lost()
        warn(MIC_FAILED)
      },
    )
  }

  return {
    playing,
    chosen,
    started,
    wired,
    ownName,
    kick: () => Math.min(engine.audioState.hit, 1),
    // One key per sound: a press starts that sound and stops the others, and
    // a second press stops it. The file key needs a file first (`openOwn`).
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
