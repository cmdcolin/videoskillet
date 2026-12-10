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

import type { ControlKey, Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Tape } from '../tuner'

interface Station {
  look: Look
  snow: number
  mistune: number
  listing: string
}

const STATIONS: ReadonlyMap<number, Station> = new Map([
  [2, { look: BROADCAST, snow: 0.08, mistune: 0, listing: 'Cartoons' }],
  [4, { look: TIRED_TAPE, snow: 0, mistune: 0, listing: 'Commercials' }],
  [5, { look: UHF_GHOSTS, snow: 0.18, mistune: 0.2, listing: 'Classroom' }],
  [7, { look: FRINGE, snow: 0.35, mistune: 0.6, listing: 'Superman' }],
  [
    9,
    {
      look: NEGATIVE_ZEBRA,
      snow: 0.02,
      mistune: -0.05,
      listing: 'Betty Boop',
    },
  ],
  [
    11,
    {
      look: PUBLIC_ACCESS_LOOP,
      snow: 0.06,
      mistune: 0,
      listing: 'Public access',
    },
  ],
  [13, { look: SCRAMBLED, snow: 0.05, mistune: 0, listing: 'Premium' }],
])

const FIRST = 2
const LAST = 13
const CHANNELS: readonly number[] = Array.from(
  { length: LAST - FIRST + 1 },
  (_, i) => FIRST + i,
)
const VOLUME_STEPS = 16
const START_VOLUME = 12
const READOUT_MS = 3000
const ENTRY_MS = 1800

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
  cgY: 0.25,
  cgScale: 6,
  cgSat: 0.5,
  cgHueDeg: 240,
  cgEdgeX: 4,
  cgEdgeY: 3,
}

const SETTLE_MS = 450
const WEAK = { rfSnow: 0.45, rfMistuneMHz: 1.6, vHold: 0.1, vFreqHz: 57.5 }
const OFF_AIR = { rfSnow: 1, rfMistuneMHz: 1.2, vHold: 0.1, vFreqHz: 57.5 }
const AFTERGLOW = {
  phosphor: 0.9,
  phosphorBleed: 0.25,
  crtBloom: 0.8,
  crtHalation: 0.6,
}
const DARK = { vSize: 0.01, crtCutoff: 0.97 }
const ROOM = { dry: 1, reverb: 0 }
const TUNE_IN = [0.05, 0.75] as const

const ease = (t: number) => 1 - (1 - t) ** 3

function glide(
  engine: Engine,
  from: Partial<Controls>,
  to: Partial<Controls>,
  ms: number,
  delayMs = 0,
) {
  const keys = Object.keys(to).filter(
    (k): k is ControlKey => k in from && k in DEFAULT_CONTROLS,
  )
  const start = performance.now() + delayMs
  engine.applyControls(from)
  let frame = requestAnimationFrame(function step(now) {
    const t = ease(Math.max(0, Math.min(1, (now - start) / ms)))
    engine.applyControls(
      Object.fromEntries(
        keys.map(k => {
          const a = from[k] ?? 0
          return [k, a + ((to[k] ?? a) - a) * t]
        }),
      ),
    )
    if (t < 1) frame = requestAnimationFrame(step)
  })
  return () => cancelAnimationFrame(frame)
}

const gain = (level: number) => 1.5 * (level / VOLUME_STEPS) ** 2

const volumeLine = (level: number) =>
  `VOLUME ${'█'.repeat(level)}${'-'.repeat(VOLUME_STEPS - level)}`

const stepFrom = (channel: number, step: number) =>
  CHANNELS[
    (CHANNELS.indexOf(channel) + step + CHANNELS.length) % CHANNELS.length
  ]!

const tunable = (n: number) => n >= FIRST && n <= LAST

function useFlash(ms: number) {
  const [stamp, setStamp] = useState(0)
  useEffect(() => {
    const t = stamp === 0 ? undefined : setTimeout(() => setStamp(0), ms)
    return () => clearTimeout(t)
  }, [stamp, ms])
  return [stamp !== 0, () => setStamp(performance.now())] as const
}

