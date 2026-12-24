import { useEffect, useRef, useState } from 'react'

import { clamp01 } from '../../core/math'
import { Button, ToggleButtonGroup } from '../../ui/LabDiagram'
import { BENDER_TUNES, reportPlayer } from '../benderTunes'
import { Changed } from '../Changed'
import { BENDER, withDrums } from '../drumMachine'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import styles from '../lab.module.css'
import { labApi } from '../labApi'
import { wear } from '../looks'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { XYPad } from '../XYPad'

import type { Engine } from '../../core/gpu/pipeline'
import type { Drum } from '../bender'
import type { Drums } from '../drumMachine'
import type { BenderApi } from '../labApi'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis, PadPoint } from '../XYPad'

const SHARE = numberCodec(0, 1)
const AT = pointCodec(SHARE, SHARE)
const TUNE = slugCodec(BENDER_TUNES.map(t => t.id))

// The pad runs over bender's own, from 0 to 1 each way, and turns several
// controls at once. The key only satisfies the pad, which reads no control.
const axis = (low: string, high: string): PadAxis => ({
  key: 'chromaGain',
  low,
  high,
  min: 0,
  max: 1,
  step: 0.01,
})

const homeOf = (tune: number): PadPoint => {
  const [x, y] = BENDER_TUNES[tune]!.start
  return { x, y }
}

// The kit's drums a hand can strike over the beat.
const DRUMS: readonly { name: string; drum: Drum }[] = [
  { name: 'Kick', drum: 'kick' },
  { name: 'Clap', drum: 'clap' },
]

// A rewind this short is over in two frames. One takes the place of a longer
// one, which is how a held stutter stops.
const BLIP = 0.034

// bender's own throws, each with what it does to the picture while it is held.
const throwsOn = (engine: Engine, drums: Drums): readonly Throw[] => [
  {
    name: 'Stutter',
    key: 'a',
    peak: {},
    frames: 2,
    hold: () => {
      const release = drums.bender.hold('stutter')
      const seconds = Math.max(drums.stepSeconds() ?? 0.12, 0.07)
      engine.rewind({ seconds, repeats: 200 })
      return () => {
        release()
        engine.rewind({ seconds: BLIP })
      }
    },
  },
  {
    name: 'Brake',
    key: 's',
    peak: { vFreqHz: 57.5, vHold: 0.1, tbStickNs: 6000 },
    frames: 60,
    hold: () => drums.bender.hold('stop'),
  },
  {
    name: 'Pull the batteries',
    key: 'd',
    peak: { vSize: 0.35, hvSagUs: 60, rfSnow: 0.6 },
    frames: 24,
    hold: () => drums.bender.hold('unplug'),
  },
]

export const BenderPanel = withDrums(function BenderBooth({
  engine,
  onWhack,
  onSoundFile,
  drums,
}: StoryProps & { drums: Drums }) {
  const { bender } = drums
  const [chosen, setChosen] = useHashState('tune', TUNE, 0)
  const tune = BENDER_TUNES[chosen]!
  const [at, setAt] = useHashState('pad', AT, homeOf(chosen))
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () => reopened && !holds(engine.getControls(), tune.look(at.x, at.y).patch),
  )
  const playing = drums.playing === BENDER

  const pick = (index: number) => {
    setChosen(index)
    setAt(homeOf(index))
    if (lost) engine.applyControls(STORE_AT_REST)
    setLost(false)
  }
  const [take, setTake] = useState(0)
  // The look goes back on where the pad stands.
  const putBack = () => {
    engine.applyControls(STORE_AT_REST)
    setLost(false)
    setTake(n => n + 1)
  }
  const move = (to: PadPoint) => {
    setLost(false)
    setAt(to)
  }

  useEffect(() => {
    bender.put({ tune: tune.id, at })
    wear(engine, tune.look(at.x, at.y))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [tune, at, take])

  // Every tune has the Stutter, which goes back over frames kept before it.
  useEffect(() => engine.armRewind(), [engine])

  const rewinds = tune.rewinds === true
  useEffect(() => {
    const play = reportPlayer(engine, rewinds)
    const stop = bender.onReport(play)
    return () => {
      stop()
      play(null)
    }
  }, [engine, bender, rewinds])

  // The engine is fetched on the first press, and its first report says that
  // the sound has begun.
  const [sounding, setSounding] = useState(() => bender.now() !== null)
  useEffect(
    () => bender.onReport(report => setSounding(report !== null)),
    [bender],
  )

  const strike = (drum: Drum) => {
    if (!playing) drums.toggleTrack(BENDER)
    bender.strike(drum)
  }
  useEffect(() => onWhack(drums.thump))
  useEffect(() => onSoundFile(drums.openOwn))

  const live = useRef({ pick, move, drums, tune, at })
  useEffect(() => {
    live.current = { pick, move, drums, tune, at }
  })
  useEffect(() => {
    const play = () => {
      if (live.current.drums.playing !== BENDER)
        live.current.drums.toggleTrack(BENDER)
    }
    const verbs: BenderApi = {
      describe: () => ({
        tunes: BENDER_TUNES.map(t => ({
          slug: t.id,
          name: t.name,
          across: t.across,
          up: t.up,
          picture: t.picture,
        })),
        tune: live.current.tune.id,
        pad: live.current.at,
        playing: live.current.drums.playing === BENDER,
        link: live.current.drums.bender.link(),
      }),
      play: slug => {
        if (slug !== undefined) {
          const index = BENDER_TUNES.findIndex(t => t.id === slug)
          if (index < 0)
            throw new Error(
              `No tune "${slug}": tunes are ${BENDER_TUNES.map(t => t.id).join(', ')}`,
            )
          live.current.pick(index)
        }
        play()
      },
      stop: () => live.current.drums.stop(),
      pad: (x, y) => live.current.move({ x: clamp01(x), y: clamp01(y) }),
      strike: drum => live.current.drums.bender.strike(drum),
    }
    labApi.bender = verbs
    return () => {
      if (labApi.bender === verbs) labApi.bender = undefined
    }
  }, [])

  return (
    <div className={styles.booth}>
      <div className={styles.drumKeys}>
        <button
          type="button"
          className={styles.playKey}
          onClick={() => (playing ? drums.stop() : drums.toggleTrack(BENDER))}
        >
          {!playing
            ? 'Play'
            : sounding
              ? 'Stop the sound'
              : 'Loading the sound…'}
        </button>
        {DRUMS.map(({ name, drum }) => (
          <button
            key={drum}
            type="button"
            className={styles.playKey}
            onClick={() => strike(drum)}
          >
            {name}
          </button>
        ))}
      </div>
      <ToggleButtonGroup
        label="Tune"
        options={BENDER_TUNES.map(t => t.name)}
        value={lost ? -1 : chosen}
        onChange={pick}
      />
      {lost ? <Changed onPutBack={putBack} /> : null}
      <p className={styles.stickHint}>In the picture, {tune.picture}.</p>
      <XYPad
        label="Bend the sound and the picture"
        x={axis('steady', tune.across)}
        y={axis('steady', tune.up)}
        at={at}
        home={homeOf(chosen)}
        onMove={move}
      />
      <Throws engine={engine} throws={throwsOn(engine, drums)} />
      <div className={styles.row}>
        <Button
          type="button"
          disabled={!sounding}
          onClick={() => window.open(bender.link(), '_blank', 'noopener')}
        >
          Open this sound in Bender
        </Button>
      </div>
    </div>
  )
})
