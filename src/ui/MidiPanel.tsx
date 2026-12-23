import { useState } from 'react'

import { ALL_SLIDERS, GROUPS } from './controls'
import { cx } from './cx'
import {
  ACTIONS,
  AUTOMAP_TARGETS,
  DEVICE_PROFILES,
  MOTION,
  STAB,
  actionLabel,
  controlOf,
  parseAction,
  presetTarget,
  targetLabel,
} from './midi'
import styles from './MidiPanel.module.css'
import { PanelSheet } from './PanelSheet'
import { PRESETS, presetLabel, waitsForHit } from './presets'
import ui from './ui.module.css'

import type { ActionTarget, BindTarget, MidiStatus } from './midi'
import type { useMidi } from './useMidi'

type Midi = ReturnType<typeof useMidi>

// "clean" is the reset, an empty patch that blendPresets never mixes in, so a
// knob on its weight would do nothing.
const MIXABLE = PRESETS.filter(
  p => Object.keys(p.patch).length > 0 && !waitsForHit(p),
)

// Everything a knob can take apart from a preset's mix, which has its own row.
const KNOB_TARGETS: BindTarget[] = [
  MOTION,
  STAB,
  ...ALL_SLIDERS.map(s => s.key),
]

function Wired({ midi }: { midi: Midi }) {
  const { armed, armedNote, learn, bpm, bindings, notes, pickups } = midi
  const [deviceName, setDeviceName] = useState(DEVICE_PROFILES[0]!.name)
  const device =
    DEVICE_PROFILES.find(d => d.name === deviceName) ?? DEVICE_PROFILES[0]!
  const [presetName, setPresetName] = useState(MIXABLE[0]!.name)
  const [action, setAction] = useState<ActionTarget>(ACTIONS[0]!.target)
  const [control, setControl] = useState<BindTarget>(MOTION)
  const presetArm = presetTarget(presetName)

  // A fixed order, so a row stays under the pointer as bindings come and go.
  const bound: BindTarget[] = [
    MOTION,
    STAB,
    ...MIXABLE.map(p => presetTarget(p.name)),
    ...ALL_SLIDERS.map(s => s.key),
  ].filter(t => bindings[t] !== undefined)
  const boundActions = ACTIONS.filter(a => notes[a.target] !== undefined)
  const stranded = Object.keys(pickups).length
  const isStranded = (t: BindTarget) => {
    const key = controlOf(t)
    return key !== null && pickups[key] !== undefined
  }

  const hint =
    learn !== null
      ? `turn a knob${learn.nextTarget === null ? '' : ` for ${targetLabel(learn.nextTarget)}`} — ${learn.done}/${learn.total} bound, esc to stop`
      : armedNote !== null
        ? `strike a pad or a key to take ${actionLabel(armedNote)} — esc to cancel`
        : armed !== null
          ? `move a knob to take ${targetLabel(armed)} — esc to cancel`
          : stranded > 0
            ? `${stranded} knob${stranded === 1 ? '' : 's'} out of step with the board — sweep each through its value to pick it up`
            : 'pick something below, press its ⚟, then move a knob. A slider’s ⋮ menu has the same ⚟.'
  const waiting =
    learn !== null || armed !== null || armedNote !== null || stranded > 0

  return (
    <>
      <div className={waiting ? styles.waiting : styles.hint}>{hint}</div>

      {learn === null ? (
        <div className={styles.row}>
          <select
            className={styles.device}
            value={deviceName}
            onChange={e => setDeviceName(e.target.value)}
          >
            {DEVICE_PROFILES.map(d => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
          <button
            className={styles.btn}
            title="Bind this device's knobs by CC number, in order: the motion amount first, then the controls in signal-path order. Replaces every knob binding you have."
            onClick={() => midi.autoMap(device)}
          >
            auto-map {Math.min(device.ccs.length, AUTOMAP_TARGETS.length)}
          </button>
          <button
            className={styles.btn}
            title="Works on any controller whatever its CC numbers: sweep each knob once, left to right, and each takes the next control. Replaces every knob binding you have."
            onClick={() => midi.learnSequence()}
          >
            learn in order
          </button>
        </div>
      ) : (
        <button className={styles.btn} onClick={() => midi.stopLearn()}>
          stop learning — keep the {learn.done} bound so far
        </button>
      )}

      <div className={styles.row}>
        <select
          className={styles.select}
          aria-label="control to put on a knob"
          value={control}
          onChange={e =>
            setControl(
              KNOB_TARGETS.find(t => t === e.target.value) ?? KNOB_TARGETS[0]!,
            )
          }
        >
          <option value={MOTION}>{targetLabel(MOTION)}</option>
          <option value={STAB}>{targetLabel(STAB)}</option>
          {GROUPS.map(g => (
            <optgroup key={g.name} label={g.name}>
              {g.sliders.map(s => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          className={armed === control ? styles.btnOn : styles.btn}
          title="Put this control on a knob."
          onClick={() => midi.toggleArm(control)}
        >
          ⚟ knob
        </button>
      </div>

      <div className={styles.row}>
        <select
          className={styles.select}
          value={presetName}
          onChange={e => setPresetName(e.target.value)}
        >
          {MIXABLE.map(p => (
            <option key={p.name} value={p.name}>
              {presetLabel(p)}
            </option>
          ))}
        </select>
        <button
          className={armed === presetArm ? styles.btnOn : styles.btn}
          title="Put this preset's mix amount on a knob. One knob then moves everything the preset touches."
          onClick={() => midi.toggleArm(presetArm)}
        >
          ⚟ preset mix
        </button>
      </div>

      <div className={styles.row}>
        <select
          className={styles.select}
          value={action}
          onChange={e =>
            setAction(parseAction(e.target.value) ?? ACTIONS[0]!.target)
          }
        >
          {ACTIONS.map(a => (
            <option key={a.target} value={a.target}>
              {a.label}
            </option>
          ))}
        </select>
        <button
          className={armedNote === action ? styles.btnOn : styles.btn}
          title="Put this gesture on a pad or a key."
          onClick={() => midi.toggleArmNote(action)}
        >
          ⚟ pad
        </button>
      </div>
      <div className={styles.hint}>
        {boundActions.length === 0
          ? 'with no pad bound, any note fires the whole bay. Bind one and only the pads listed below fire.'
          : 'notes fire only the pads listed below.'}
      </div>

      <div className={styles.row}>
        <span className={bpm === null ? styles.quiet : styles.clock}>
          {bpm === null ? '♩ no clock' : `♩ ${bpm.toFixed(1)}`}
        </span>
        <span className={styles.hint}>
          ♩ in a rate control’s ⋮ locks it to the beat
        </span>
      </div>

      {bound.length === 0 && boundActions.length === 0 ? null : (
        <>
          <div className={styles.list}>
            {bound.map(t => {
              const b = bindings[t]
              return b === undefined ? null : (
                <div key={t} className={styles.bound}>
                  <span
                    className={
                      isStranded(t) ? styles.strandedName : styles.boundName
                    }
                  >
                    {targetLabel(t)}
                  </span>
                  <span className={styles.cc}>
                    CC{b.controller}
                    {b.channel === 0 ? '' : ` ch${b.channel + 1}`}
                  </span>
                  <button
                    className={styles.drop}
                    title={`take ${targetLabel(t)} off its knob`}
                    aria-label={`unbind ${targetLabel(t)}`}
                    onClick={() => midi.clearBinding(t)}
                  >
                    ×
                  </button>
                </div>
              )
            })}
            {boundActions.map(a => {
              const b = notes[a.target]
              return b === undefined ? null : (
                <div key={a.target} className={styles.bound}>
                  <span className={styles.boundName}>{a.label}</span>
                  <span className={styles.cc}>
                    note {b.note}
                    {b.channel === 0 ? '' : ` ch${b.channel + 1}`}
                  </span>
                  <button
                    className={styles.drop}
                    title={`take ${a.label} off its pad`}
                    aria-label={`unbind ${a.label}`}
                    onClick={() => midi.clearNote(a.target)}
                  >
                    ×
                  </button>
                </div>
              )
            })}
          </div>
          <button className={styles.danger} onClick={() => midi.clearAll()}>
            clear all {bound.length + boundActions.length} bindings
          </button>
        </>
      )}
    </>
  )
}

// The masthead button for the wire. The status stays on it because a stranded
// knob does nothing until swept and nothing else on screen says so.
export function MidiButton(props: { midi: Midi; onOpen: () => void }) {
  const { midi } = props
  const stranded = Object.keys(midi.pickups).length
  const note = midiTabNote(midi.status, stranded)

  return (
    <button
      className={cx(
        ui.solid,
        stranded > 0
          ? styles.tabWaiting
          : midi.status === 'ready' && styles.tabOn,
        (midi.status === 'idle' || midi.status === 'unsupported') &&
          styles.tabIdle,
      )}
      title={
        midi.status === 'ready'
          ? stranded > 0
            ? `${stranded} bound knob${stranded === 1 ? ' is' : 's are'} out of step with the board and doing nothing until you sweep each through its value`
            : 'the knobs and pads you have bound, and the clock on the wire'
          : 'play the board from a MIDI controller: bind any control to a knob, and gestures to pads'
      }
      onClick={props.onOpen}
    >
      midi
      {note === null ? null : <span className={styles.tabNote}>{note}</span>}
    </button>
  )
}

// CROSS_REPO_SYNC(midi-tab-note)
function midiTabNote(status: MidiStatus, stranded: number): string | null {
  if (status === 'ready') return stranded > 0 ? `${stranded} waiting` : null
  if (status === 'unsupported') return 'n/a'
  if (status === 'denied') return 'refused'
  if (status === 'requesting') return 'asking…'
  return null
}
// CROSS_REPO_SYNC_END(midi-tab-note)

// The MIDI setup, in the sidebar's place. The sliders' own ⚟ are hidden while
// it is up, which is why it carries a control picker of its own.
export function MidiSheet(props: { midi: Midi; onClose: () => void }) {
  const { midi } = props
  return (
    <PanelSheet title="MIDI" label="midi" onClose={props.onClose}>
      <div className={styles.body}>
        {midi.status === 'ready' ? (
          <Wired midi={midi} />
        ) : midi.status === 'unsupported' ? (
          <div className={styles.hint}>
            this browser has no Web MIDI — try Chrome or Edge.
          </div>
        ) : (
          <div className={styles.row}>
            {/* Focus lands on the button that does the work, not on the close
                that comes first in the markup. */}
            <button className={styles.btn} autoFocus onClick={midi.enable}>
              connect a controller
            </button>
            <span className={styles.hint}>
              {midi.status === 'denied'
                ? 'the browser refused — allow MIDI for this site and try again'
                : 'the browser will ask once, then remember'}
            </span>
          </div>
        )}
      </div>
    </PanelSheet>
  )
}
