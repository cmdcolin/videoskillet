import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { CC_ROWS } from '../../core/gpu/captionrom'
import { pickup, usePlanes } from '../aerial'
import { CUTS, ROOM, SUFFIX, tvVideo } from '../broadcast'
import { useCableBox } from '../cablebox'
import { useDeck } from '../deck'
import { useGuide } from '../guide'
import { useLamp, useTraffic } from '../interference'
import styles from '../lab.module.css'
import {
  BROADCAST,
  FRINGE,
  HOME_TAPE,
  NEGATIVE_ZEBRA,
  PUBLIC_ACCESS_LOOP,
  SCRAMBLED,
  SCRAMBLED_INVERTED,
  SCRAMBLED_KEYED,
  SCRAMBLED_ROLLING,
  TIRED_TAPE,
  UHF_GHOSTS,
  wear,
} from '../looks'
import { glide, switchOff, switchOn } from '../power'
import { tuner } from '../tuner'
import captionsByCut from '../tvCaptions.json'
import { CableBox } from './cablebox'
import { Lamp } from './lamp'
import { Deck } from './vcr'

import type { ControlKey, Controls } from '../../core/controls'
import type { Ears } from '../aerial'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Tape } from '../tuner'

interface Station {
  look: Look
  tower: Ears
  snow: number
  mistune: number
  listing: string
  wired?: boolean
  guide?: boolean
}

const STATIONS: ReadonlyMap<number, Station> = new Map([
  [
    2,
    {
      look: BROADCAST,
      tower: { left: -0.5, right: 0.35 },
      snow: 0.08,
      mistune: 0,
      listing: 'Cartoons (clear signal)',
    },
  ],
  [
    3,
    {
      look: HOME_TAPE,
      tower: { left: 0, right: 0 },
      snow: 0,
      mistune: 0,
      listing: 'VCR (tape playing on channel 3)',
      wired: true,
    },
  ],
  [
    4,
    {
      look: TIRED_TAPE,
      tower: { left: -0.2, right: 0.65 },
      snow: 0,
      mistune: 0,
      listing: 'Commercials (worn tape)',
    },
  ],
  [
    5,
    {
      look: UHF_GHOSTS,
      tower: { left: -1.1, right: 0.1 },
      snow: 0.18,
      mistune: 0.2,
      listing: 'Classroom (UHF ghosts)',
    },
  ],
  [
    6,
    {
      look: BROADCAST,
      tower: { left: -0.35, right: 0.25 },
      snow: 0.05,
      mistune: 0,
      listing: 'Guide (listings crawl)',
      guide: true,
    },
  ],
  [
    7,
    {
      look: FRINGE,
      tower: { left: -0.9, right: 1.1 },
      snow: 0.35,
      mistune: 0.6,
      listing: 'Superman (weak fringe signal)',
    },
  ],
  [
    9,
    {
      look: NEGATIVE_ZEBRA,
      tower: { left: -0.35, right: 0.15 },
      snow: 0.02,
      mistune: -0.05,
      listing: 'Betty Boop (mixer feedback)',
    },
  ],
  [
    11,
    {
      look: PUBLIC_ACCESS_LOOP,
      tower: { left: 0.15, right: 0.95 },
      snow: 0.06,
      mistune: 0,
      listing: 'Public access (camera feedback)',
    },
  ],
  [
    13,
    {
      look: SCRAMBLED,
      tower: { left: -0.3, right: 0.45 },
      snow: 0.05,
      mistune: 0,
      listing: 'Premium (carrier-gate scrambler)',
    },
  ],
  [
    14,
    {
      look: SCRAMBLED_INVERTED,
      tower: { left: -0.6, right: 0.2 },
      snow: 0.04,
      mistune: 0,
      listing: 'Pay-per-view (inverted-video scrambler)',
    },
  ],
  [
    15,
    {
      look: SCRAMBLED_KEYED,
      tower: { left: -0.35, right: 0.5 },
      snow: 0.05,
      mistune: 0,
      listing: 'Movie channel (mode-switching scrambler)',
    },
  ],
  [
    16,
    {
      look: SCRAMBLED_ROLLING,
      tower: { left: -0.55, right: 0.4 },
      snow: 0.06,
      mistune: 0.05,
      listing: 'Subscription TV (sync replaced by data)',
    },
  ],
])

const FIRST = 2
const LAST = 16
const CHANNELS: readonly number[] = Array.from(
  { length: LAST - FIRST + 1 },
  (_, i) => FIRST + i,
)
const VOLUME_STEPS = 16
const START_VOLUME = 12
const READOUT_MS = 3000
const ENTRY_MS = 1800

interface Cue {
  t: number
  text: string
}

const CAPTIONS: ReadonlyMap<string, readonly Cue[]> = new Map(
  Object.entries(captionsByCut),
)

const cutName = (url: string) =>
  url.slice(url.lastIndexOf('/') + 1, url.length - SUFFIX.length)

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

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

