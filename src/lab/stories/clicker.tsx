import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { CC_ROWS } from '../../core/gpu/captionrom'
import styles from '../lab.module.css'
import {
  BROADCAST,
  FRINGE,
  NEGATIVE_ZEBRA,
  PUBLIC_ACCESS_LOOP,
  SCRAMBLED,
  TIRED_TAPE,
  UHF_GHOSTS,
  wear,
} from '../looks'
import { tuner } from '../tuner'
import guide from '../tvGuide.json'

import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Tape } from '../tuner'
import type { MouseEvent, WheelEvent } from 'react'

interface Station {
  look: Look
  snow: number
  mistune: number
}

const STATIONS: ReadonlyMap<number, Station> = new Map([
  [2, { look: BROADCAST, snow: 0.08, mistune: 0 }],
  [4, { look: TIRED_TAPE, snow: 0, mistune: 0 }],
  [5, { look: UHF_GHOSTS, snow: 0.18, mistune: 0.2 }],
  [7, { look: FRINGE, snow: 0.35, mistune: 0.6 }],
  [9, { look: NEGATIVE_ZEBRA, snow: 0.02, mistune: -0.05 }],
  [11, { look: PUBLIC_ACCESS_LOOP, snow: 0.06, mistune: 0 }],
  [13, { look: SCRAMBLED, snow: 0.05, mistune: 0 }],
])

const DIAL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const
const DETENT_DEG = 360 / DIAL.length

const AV1 =
  document
    .createElement('video')
    .canPlayType('video/mp4; codecs="av01.0.04M.08, mp4a.40.2"') !== ''
const SUFFIX = AV1 ? '.av1.mp4' : '.h264.mp4'

const CUTS: ReadonlyMap<number, readonly string[]> = new Map(
  guide.channels.map(c => [
    c.number,
    c.cuts.map(cut => `${cut.base}${SUFFIX}`),
  ]),
)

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

const SETTLE_MS = 450
const WEAK = { rfSnow: 0.45, rfMistuneMHz: 1.6, vHold: 0.1, vFreqHz: 57.5 }
const OFF_AIR = { rfSnow: 1, rfMistuneMHz: 1.2, vHold: 0.1, vFreqHz: 57.5 }
type Tuning = typeof WEAK
const ROOM = { dry: 1, reverb: 0 }
const TUNE_IN = [0.05, 0.75] as const

const ease = (t: number) => 1 - (1 - t) ** 3

const around = (i: number) => {
  const a = ((i * DETENT_DEG - 90) * Math.PI) / 180
  return { x: Math.cos(a), y: Math.sin(a) }
}

