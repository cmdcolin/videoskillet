import { useEffect, useState } from 'react'

import { CC_ROWS } from '../../core/gpu/captionrom'
import styles from '../lab.module.css'
import {
  COLOUR_WALKS,
  FRINGE,
  NEGATIVE_ZEBRA,
  TIRED_TAPE,
  WARM_TORN_SHADOWS,
  wear,
} from '../looks'

import type { Look } from '../looks'
import type { StoryProps } from '../story'

interface Channel {
  number: number
  look: Look
  snow: number
  mistune: number
}

const CHANNELS: readonly Channel[] = [
  { number: 2, look: COLOUR_WALKS, snow: 0.04, mistune: 0 },
  { number: 4, look: TIRED_TAPE, snow: 0, mistune: 0 },
  { number: 5, look: WARM_TORN_SHADOWS, snow: 0.08, mistune: 0.1 },
  { number: 7, look: FRINGE, snow: 0.35, mistune: 0.6 },
  { number: 9, look: NEGATIVE_ZEBRA, snow: 0.02, mistune: -0.05 },
]

const STATION_BUG = {
  cgMix: 1,
  cgX: 0.8,
  cgY: 0.07,
  cgScale: 6,
  cgSat: 0.5,
  cgHueDeg: 240,
  cgEdgeX: 4,
  cgEdgeY: 3,
}

const SETTLE_MS = 900
const LOST = { snow: 1, mistune: 3.5 }

const ease = (t: number) => 1 - (1 - t) ** 3

export function ClickerStage({ engine }: StoryProps) {
  const [index, setIndex] = useState(0)
  const channel = CHANNELS[index]!

  useEffect(() => {
    engine.setCaption(`${channel.number}${'\n'.repeat(CC_ROWS - 1)}`)
    wear(engine, {
      patch: {
        ...channel.look.patch,
        ...STATION_BUG,
        rfSnow: LOST.snow,
        rfMistuneMHz: LOST.mistune,
      },
      mod: channel.look.mod,
    })
    const start = performance.now()
    let frame = requestAnimationFrame(function settle(now) {
      const t = ease(Math.min(1, (now - start) / SETTLE_MS))
      engine.applyControls({
        rfSnow: LOST.snow + (channel.snow - LOST.snow) * t,
        rfMistuneMHz: LOST.mistune + (channel.mistune - LOST.mistune) * t,
      })
      if (t < 1) frame = requestAnimationFrame(settle)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine, channel])

  useEffect(() => () => engine.setCaption(''), [engine])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
      if (step !== 0) {
        e.preventDefault()
        setIndex(i => (i + step + CHANNELS.length) % CHANNELS.length)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className={styles.touch}>
      <div className={styles.remote}>
        <button
          type="button"
          onClick={() =>
            setIndex(i => (i - 1 + CHANNELS.length) % CHANNELS.length)
          }
        >
          CH ▼
        </button>
        <button
          type="button"
          onClick={() => setIndex(i => (i + 1) % CHANNELS.length)}
        >
          CH ▲
        </button>
      </div>
    </div>
  )
}