const CABLED = { snow: 0, ghostGain: 0, ghostDelayUs: 1, buzzLevel: 0 }

function aerial(station: Station, ears: Ears) {
  const caught = station.wired === true ? CABLED : pickup(ears, station.tower)
  const lookGhost = station.look.patch.ghostGain ?? 0
  return {
    rfSnow: 1 - (1 - station.snow) * (1 - caught.snow),
    ghostGain: clamp(lookGhost + caught.ghostGain, -0.7, 0.7),
    ghostDelayUs:
      Math.abs(caught.ghostGain) > Math.abs(lookGhost)
        ? caught.ghostDelayUs
        : (station.look.patch.ghostDelayUs ?? caught.ghostDelayUs),
    buzzLevel: caught.buzzLevel,
  }
}

const reach = (station: Station | undefined, ears: Ears): Partial<Controls> =>
  station === undefined ? {} : aerial(station, ears)

const SETTLE_MS = 450
const WEAK = { rfSnow: 0.45, rfMistuneMHz: 1.6, vHold: 0.1, vFreqHz: 57.5 }
const OFF_AIR = { rfSnow: 1, rfMistuneMHz: 1.2, vHold: 0.1, vFreqHz: 57.5 }
const TUNE_IN = [0.05, 0.75] as const

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const either = () => (Math.random() < 0.5 ? -1 : 1)

const LOOSE: readonly (() => Partial<Controls>)[] = [
  () => ({ hDetuneHz: either() * between(60, 260) }),
  () => ({ tintDeg: either() * between(25, 70) }),
  () => ({ chromaGain: Math.random() < 0.4 ? 0 : between(1.8, 3) }),
  () => ({ crtConverge: either() * between(2, 5) }),
  () => ({
    crtPurity: between(0.8, 2),
    crtPurityX: between(0.2, 0.8),
    crtPurityY: between(0.2, 0.8),
  }),
  () => ({ vLin: either() * between(0.2, 0.45) }),
  () => ({ vFold: between(0.15, 0.35) }),
  () => ({ bendUs: either() * between(4, 10), bendShape: 2 }),
  () => ({ clipHz: between(0.4, 1.5), clipPoint: Math.floor(between(0, 5)) }),
]

const thumped = (): Partial<Controls> =>
  Math.random() < 0.3
    ? {}
    : LOOSE.toSorted(() => Math.random() - 0.5)
        .slice(0, Math.ceil(between(0, 3)))
        .reduce<Partial<Controls>>(
          (patch, loose) => ({ ...patch, ...loose() }),
          {},
        )

