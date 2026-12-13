import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ROOM, useBroadcast } from '../broadcast'
import { ChoiceGroup } from '../ChoiceGroup'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'
import { bassHit, breakbeatLoop, technoLoop } from '../techno'

import type { StoryProps } from '../story'

const CARTOONS = 2

const TRACKS = [
  { name: 'Techno', make: technoLoop },
  { name: 'Breakbeat', make: breakbeatLoop },
] as const

const BRIGHT_SAG_US = 7

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  hvRing: 0.6,
  hvSagUs: BRIGHT_SAG_US,
}

const drawn = (volume: number, regulated: boolean) => {
  const pull = regulated ? 0 : volume
  return {
    hvSagUs: regulated ? 0 : BRIGHT_SAG_US,
    audioSagUs: 10 * pull,
    audioLoad: 1.9 * pull,
    audioBendUs: 10 * pull,
  }
}

const speaker = () => {
  const el = new Audio()
  el.preload = 'auto'
  return el
}

const setLoop = (el: HTMLAudioElement) => {
  el.loop = true
}

const setSource = (el: HTMLAudioElement, url: string) => {
  el.src = url
}

const rewind = (el: HTMLAudioElement) => {
  el.currentTime = 0
}

export function WarblePanel({
  engine,
  showPicture,
  showPortrait,
  on,
  setSound,
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)
  const [tracks] = useState(() => TRACKS.map(speaker))
  const [hit] = useState(speaker)
  const [playing, setPlaying] = useState<number | null>(null)
  const [started, setStarted] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const [regulated, setRegulated] = useState(false)

  useEffect(() => {
    let live = true
    for (const el of tracks) setLoop(el)
    void Promise.all([...TRACKS.map(t => t.make()), bassHit()]).then(urls => {
      const els = [...tracks, hit]
      urls.forEach((url, i) => {
        if (live) setSource(els[i]!, url)
        else URL.revokeObjectURL(url)
      })
    })
    engine.applyControls({ ...START, ...drawn(0.8, false) })
    engine.setModSlots([])
    return () => {
      live = false
      for (const el of [...tracks, hit]) {
        el.pause()
        URL.revokeObjectURL(el.src)
        engine.audioState.releaseMedia(el)
      }
      engine.audioState.routeMedia([], ROOM)
      engine.audioState.setVolume(1)
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [tracks, hit])

  useEffect(() => {
    engine.applyControls(drawn(volume, regulated))
  }, [engine, volume, regulated])

  useEffect(() => {
    engine.audioState.setVolume(on ? 1.5 * volume ** 2 : 0)
  }, [engine, volume, on])

  const wire = () => {
    engine.audioState.routeMedia([...tracks, hit], ROOM)
    setSound(true)
  }

  const toggleTrack = (i: number) => {
    wire()
    setStarted(true)
    tracks.forEach(el => el.pause())
    if (playing === i) setPlaying(null)
    else {
      rewind(tracks[i]!)
      void tracks[i]!.play().catch(() => {})
      setPlaying(i)
    }
  }

  const thump = () => {
    wire()
    rewind(hit)
    void hit.play().catch(() => {})
  }

  return (
    <div className={styles.booth}>
      {started ? null : (
        <p className={styles.cue}>
          Press ▶ Techno with the sound on. Every kick drum bends the picture.
        </p>
      )}
      <div className={styles.row}>
        {TRACKS.map(({ name }, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={playing === i}
            className={
              started ? undefined : i === 0 ? styles.calling : undefined
            }
            onClick={() => toggleTrack(i)}
          >
            {playing === i ? `⏸ ${name}` : `▶ ${name}`}
          </button>
        ))}
        <button type="button" onClick={thump}>
          Bass hit
        </button>
      </div>
      <ChoiceGroup
        label="Power supply"
        options={['Shared supply', 'Regulated supply']}
        value={regulated ? 1 : 0}
        onChange={v => setRegulated(v === 1)}
      />
      <label>
        Volume
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={e => setVolume(Number(e.currentTarget.value))}
        />
      </label>
    </div>
  )
}
