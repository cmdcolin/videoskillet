import { useId } from 'react'

import { cx } from '../ui/cx'
import { presetLabelFor } from '../ui/presets'
import styles from './cam.module.css'
import { CloseIcon } from './icons'
import { Knob } from './Knob'
import { lookKnobs, lookLabel } from './looks'
import { LOOP_PARTS } from './loopParts'
import { LoopKnobs } from './Loops'
import { ShutterButton } from './Shutter'

import type { Controls } from '../core/controls'
import type { SliderDef } from '../ui/controls'
import type { Layers, Look } from './looks'
import type { LoopPart } from './loopParts'
import type { KeyerSwitch } from './Loops'
import type { Mode } from './Modes'

export interface SheetShutter {
  mode: Mode
  recording: boolean
  disabled: boolean
  onShutter: () => void
}

function Weight(props: {
  name: string
  weight: number
  onWeigh: (weight: number) => void
  onDrop?: () => void
}) {
  const pct = Math.round(props.weight * 100)
  const { onDrop } = props
  const id = useId()
  return (
    <div className={cx(styles.knob, styles.strength)}>
      <label htmlFor={id} className={styles.knobName}>
        {props.name}
      </label>
      <input
        id={id}
        className={styles.slider}
        type="range"
        min={0}
        max={100}
        value={pct}
        onChange={e => props.onWeigh(Number(e.target.value) / 100)}
      />
      <span className={styles.knobValue}>{pct}</span>
      {onDrop === undefined ? null : (
        <button
          className={styles.drop}
          aria-label={`take ${props.name} off`}
          onClick={() => onDrop()}
        >
          <CloseIcon />
        </button>
      )}
    </div>
  )
}

export type Part = 'look' | LoopPart

const PARTS: { part: Part; tab: string; name: string }[] = [
  { part: 'look', tab: 'preset', name: 'the preset' },
  ...LOOP_PARTS,
]

// Every knob the page has, one part at a time, over the controls so the
// picture stays where it is. The look's part holds its strength, the weight of
// each look stacked on it, and then every control any of them sets and the
// set's own few. The other parts are the two feedback loops and the colour
// key. `controls` is the board as the looks and the knobs make it; `tweaked`
// says whether a knob has moved off the looks, and `loopsTweaked` whether one
// of the loops' or the key's has.
export function Tune(props: {
  title: string
  look: Look | null
  layers: Layers
  part: Part
  controls: Controls
  tweaked: boolean
  loopsTweaked: boolean
  keyer: KeyerSwitch
  shutter: SheetShutter
  onStrength: (strength: number) => void
  onLayer: (name: string, weight: number) => void
  onDrop: (name: string) => void
  onKnob: (key: SliderDef['key'], value: number) => void
  onReset: () => void
  onResetLoops: () => void
  onPart: (part: Part) => void
  onClose: () => void
}) {
  const { look, layers, part } = props
  return (
    <section className={styles.sheet} aria-label="Tune the preset">
      <header className={styles.sheetHead}>
        <span className={styles.places} role="tablist" aria-label="Knobs">
          {PARTS.map(p => (
            <button
              key={p.part}
              role="tab"
              aria-selected={p.part === part}
              aria-label={p.name}
              className={cx(styles.place, p.part === part && styles.placeOn)}
              onClick={() => props.onPart(p.part)}
            >
              {p.tab}
            </button>
          ))}
        </span>
        <ShutterButton mini {...props.shutter} />
        <button
          className={styles.sheetClose}
          aria-label="close"
          onClick={() => props.onClose()}
        >
          <CloseIcon />
        </button>
      </header>
      <div className={styles.knobs}>
        {part === 'look' ? (
          <>
            <p className={styles.about}>{props.title}</p>
            {look === null ? null : (
              <Weight
                name={
                  Object.keys(layers).length > 0 ? lookLabel(look) : 'strength'
                }
                weight={look.strength}
                onWeigh={s => props.onStrength(s)}
              />
            )}
            {Object.entries(layers).map(([name, weight]) => (
              <Weight
                key={name}
                name={presetLabelFor(name)}
                weight={weight}
                onWeigh={w => props.onLayer(name, w)}
                onDrop={() => props.onDrop(name)}
              />
            ))}
            {lookKnobs(look, layers).map(def => (
              <Knob
                key={def.key}
                def={def}
                value={props.controls[def.key]}
                onChange={v => props.onKnob(def.key, v)}
              />
            ))}
            <div className={styles.sheetFoot}>
              <button
                className={styles.sheetButton}
                disabled={!props.tweaked}
                onClick={() => props.onReset()}
              >
                reset
              </button>
            </div>
          </>
        ) : (
          <LoopKnobs
            key={part}
            part={part}
            controls={props.controls}
            keyer={props.keyer}
            tweaked={props.loopsTweaked}
            onKnob={props.onKnob}
            onReset={props.onResetLoops}
          />
        )}
      </div>
    </section>
  )
}
