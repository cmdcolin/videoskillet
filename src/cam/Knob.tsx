import { snapToStep } from '../ui/controls'
import { cx } from '../ui/cx'
import { readingOf } from '../ui/format'
import { fromTravel, toTravel } from '../ui/travel'
import styles from './cam.module.css'
import { knobName } from './knobNames'

import type { SliderDef } from '../ui/controls'

const TRAVEL = 1000

export function Knob(props: {
  def: SliderDef
  value: number
  onChange: (v: number) => void
}) {
  const { def, value } = props
  const t = Math.round(toTravel(def, value) * TRAVEL)
  return def.choices !== undefined ? (
    <div className={styles.knob} title={def.label}>
      <span className={styles.knobName}>{knobName(def)}</span>
      <span className={styles.choices}>
        {def.choices.map((c, i) => (
          <button
            key={c}
            className={cx(
              styles.choice,
              Math.round(value) === i && styles.choiceOn,
            )}
            aria-pressed={Math.round(value) === i}
            onClick={() => props.onChange(i)}
          >
            {c}
          </button>
        ))}
      </span>
    </div>
  ) : (
    <label className={styles.knob} title={def.label}>
      <span className={styles.knobName}>{knobName(def)}</span>
      <input
        className={styles.slider}
        type="range"
        min={0}
        max={TRAVEL}
        value={t}
        aria-valuetext={readingOf(value, def.step, def.unit)}
        onChange={e =>
          props.onChange(
            snapToStep(def, fromTravel(def, Number(e.target.value) / TRAVEL)),
          )
        }
      />
      <span className={styles.knobValue}>
        {readingOf(value, def.step, def.unit)}
      </span>
    </label>
  )
}
