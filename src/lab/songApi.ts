import { useEffect, useRef } from 'react'

import { labApi } from './labApi'

import type { Drums } from './drumMachine'

// Whether the browser can play what is at a link. A song with no steady beat
// and a link with no song on it both come back without a score.
const plays = (url: string) =>
  new Promise<boolean>(resolve => {
    const el = new Audio()
    el.crossOrigin = 'anonymous'
    el.preload = 'metadata'
    el.addEventListener('loadedmetadata', () => resolve(true))
    el.addEventListener('error', () => resolve(false))
    el.src = url
  })

// A script's verb for playing a song with its score, on every experiment,
// since the lab's drum machine plays across them.
export function useSongVerb(drums: Drums) {
  const live = useRef(drums)
  useEffect(() => {
    live.current = drums
  })
  useEffect(() => {
    const play: typeof labApi.play = async (url, score) => {
      const heard = await live.current.playSong(url, score)
      if (heard === null && !(await plays(url)))
        throw new Error(
          `Cannot play ${url}: it is not a sound file, or its host does not let this page read it.`,
        )
      return heard
    }
    labApi.play = play
    return () => {
      if (labApi.play === play) labApi.play = undefined
    }
  }, [])
}
