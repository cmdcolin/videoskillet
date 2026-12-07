import { useState } from 'react'

import { cameraBusShare } from '../ui/cameraLap'
import { SLIDER_BY_KEY, loopGroups } from '../ui/controls'
import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { KEYER_KNOBS } from './keyed'
import { Knob } from './Knob'
import { lookKnobs } from './looks'
import { LOOP_PARTS } from './loopParts'

import type { ControlKey, Controls } from '../core/controls'
import type { LoopPlace, SliderDef } from '../ui/controls'
import type { Layers, Look } from './looks'
import type { LoopPart } from './loopParts'

// The knobs that do most of each loop's work, in the order a hand reaches for
// them: how much returns, how hard, and where each lap lands.
const MAIN: Record<LoopPlace, ControlKey[]> = {
  camera: ['fbMix', 'fbGain', 'fbZoom', 'fbRotateDeg', 'fbShiftX', 'fbShiftY'],
  mixer: [
    'cfbMix',
    'cfbGain',
    'cfbDelayUs',
    'cfbLines',
    'cfbTrail',
    'cfbServoUs',
  ],
}

const LOOP_PLACES: LoopPlace[] = ['camera', 'mixer']

const cameraBusNote = (share: number) =>
  share === 0
    ? 'the A/B mix keeps the camera off the screen, so this loop has nothing to go round'
    : `the A/B mix shows the camera at ${Math.round(Math.abs(share) * 100)}%, which scales every lap of this loop; raise the gain to make it back`

const sliders = (place: LoopPlace, more: boolean) => {
  const all = loopGroups(place).flatMap(g => g.sliders)
  const main = MAIN[place].flatMap(k => all.filter(s => s.key === k))
  return more ? [...main, ...all.filter(s => !main.includes(s))] : main
}

const keyerSliders = (more: boolean): SliderDef[] =>
  [...KEYER_KNOBS.main, ...(more ? KEYER_KNOBS.more : [])].flatMap(
    k => SLIDER_BY_KEY.get(k) ?? [],
  )

export interface KeyerSwitch {
  on: boolean
  disabled: boolean
  note: string | null
  onSwitch: (on: boolean) => void
}

// One part of the set's feedback, whatever look is up: the camera loop, the
// mixer loop, or the chroma keyer, which switches the camera onto B and fills
// what it cuts from the frame store. Each shows its main knobs, and the rest
// of them after `more knobs`. A knob moved here lands on top of the look, the
// same as one of the look's own.
export function LoopKnobs(props: {
  part: LoopPart
  controls: Controls
  keyer: KeyerSwitch
  tweaked: boolean
  onKnob: (key: ControlKey, value: number) => void
  onReset: () => void
}) {
  const { part } = props
  const [more, setMore] = useState(false)
  const camBus = cameraBusShare(props.controls)
  const shown = LOOP_PARTS.find(p => p.part === part) ?? LOOP_PARTS[0]!
  const defs =
    part === 'key'
      ? props.keyer.on
        ? keyerSliders(more)
        : []
      : sliders(part, more)
  return (
    <>
      <p className={styles.about}>
        {shown.name}: {shown.about}
      </p>
      {part === 'camera' && camBus !== 1 ? (
        <p className={styles.about}>{cameraBusNote(camBus)}</p>
      ) : null}
      {part === 'key' ? (
        <div className={styles.knob}>
          <span className={styles.knobName}>key</span>
          <span className={styles.choices}>
            {[false, true].map(on => (
              <button
                key={String(on)}
                className={cx(
                  styles.choice,
                  props.keyer.on === on && styles.choiceOn,
                )}
                aria-pressed={props.keyer.on === on}
                disabled={props.keyer.disabled}
                onClick={() => props.keyer.onSwitch(on)}
              >
                {on ? 'on' : 'off'}
              </button>
            ))}
          </span>
        </div>
      ) : null}
      {part === 'key' && props.keyer.note !== null ? (
        <p className={styles.about}>{props.keyer.note}</p>
      ) : null}
      {defs.map(def => (
        <Knob
          key={def.key}
          def={def}
          value={props.controls[def.key]}
          onChange={v => props.onKnob(def.key, v)}
        />
      ))}
      <div className={styles.sheetFoot}>
        {part === 'key' && !props.keyer.on ? null : (
          <button
            className={styles.sheetButton}
            aria-pressed={more}
            onClick={() => setMore(!more)}
          >
            {more ? 'fewer knobs' : 'more knobs'}
          </button>
        )}
        <button
          className={styles.sheetButton}
          disabled={!props.tweaked}
          onClick={() => props.onReset()}
        >
          reset
        </button>
      </div>
    </>
  )
}

// The keys the loop parts can move, for a reset that leaves the look's other
// knobs alone.
export const LOOP_KEYS: ReadonlySet<string> = new Set([
  ...LOOP_PLACES.flatMap(place => sliders(place, true).map(s => s.key)),
  ...keyerSliders(true).map(s => s.key),
])

// The look part's reset clears every knob it shows and every knob no loop part
// shows, and leaves the loops' own knobs to their reset.
export const lookResetKeeps = (look: Look | null, layers: Layers) => {
  const shown = new Set<string>(lookKnobs(look, layers).map(def => def.key))
  return (key: string) => LOOP_KEYS.has(key) && !shown.has(key)
}
