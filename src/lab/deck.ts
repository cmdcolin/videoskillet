import { useEffect, useEffectEvent, useState } from 'react'

import { CC_ROWS } from '../core/gpu/captionrom'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Picture } from './useLabEngine'

// Eject is where the deck goes when REC meets a rental tape with its record
// tab broken off: it stops and pushes the tape out.
export type Transport = 'stop' | 'rew' | 'play' | 'pause' | 'ff' | 'eject'

const SHUTTLE: Record<Transport, number> = {
  stop: 1,
  rew: -5,
  play: 1,
  pause: 0,
  ff: 5,
  eject: 1,
}

const WORDS: Record<Transport, string> = {
  stop: 'STOP',
  rew: 'REW',
  play: 'PLAY',
  pause: 'PAUSE',
  ff: 'FF',
  eject: 'EJECT',
}

const parked = (transport: Transport) =>
  transport === 'stop' || transport === 'eject'

// SETUP opens the deck's clock menu, on a clock nobody ever set.
const MENU = 'CLOCK SET'
const UNSET_CLOCK = '12:00 AM'
const BLINK_MS = 500
const MENU_BLINKS = 10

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
  trackAmt: parked(transport) ? 0 : clamp(Math.abs(tracking) * 1.6, 0, 1),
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
  // 0 while the menu is closed, then counts its blinks, the clock lit on odd.
  const [menu, setMenu] = useState(0)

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
    const stopped = active && parked(transport)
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
    const t =
      menu === 0
        ? undefined
        : setTimeout(
            () => setMenu(n => (n >= MENU_BLINKS ? 0 : n + 1)),
            BLINK_MS,
          )
    return () => clearTimeout(t)
  }, [menu])

  useEffect(() => {
    if (active) {
      engine.setCaption(
        menu > 0
          ? `${'\n'.repeat(CC_ROWS - 2)}${MENU}\n${menu % 2 === 1 ? UNSET_CLOCK : ''}`
          : wordShown || transport !== 'play'
            ? `${'\n'.repeat(CC_ROWS - 1)}${WORDS[transport]}`
            : '',
      )
    }
  }, [engine, active, transport, wordShown, menu])

  const press = (next: Transport) => {
    setTransport(next)
    setWordShown(true)
    setMenu(0)
  }

  const setup = () => setMenu(m => (m === 0 ? 1 : 0))

  const nudge = (step: number) =>
    setTracking(t => clamp(t + step * TRACK_STEP, -0.6, 0.6))

  return { transport, tracking, press, nudge, setup }
}
