import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ROOM, useBroadcast } from '../broadcast'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'
import { bassHit, technoLoop } from '../techno'

import type { StoryProps } from '../story'

const CARTOONS = 2

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  hvRing: 0.6,
}

const drawn = (volume: number, regulated: boolean) => {
  const pull = regulated ? 0 : volume
  return {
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
  setSound,
}: StoryProps) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)
  const [track] = useState(speaker)
  const [hit] = useState(speaker)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const [regulated, setRegulated] = useState(false)

  useEffect(() => {
    let live = true
    setLoop(track)
    void Promise.all([technoLoop(), bassHit()]).then(([loopUrl, hitUrl]) => {
      if (live) {
        setSource(track, loopUrl)
        setSource(hit, hitUrl)
      } else {
        URL.revokeObjectURL(loopUrl)
        URL.revokeObjectURL(hitUrl)
      }
    })
    engine.applyControls({ ...START, ...drawn(0.8, false) })
    engine.setModSlots([])
    return () => {
      live = false
      for (const el of [track, hit]) {
        el.pause()
        URL.revokeObjectURL(el.src)
        engine.audioState.releaseMedia(el)
      }
      engine.audioState.routeMedia([], ROOM)
      engine.audioState.setVolume(1)
    }
  }, [engine, track, hit])

  useEffect(() => {
    engine.applyControls(drawn(volume, regulated))
    engine.audioState.setVolume(1.5 * volume ** 2)
  }, [engine, volume, regulated])

  const wire = () => {
    engine.audioState.routeMedia([track, hit], ROOM)
    setSound(true)
  }

  const toggleTrack = () => {
    wire()
    if (playing) track.pause()
    else void track.play().catch(() => {})
    setPlaying(!playing)
  }

  const thump = () => {
    wire()
    rewind(hit)
    void hit.play().catch(() => {})
  }

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <button type="button" aria-pressed={playing} onClick={toggleTrack}>
          {playing ? '⏸ Techno' : '▶ Techno'}
        </button>
        <button type="button" onClick={thump}>
          Bass hit
        </button>
      </div>
      <div className={`${styles.row} ${styles.choice}`}>
        <button
          type="button"
          aria-pressed={!regulated}
          onClick={() => setRegulated(false)}
        >
          Shared supply
        </button>
        <button
          type="button"
          aria-pressed={regulated}
          onClick={() => setRegulated(true)}
        >
          Regulated supply
        </button>
      </div>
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
