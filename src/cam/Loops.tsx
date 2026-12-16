import { useState } from 'react'

import { cameraBusShare } from '../ui/cameraLap'
import { SLIDER_BY_KEY, loopGroups } from '../ui/controls'
import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { KEYER_KNOBS } from './keyed'
import { Knob } from './Knob'
import { LOOP_PARTS } from './loopParts'

import type { ControlKey, Controls } from '../core/controls'
import type { LoopPlace, SliderDef } from '../ui/controls'
import type { KeyBy } from './keyed'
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

const MIX_KEY: Record<LoopPlace, ControlKey> = {
  camera: 'fbMix',
  mixer: 'cfbMix',
}

const cameraBusNote = (share: number) =>
  share === 0
    ? 'the A/B mix keeps the camera off the screen, so this loop has nothing to go round'
    : `the A/B mix shows the camera at ${Math.round(Math.abs(share) * 100)}%, which scales every lap of this loop; raise the gain to make it back`

const sliders = (place: LoopPlace, more: boolean) => {
  const all = loopGroups(place).flatMap(g => g.sliders)
  const main = MAIN[place].flatMap(k => all.filter(s => s.key === k))
  return more ? [...main, ...all.filter(s => !main.includes(s))] : main
}

const keyerSliders = (by: KeyBy, more: boolean): SliderDef[] =>
  [...KEYER_KNOBS[by].main, ...(more ? KEYER_KNOBS[by].more : [])].flatMap(
    k => SLIDER_BY_KEY.get(k) ?? [],
  )

export interface KeyerSwitch {
  by: KeyBy | null
  disabled: boolean
  note: string | null
  onSwitch: (by: KeyBy | null) => void
}

const KEY_CHOICES: (KeyBy | null)[] = [null, 'colour', 'person']

// One part of the set's feedback, whatever look is up: the camera loop, the
// mixer loop, or the keyer, which switches the camera onto B, cuts it by a
// colour or by the person in it, and fills what it cuts from the frame store.
// Each shows its main knobs, and the rest of them after `more knobs`. A knob
// moved here lands on top of the look, the same as one of the look's own.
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
  const off = part !== 'key' && props.controls[MIX_KEY[part]] === 0
  const shown = LOOP_PARTS.find(p => p.part === part) ?? LOOP_PARTS[0]!
  const defs =
    part === 'key'
      ? props.keyer.by === null
        ? []
        : keyerSliders(props.keyer.by, more)
      : sliders(part, more)
  return (
    <>
      <p className={styles.about}>
        {shown.name}: {shown.about}
      </p>
      {off ? (
        <p className={styles.about}>
          mix is at 0, so this loop is off until you turn mix up
        </p>
      ) : null}
      {part === 'camera' && !off && camBus !== 1 ? (
        <p className={styles.about}>{cameraBusNote(camBus)}</p>
      ) : null}
      {part === 'key' ? (
        <div className={styles.knob}>
          <span className={styles.knobName}>key</span>
          <span className={styles.choices}>
            {KEY_CHOICES.map(by => (
              <button
                key={by ?? 'off'}
                className={cx(
                  styles.choice,
                  props.keyer.by === by && styles.choiceOn,
                )}
                aria-pressed={props.keyer.by === by}
                disabled={props.keyer.disabled}
                onClick={() => props.keyer.onSwitch(by)}
              >
                {by ?? 'off'}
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
        {part === 'key' && props.keyer.by === null ? null : (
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

// The loop part each of the loop parts' keys sits in.
export const PART_OF_KEY: ReadonlyMap<string, LoopPart> = new Map([
  ...sliders('camera', true).map(s => [s.key, 'camera'] as const),
  ...sliders('mixer', true).map(s => [s.key, 'mixer'] as const),
  ...keyerSliders('colour', true).map(s => [s.key, 'key'] as const),
])

// The keys the loop parts can move, for a reset that leaves the look's other
// knobs alone.
export const LOOP_KEYS: ReadonlySet<string> = new Set(PART_OF_KEY.keys())