export function ClickerPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  const [turns, setTurns] = useState(0)
  const [sound, setSound] = useState(false)
  const [tuning, setTuning] = useState(true)
  const [video] = useState(() => {
    const el = document.createElement('video')
    el.crossOrigin = 'anonymous'
    el.muted = true
    el.loop = true
    el.playsInline = true
    return el
  })
  const [tapes] = useState(() => tuner(CUTS))
  const playing = useRef<Tape | null>(null)
  const position = ((turns % DIAL.length) + DIAL.length) % DIAL.length
  const number = DIAL[position]!

  useEffect(() => {
    tapes.prime([2, 4, 5, 13, 11, 7, 9])
    return () => tapes.dispose()
  }, [tapes])

  useEffect(() => {
    const station = STATIONS.get(number)
    video.pause()
    engine.setCaption(
      station === undefined ? '' : `${number}${'\n'.repeat(CC_ROWS - 1)}`,
    )
    wear(engine, {
      patch: {
        ...station?.look.patch,
        ...(station === undefined ? {} : STATION_BUG),
        ...(station === undefined ? OFF_AIR : WEAK),
      },
      mod: station?.look.mod,
    })

    const locked: Tuning = {
      rfSnow: station?.snow ?? 1,
      rfMistuneMHz: station?.mistune ?? OFF_AIR.rfMistuneMHz,
      vHold: station?.look.patch.vHold ?? DEFAULT_CONTROLS.vHold,
      vFreqHz: station?.look.patch.vFreqHz ?? DEFAULT_CONTROLS.vFreqHz,
    }
    const keys = Object.keys(WEAK).filter((k): k is keyof Tuning => k in WEAK)
    let tuned = true
    let frame = 0
    const settle = () => {
      setTuning(false)
      const start = performance.now()
      frame = requestAnimationFrame(function step(now) {
        const t = ease(Math.min(1, (now - start) / SETTLE_MS))
        engine.applyControls(
          Object.fromEntries(
            keys.map(k => [k, WEAK[k] + (locked[k] - WEAK[k]) * t]),
          ),
        )
        if (t < 1) frame = requestAnimationFrame(step)
      })
    }
    const tuneIn = () => {
      video.currentTime =
        video.duration *
        (TUNE_IN[0] + Math.random() * (TUNE_IN[1] - TUNE_IN[0]))
      void video.play().catch(() => {})
    }
    video.addEventListener('loadedmetadata', tuneIn, { once: true })
    video.addEventListener('playing', settle, { once: true })
    const tape = station === undefined ? undefined : tapes.take(number)
    tape?.then(
      t => {
        if (tuned) {
          const was = playing.current
          playing.current = t
          video.src = t.blob
          showPicture({ kind: 'video', el: video })
          if (was !== null) tapes.release(was)
        } else {
          tapes.release(t)
        }
      },
      () => {},
    )
    return () => {
      tuned = false
      video.removeEventListener('loadedmetadata', tuneIn)
      video.removeEventListener('playing', settle)
      cancelAnimationFrame(frame)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, number, video, tapes])

  useEffect(() => {
    video.muted = !sound
    engine.setSoundOut(sound)
  }, [engine, video, sound])

  useEffect(
    () => () => {
      video.pause()
      video.removeAttribute('src')
      video.load()
      engine.audioState.routeMedia([], ROOM)
      engine.audioState.releaseMedia(video)
      engine.setSoundOut(false)
      engine.setCaption('')
      showPortrait()
    },
    // oxlint-disable-next-line react/exhaustive-deps
    [engine, video],
  )

  const turn = (step: number) => {
    engine.audioState.routeMedia([video], ROOM)
    video.muted = false
    setSound(true)
    setTuning(true)
    setTurns(t => t + step)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
      if (step !== 0) {
        e.preventDefault()
        turn(step)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const clickDial = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    turn(e.clientX < r.left + r.width / 2 ? -1 : 1)
  }

  const wheel = (e: WheelEvent<HTMLButtonElement>) => {
    turn(e.deltaY > 0 ? 1 : -1)
  }

  return (
    <div className={styles.cabinet}>
      <div className={styles.plate}>
        <div className={styles.dialWell}>
          <svg className={styles.dialFace} viewBox="-60 -60 120 120">
            {DIAL.map((n, i) => {
              const { x, y } = around(i)
              return (
                <text
                  key={n}
                  x={x * 50}
                  y={y * 50}
                  className={STATIONS.has(n) ? styles.live : styles.dead}
                >
                  {n}
                </text>
              )
            })}
          </svg>
          <button
            type="button"
            className={styles.knob}
            aria-label={`Channel ${number}. Click the left half to go down, the right half to go up.`}
            style={{ transform: `rotate(${turns * DETENT_DEG}deg)` }}
            onClick={clickDial}
            onWheel={wheel}
          />
        </div>
        <div className={styles.side}>
          <span className={styles.lampRow}>
            <span className={styles.lamp} data-lit="true" />
            power
          </span>
          <span className={styles.lampRow}>
            <span
              className={styles.lamp}
              data-lit={tuning && STATIONS.has(number)}
              data-tint="amber"
            />
            tuning
          </span>
          <button
            type="button"
            className={styles.volume}
            aria-pressed={sound}
            aria-label={sound ? 'Sound on' : 'Sound off'}
            style={{ transform: `rotate(${sound ? 135 : -135}deg)` }}
            onClick={() => {
              engine.audioState.routeMedia([video], ROOM)
              setSound(s => !s)
            }}
          />
          <span className={styles.plateLabel}>volume</span>
        </div>
      </div>
      <p className={styles.badge}>VHF · solid state</p>
    </div>
  )
}
