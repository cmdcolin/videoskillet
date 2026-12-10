import { useEffect, useState } from 'react'

import { CC_ROWS } from '../core/gpu/captionrom'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

export type Transport = 'rew' | 'play' | 'pause' | 'ff'

const SHUTTLE: Record<Transport, number> = {
  rew: -5,
  play: 1,
  pause: 0,
  ff: 5,
}

const WORDS: Record<Transport, string> = {
  rew: 'REW',
  play: 'PLAY',
  pause: 'PAUSE',
  ff: 'FF',
}

const REVIEW_STEP_S = 0.25
const REVIEW_TICK_MS = 50
const PLAY_WORD_MS = 3000
const TRACK_STEP = 0.1
const TRACK_START = 0.4

const OSD = { cgX: 0.1, cgSat: 0 }

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

const deckControls = (
  transport: Transport,
  tracking: number,
): Partial<Controls> => ({
  ...OSD,
  shuttleX: SHUTTLE[transport],
  trackAmt: clamp(Math.abs(tracking) * 1.6, 0, 1),
  trackPos: clamp(0.6 + tracking * 0.5, 0, 1),
})

export function useDeck(
  engine: Engine,
  video: HTMLVideoElement,
  active: boolean,
) {
  const [transport, setTransport] = useState<Transport>('play')
  const [tracking, setTracking] = useState(TRACK_START)
  const [wordShown, setWordShown] = useState(true)

  useEffect(() => {
    if (active) engine.applyControls(deckControls(transport, tracking))
  }, [engine, active, transport, tracking])

  useEffect(() => {
    const t =
      active && transport === 'rew'
        ? setInterval(() => {
            const back = video.currentTime - REVIEW_STEP_S
            if (back <= 0) {
              video.currentTime = 0
              setTransport('play')
              setWordShown(true)
            } else {
              video.currentTime = back
            }
          }, REVIEW_TICK_MS)
        : undefined
    return () => clearInterval(t)
  }, [active, transport, video])

  useEffect(() => {
    const t =
      transport === 'play' && wordShown
        ? setTimeout(() => setWordShown(false), PLAY_WORD_MS)
        : undefined
    return () => clearTimeout(t)
  }, [transport, wordShown])

  useEffect(() => {
    if (active) {
      engine.setCaption(
        wordShown || transport !== 'play'
          ? `${'\n'.repeat(CC_ROWS - 1)}${WORDS[transport]}`
          : '',
      )
    }
  }, [engine, active, transport, wordShown])

  const press = (next: Transport) => {
    setTransport(next)
    setWordShown(true)
  }

  const nudge = (step: number) =>
    setTracking(t => clamp(t + step * TRACK_STEP, -0.6, 0.6))

  return { transport, tracking, press, nudge }
}
