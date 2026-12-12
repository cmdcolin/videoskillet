import { useEffect, useEffectEvent, useState } from 'react'

import { CC_ROWS } from '../core/gpu/captionrom'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Picture } from './useLabEngine'

export type Transport = 'stop' | 'rew' | 'play' | 'pause' | 'ff'

const SHUTTLE: Record<Transport, number> = {
  stop: 1,
  rew: -5,
  play: 1,
  pause: 0,
  ff: 5,
}

const WORDS: Record<Transport, string> = {
  stop: 'STOP',
  rew: 'REW',
  play: 'PLAY',
  pause: 'PAUSE',
  ff: 'FF',
}

const REWIND_SPEED = -SHUTTLE.rew
const REWIND_FIRST_STEP_MS = 50
const PLAY_WORD_MS = 3000
const TRACK_STEP = 0.1
const TRACK_START = 0.4

const OSD = { cgX: 0.1, cgSat: 0 }

const BLUE_BACK = [20, 32, 180, 255]
const BLUE_SIZE = { width: 32, height: 24 }

let blue: Promise<ImageBitmap> | null = null

const blueBack = () => {
  blue ??= createImageBitmap(
    new ImageData(
      Uint8ClampedArray.from(
        { length: BLUE_SIZE.width * BLUE_SIZE.height * 4 },
        (_, i) => BLUE_BACK[i % 4] ?? 255,
      ),
      BLUE_SIZE.width,
      BLUE_SIZE.height,
    ),
  )
  return blue
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

const seek = (video: HTMLVideoElement, time: number) => {
  video.currentTime = time
}

const deckControls = (
  transport: Transport,
  tracking: number,
): Partial<Controls> => ({
  ...OSD,
  shuttleX: SHUTTLE[transport],
  trackAmt: transport === 'stop' ? 0 : clamp(Math.abs(tracking) * 1.6, 0, 1),
  trackPos: clamp(0.6 + tracking * 0.5, 0, 1),
})

export function useDeck(
  engine: Engine,
  video: HTMLVideoElement,
  active: boolean,
  showPicture: (picture: Picture) => void,
) {
  const [transport, setTransport] = useState<Transport>('play')
  const [tracking, setTracking] = useState(TRACK_START)
  const [wordShown, setWordShown] = useState(true)

  useEffect(() => {
    if (active) engine.applyControls(deckControls(transport, tracking))
  }, [engine, active, transport, tracking])

  useEffect(() => {
    const rewinding = active && transport === 'rew'
    let lastStep = performance.now() - REWIND_FIRST_STEP_MS
    const step = () => {
      const now = performance.now()
      const back = video.currentTime - ((now - lastStep) / 1000) * REWIND_SPEED
      lastStep = now
      if (back <= 0) {
        seek(video, 0)
        setTransport('play')
        setWordShown(true)
      } else {
        seek(video, back)
      }
    }
    if (rewinding) {
      video.pause()
      video.addEventListener('seeked', step)
      step()
    }
    return () => {
      if (rewinding) {
        video.removeEventListener('seeked', step)
        void video.play().catch(() => {})
      }
    }
  }, [active, transport, video])

  const show = useEffectEvent(showPicture)

  useEffect(() => {
    const stopped = active && transport === 'stop'
    let live = true
    if (stopped) {
      video.pause()
      void blueBack().then(bitmap => {
        if (live) show({ kind: 'image', bitmap })
      })
    }
    return () => {
      live = false
      if (stopped) {
        show({ kind: 'video', el: video })
        void video.play().catch(() => {})
      }
    }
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