export function ClickerPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  const [number, setNumber] = useState<number>(FIRST)
  const [previous, setPrevious] = useState<number>(FIRST)
  const [entry, setEntry] = useState('')
  const [sound, setSound] = useState(false)
  const [volume, setVolume] = useState(START_VOLUME)
  const [muted, setMuted] = useState(false)
  const [presses, setPresses] = useState(0)
  const [on, setOn] = useState(true)
  const wasOff = useRef(false)
  const [cornerShown, flashCorner] = useFlash(READOUT_MS)
  const [volumeShown, flashVolume] = useFlash(READOUT_MS)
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

  useEffect(() => {
    tapes.prime([2, 4, 5, 13, 11, 7, 9])
    return () => tapes.dispose()
  }, [tapes])

  useEffect(() => {
    const station = STATIONS.get(number)
    const stops: (() => void)[] = []
    let tuned = true
    video.pause()
    if (on) {
      engine.setCaption(
        station === undefined ? '' : `${'\n'.repeat(CC_ROWS - 1)}${number}`,
      )
      const patch: Partial<Controls> = {
        ...station?.look.patch,
        ...(station === undefined ? {} : STATION_BUG),
        ...(station === undefined ? OFF_AIR : WEAK),
      }
      wear(engine, { patch, mod: station?.look.mod })
      if (wasOff.current) {
        wasOff.current = false
        stops.push(
          glide(
            engine,
            { crtCutoff: DARK.crtCutoff },
            { crtCutoff: patch.crtCutoff ?? DEFAULT_CONTROLS.crtCutoff },
            1500,
          ),
          glide(
            engine,
            { vSize: DARK.vSize },
            { vSize: patch.vSize ?? DEFAULT_CONTROLS.vSize },
            500,
            350,
          ),
        )
      }
      const locked = {
        rfSnow: station?.snow ?? 1,
        rfMistuneMHz: station?.mistune ?? OFF_AIR.rfMistuneMHz,
        vHold: station?.look.patch.vHold ?? DEFAULT_CONTROLS.vHold,
        vFreqHz: station?.look.patch.vFreqHz ?? DEFAULT_CONTROLS.vFreqHz,
      }
      const settle = () => {
        stops.push(glide(engine, WEAK, locked, SETTLE_MS))
      }
      const tuneIn = () => {
        video.currentTime =
          video.duration *
          (TUNE_IN[0] + Math.random() * (TUNE_IN[1] - TUNE_IN[0]))
        void video.play().catch(() => {})
      }
      video.addEventListener('loadedmetadata', tuneIn, { once: true })
      video.addEventListener('playing', settle, { once: true })
      stops.push(() => {
        video.removeEventListener('loadedmetadata', tuneIn)
        video.removeEventListener('playing', settle)
      })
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
    } else {
      wasOff.current = true
      engine.setModSlots([])
      engine.applyControls(AFTERGLOW)
      stops.push(
        glide(
          engine,
          { vSize: engine.getControls().vSize },
          { vSize: DARK.vSize },
          90,
        ),
        glide(
          engine,
          { crtCutoff: 0 },
          { crtCutoff: DARK.crtCutoff },
          900,
          140,
        ),
      )
    }
    return () => {
      tuned = false
      for (const stop of stops) stop()
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, number, video, tapes, on])

  useEffect(() => {
    video.muted = !sound
    engine.setSoundOut(sound && on)
  }, [engine, video, sound, on])

  useEffect(() => {
    engine.audioState.setVolume(muted || !on ? 0 : gain(volume))
  }, [engine, muted, volume, on])

  useEffect(() => {
    engine.setTvDisplay(
      on
        ? {
            corner:
              entry !== '' ? `${entry}-` : cornerShown ? String(number) : '',
            line: muted ? 'MUTE' : volumeShown ? volumeLine(volume) : '',
          }
        : { corner: '', line: '' },
    )
  }, [engine, on, entry, cornerShown, number, muted, volumeShown, volume])

  useEffect(
    () => () => {
      video.pause()
      video.removeAttribute('src')
      video.load()
      engine.audioState.routeMedia([], ROOM)
      engine.audioState.releaseMedia(video)
      engine.audioState.setVolume(1)
      engine.setSoundOut(false)
      engine.setCaption('')
      engine.setTvDisplay({ corner: '', line: '' })
      showPortrait()
    },
    // oxlint-disable-next-line react/exhaustive-deps
    [engine, video],
  )

  const press = () => {
    engine.audioState.routeMedia([video], ROOM)
    video.muted = false
    setSound(true)
    setPresses(p => p + 1)
  }

  const tune = (n: number) => {
    press()
    setOn(true)
    setEntry('')
    flashCorner()
    if (n !== number) {
      setPrevious(number)
      setNumber(n)
    }
  }

  const power = () => {
    press()
    setEntry('')
    setOn(o => !o)
    if (!on) flashCorner()
  }

  const changeVolume = (step: number) => {
    press()
    if (on) {
      setMuted(false)
      setVolume(v => Math.max(0, Math.min(VOLUME_STEPS, v + step)))
      flashVolume()
    }
  }

  const toggleMute = () => {
    press()
    if (on) setMuted(m => !m)
  }

  const digit = (d: number) => {
    const typed = `${entry}${d}`
    const n = Number(typed)
    press()
    if (typed.length === 2 || n >= 2) {
      setEntry('')
      if (tunable(n)) tune(n)
    } else {
      setEntry(typed)
    }
  }

  useEffect(() => {
    const t =
      entry === ''
        ? undefined
        : setTimeout(() => {
            setEntry('')
            if (tunable(Number(entry))) tune(Number(entry))
          }, ENTRY_MS)
    return () => clearTimeout(t)
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const keys: Record<string, () => void> = {
        ArrowUp: () => tune(stepFrom(number, 1)),
        ArrowDown: () => tune(stepFrom(number, -1)),
        ArrowRight: () => changeVolume(1),
        ArrowLeft: () => changeVolume(-1),
        m: toggleMute,
        p: power,
        Backspace: () => tune(previous),
      }
      const act = /^[0-9]$/.test(e.key)
        ? () => digit(Number(e.key))
        : keys[e.key]
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      if (act !== undefined && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        act()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className={styles.clicker}>
      <div className={styles.remote}>
        <span
          key={presses}
          className={styles.ir}
          data-blink={presses > 0}
          aria-hidden="true"
        />
        <div className={styles.remoteTop}>
          <button
            type="button"
            className={styles.powerKey}
            aria-pressed={on}
            onClick={power}
          >
            power
          </button>
          <button
            type="button"
            className={styles.muteKey}
            aria-pressed={muted}
            onClick={toggleMute}
          >
            mute
          </button>
        </div>
        <div className={styles.face}>
          <div className={styles.keypad}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => (
              <button key={d} type="button" onClick={() => digit(d)}>
                {d}
              </button>
            ))}
            <button
              type="button"
              className={styles.smallKey}
              onClick={() => tune(previous)}
            >
              prev ch
            </button>
            <button type="button" onClick={() => digit(0)}>
              0
            </button>
          </div>
          <div className={styles.rockers}>
            <div className={styles.rocker}>
              <button
                type="button"
                aria-label="Volume up"
                onClick={() => changeVolume(1)}
              >
                +
              </button>
              <span>vol</span>
              <button
                type="button"
                aria-label="Volume down"
                onClick={() => changeVolume(-1)}
              >
                −
              </button>
            </div>
            <div className={styles.rocker}>
              <button
                type="button"
                aria-label="Channel up"
                onClick={() => tune(stepFrom(number, 1))}
              >
                ▲
              </button>
              <span>ch</span>
              <button
                type="button"
                aria-label="Channel down"
                onClick={() => tune(stepFrom(number, -1))}
              >
                ▼
              </button>
            </div>
          </div>
        </div>
        <span className={styles.remoteBrand}>Remote</span>
      </div>
      <ul className={styles.listings} aria-label="Listings">
        {[...STATIONS].map(([n, { listing }]) => (
          <li key={n}>
            <button
              type="button"
              aria-current={n === number}
              onClick={() => tune(n)}
            >
              <b>{n}</b> {listing}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