const JOLT_MS = 380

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
  ears,
  on,
  setOn,
  sound,
  setSound,
}: StoryProps) {
  const [number, setNumber] = useState<number>(FIRST)
  const [previous, setPrevious] = useState<number>(FIRST)
  const [entry, setEntry] = useState('')
  const [volume, setVolume] = useState(START_VOLUME)
  const [muted, setMuted] = useState(false)
  const [presses, setPresses] = useState(0)
  const wasOff = useRef(false)
  const [cornerShown, flashCorner] = useFlash(READOUT_MS)
  const [lineShown, flashLine] = useFlash(READOUT_MS)
  const [lineText, setLineText] = useState('')
  const [captioned, setCaptioned] = useState(false)
  const [faults, setFaults] = useState<Partial<Controls>>({})
  const [video] = useState(tvVideo)
  const [tapes] = useState(() => tuner(CUTS))
  const playing = useRef<Tape | null>(null)
  const aimed = useRef(ears)
  const steady = useRef<Partial<Controls>>({})
  const box = useCableBox(engine, on)
  const wired = STATIONS.get(number)?.wired === true
  const listening = on && STATIONS.has(number) && !wired
  usePlanes(engine, steady, listening)
  useTraffic(engine, listening)
  const lamp = useLamp(engine, listening)

  useEffect(() => {
    tapes.prime([...STATIONS.keys()])
    return () => tapes.dispose()
  }, [tapes])

  useEffect(() => {
    const station = STATIONS.get(number)
    const stops: (() => void)[] = []
    let tuned = true
    video.pause()
    if (on) {
      engine.setCaption(
        station === undefined ||
          station.wired === true ||
          station.guide === true
          ? ''
          : `${'\n'.repeat(CC_ROWS - 1)}${number}`,
      )
      engine.sendCaption('')
      steady.current = reach(station, aimed.current)
      const patch: Partial<Controls> = {
        cc: captioned ? 1 : 0,
        ...station?.look.patch,
        ...steady.current,
        ...(station === undefined ? {} : STATION_BUG),
        ...(station === undefined ? OFF_AIR : WEAK),
        ...box.controls,
        ...lamp.controls,
        ...faults,
      }
      wear(engine, { patch, mod: station?.look.mod })
      if (wasOff.current) {
        wasOff.current = false
        stops.push(
          ...switchOn(engine, {
            crtCutoff: patch.crtCutoff ?? DEFAULT_CONTROLS.crtCutoff,
            vSize: patch.vSize ?? DEFAULT_CONTROLS.vSize,
          }),
        )
      }
      const locked = {
        rfSnow: steady.current.rfSnow ?? 1,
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
      let cues: readonly Cue[] = []
      let next = 0
      let last = Number.NEGATIVE_INFINITY
      const caption = () => {
        const now = video.currentTime
        if (now < last || now - last > 2) {
          next = cues.findIndex(c => c.t >= now)
          next = next < 0 ? cues.length : next
        }
        for (; next < cues.length && cues[next]!.t <= now; next++) {
          engine.sendCaption(cues[next]!.text)
        }
        last = now
      }
      video.addEventListener('loadedmetadata', tuneIn, { once: true })
      video.addEventListener('playing', settle, { once: true })
      video.addEventListener('timeupdate', caption)
      stops.push(() => {
        video.removeEventListener('loadedmetadata', tuneIn)
        video.removeEventListener('playing', settle)
        video.removeEventListener('timeupdate', caption)
      })
      const tape = station === undefined ? undefined : tapes.take(number)
      tape?.then(
        t => {
          if (tuned) {
            const was = playing.current
            playing.current = t
            cues = CAPTIONS.get(cutName(t.url)) ?? []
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
      stops.push(...switchOff(engine))
    }
    return () => {
      tuned = false
      for (const stop of stops) stop()
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, number, video, tapes, on])

  const deck = useDeck(engine, video, on && wired)
  useGuide(engine, on && STATIONS.get(number)?.guide === true)

  useEffect(() => {
    aimed.current = ears
    const station = STATIONS.get(number)
    if (on && station !== undefined) {
      steady.current = reach(station, ears)
      engine.applyControls(steady.current)
    }
  }, [engine, ears, number, on])

  useEffect(() => {
    if (sound) engine.audioState.routeMedia([video], ROOM)
    video.muted = !sound || (wired && deck.transport !== 'play')
    engine.setSoundOut(sound && on)
  }, [engine, video, sound, on, wired, deck.transport])

  useEffect(() => {
    engine.audioState.setVolume(muted || !on ? 0 : gain(volume))
  }, [engine, muted, volume, on])

  useEffect(() => {
    engine.setTvDisplay(
      on
        ? {
            corner:
              entry !== '' ? `${entry}-` : cornerShown ? String(number) : '',
            line: muted ? 'MUTE' : lineShown ? lineText : '',
          }
        : { corner: '', line: '' },
    )
  }, [engine, on, entry, cornerShown, number, muted, lineShown, lineText])

  useEffect(() => {
    engine.applyControls({ cc: captioned ? 1 : 0 })
  }, [engine, captioned])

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
      const level = Math.max(0, Math.min(VOLUME_STEPS, volume + step))
      setMuted(false)
      setVolume(level)
      setLineText(volumeLine(level))
      flashLine()
    }
  }

  const thump = () => {
    const next = thumped()
    const station = STATIONS.get(number)
    const settled = {
      ...DEFAULT_CONTROLS,
      ...station?.look.patch,
      ...next,
    }
    setFaults(next)
    document.querySelector('canvas')?.animate(
      [
        { transform: 'translate(0, 0)' },
        {
          transform: `translate(${either() * 6}px, 4px) rotate(${either() * 0.6}deg)`,
        },
        { transform: `translate(${either() * 3}px, -2px)` },
        { transform: 'translate(0, 0)' },
      ],
      { duration: 260, easing: 'ease-out' },
    )
    if (on) {
      engine.applyControls({
        ...Object.fromEntries(
          Object.keys(faults)
            .filter((k): k is ControlKey => k in settled)
            .map(k => [k, settled[k]]),
        ),
        ...next,
      })
      glide(
        engine,
        {
          bendUs: either() * 40,
          hDetuneHz: either() * 900,
          vSize: settled.vSize * 0.92,
        },
        {
          bendUs: settled.bendUs,
          hDetuneHz: settled.hDetuneHz,
          vSize: settled.vSize,
        },
        JOLT_MS,
      )
    }
  }

  const toggleCaptions = () => {
    press()
    if (on) {
      setCaptioned(!captioned)
      setLineText(captioned ? 'CAPTIONS OFF' : 'CAPTIONS ON')
      flashLine()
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
        c: toggleCaptions,
        w: thump,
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
            <button type="button" aria-label="0" onClick={() => digit(0)}>
              0
            </button>
            <button
              type="button"
              className={styles.smallKey}
              aria-pressed={captioned}
              onClick={toggleCaptions}
            >
              cc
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
      <Deck {...deck} />
      <CableBox {...box} />
      <Lamp {...lamp} />
      <button type="button" className={styles.whack} onClick={thump}>
        whack the set
      </button>
    </div>
  )
}
