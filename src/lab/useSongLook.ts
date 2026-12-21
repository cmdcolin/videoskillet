import { useEffect, useRef } from 'react'

import { wear } from './looks'
import { songLook, songParts } from './songLook'

import type { Engine } from '../core/gpu/pipeline'
import type { Score } from '../core/signal/songscore'
import type { Drums } from './drumMachine'
import type { SongLook, SongPart } from './songLook'

// A build moves its controls in this many steps, which is finer than the eye
// follows and spares the page a write on every frame.
const BUILD_STEPS = 128

const RESTING: SongPart = {
  kind: 'kick',
  bar: 0,
  bars: 1,
  knock: 0,
}

// Wears the look of each part of the song as the sound reaches it. A sound
// with no score wears the first of the kick's looks, which the live detector
// plays.
export function useSongLook(engine: Engine, drums: Drums, on: boolean) {
  const live = useRef(drums)
  useEffect(() => {
    live.current = drums
  })
  useEffect(() => {
    if (!on) return undefined
    let look: SongLook = songLook(RESTING, 0)
    let worn = RESTING
    let built = 0
    let score: Score | null = null
    let parts: readonly SongPart[] = []
    wear(engine, look)
    const stopHearing = live.current.onBeat(voice => {
      for (const [id, by] of Object.entries(look.fires ?? {}))
        if (by === voice) engine.fireMod(Number(id))
    })
    let frame = requestAnimationFrame(function follow() {
      frame = requestAnimationFrame(follow)
      const place = live.current.place()
      if (place !== null && place.score !== score) {
        score = place.score
        parts = songParts(score)
      }
      const part =
        place === null
          ? RESTING
          : (parts.findLast(p => p.bar <= place.bars) ?? RESTING)
      const into = place === null ? 0 : place.bars - part.bar
      const step = Math.floor((into / part.bars) * BUILD_STEPS)
      if (part !== worn) {
        look = songLook(part, into)
        wear(engine, look)
      } else if (part.kind === 'build' && step !== built)
        engine.applyControls(songLook(part, into).patch)
      worn = part
      built = step
    })
    return () => {
      cancelAnimationFrame(frame)
      stopHearing()
    }
  }, [engine, on])
}
