import { useEffect, useRef } from 'react'

import { labApi } from './labApi'
import { songScore } from './scores'

import type { Drums } from './drumMachine'

// A script's verb for playing a song with its score, on every experiment,
// since the lab's drum machine plays across them.
export function useSongVerb(drums: Drums) {
  const live = useRef(drums)
  useEffect(() => {
    live.current = drums
  })
  useEffect(() => {
    const play: typeof labApi.play = (url, score) =>
      live.current.playSong(url, songScore(score))
    labApi.play = play
    return () => {
      if (labApi.play === play) labApi.play = undefined
    }
  }, [])
}
