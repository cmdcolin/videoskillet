import { useEffect, useRef, useState } from 'react'

import { ROOM } from './broadcast'
import { bassHit, breakbeatLoop, technoLoop } from './techno'

import type { Engine } from '../core/gpu/pipeline'

export const TRACKS = [
  { name: 'Techno', make: technoLoop },
  { name: 'Breakbeat', make: breakbeatLoop },
] as const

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
  const [tracks] = useState(() => TRACKS.map(speaker))
  const [hit] = useState(speaker)
  const [playing, setPlaying] = useState<number | null>(null)
  const [started, setStarted] = useState(false)
  const [ready, setReady] = useState(false)
  const [wired, setWired] = useState(false)
  const hitWaiting = useRef(false)

  useEffect(() => {
    let live = true
    for (const el of tracks) setLoop(el)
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
      for (const el of [...tracks, hit]) {
        el.pause()
        URL.revokeObjectURL(el.src)
        engine.audioState.releaseMedia(el)
      }
      engine.audioState.routeMedia([], ROOM)
      engine.audioState.setVolume(1)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [tracks, hit])

  useEffect(() => {
    engine.audioState.setVolume(level)
  }, [engine, level])

  useEffect(() => {
    if (ready && playing !== null && tracks[playing]!.paused)
      void tracks[playing]!.play().catch(() => {})
  }, [ready, playing, tracks])

  useEffect(() => {
    if (ready && hitWaiting.current) {
      hitWaiting.current = false
      void hit.play().catch(() => {})
    }
  }, [ready, hit])

  const wire = () => {
    engine.audioState.routeMedia([...tracks, hit], ROOM)
    setSound(true)
    setWired(true)
  }

  return {
    playing,
    started,
    wired,
    kick: () => Math.min(engine.audioState.hit, 1),
    toggleTrack: (i: number) => {
      wire()
      setStarted(true)
      tracks.forEach(el => el.pause())
      if (playing === i) setPlaying(null)
      else {
        rewind(tracks[i]!)
        void tracks[i]!.play().catch(() => {})
        setPlaying(i)
      }
    },
    thump: () => {
      wire()
      rewind(hit)
      if (ready) void hit.play().catch(() => {})
      else hitWaiting.current = true
    },
  }
}
