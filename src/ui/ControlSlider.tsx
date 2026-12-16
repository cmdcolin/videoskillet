import { DEFAULT_CONTROLS } from '../core/controls'
import { NEEDS, needMet, sliderFor } from './controls'
import {
  useControlReading,
  useControlsApi,
  useControlValue,
} from './ControlsContext'
import { withUnit } from './format'
import { SYNCABLE_KEYS } from './midi'
import { ModRowEditor } from './ModRowEditor'
import { modPatch } from './modSlots'
import { useModSlotsApi } from './ModSlotsContext'
import { rowClaim } from './rollMod'
import { Slider } from './Slider'

import type { ControlKey } from '../core/controls'
import type { SliderDef, SliderNeed } from './controls'
import type { ControlsApi } from './ControlsContext'

const SYNCABLE_SET = new Set<ControlKey>(SYNCABLE_KEYS)

// One control row. A component, not a render function, so building it costs a
// props object: the panel holds 121 rows and mounts about six, and the render
// function did every row's gate lookup and accessory allocation per write.
export function ControlSlider(props: {
  slider: SliderDef
  // Gates already announced by the group's banner, so the row skips its own
  // copy of the same note.
  muted?: ReadonlySet<ControlKey>
}) {
  const api = useControlsApi()
  const mod = useModSlotsApi()
  const s = props.slider
  const modOpen = mod.editing.has(s.key)
  const need = NEEDS[s.key]
  // Two subscriptions, and the row re-renders when either changes and at no
  // other time.
  const value = useControlValue(s.key)
  // Whether the gate is closed at all, as opposed to whether this row is the
  // one that says so: a banner-muted row is still inert, and offering to
  // modulate a control whose path is shut would start an LFO nothing can show.
  const inert = useControlReading(c => need !== undefined && !needMet(need, c))
  const unmet =
    need !== undefined && inert && props.muted?.has(need.key) !== true
  const slot = mod.modFor(s.key)
  // What this row would patch if asked, and null on a row that may not ask —
  // the view controls, and a strobe that is not already running. rollMod owns
  // both rules, so the button and the roll beside it cannot drift apart.
  const claim = rowClaim(s, value)
  return (
    <Slider
      label={s.label}
      unit={s.unit}
      min={s.min}
      max={s.max}
      step={s.step}
      value={api.lockedValue(s.key) ?? value}
      defaultValue={DEFAULT_CONTROLS[s.key]}
      onChange={v => api.writeControl(s.key, v)}
      onReset={() => api.resetControl(s.key)}
      resetSeconds={api.resetSeconds}
      onBegin={() => api.beginHand()}
      choices={s.choices}
      curve={s.curve}
      redline={s.redline}
      vernier={s.vernier}
      help={s.help}
      needs={unmet ? needsNote(need, api) : undefined}
      inert={inert}
      favorite={{
        on: api.favorites.has(s.key),
        onToggle: () => api.toggleFavorite(s.key),
      }}
      midi={
        api.midiReady
          ? {
              label: api.bindLabel(s.key),
              armed: api.armed === s.key,
              pickup: api.pickup(s.key),
              onArm: () => api.toggleArm(s.key),
            }
          : undefined
      }
      sync={
        api.midiReady && SYNCABLE_SET.has(s.key)
          ? {
              label: api.syncLabel(s.key),
              live: api.clockLive,
              onCycle: () => api.cycleSync(s.key),
            }
          : undefined
      }
      // Not offered on a row whose gate is shut, and not on a choice control:
      // stepping a mode enum with an LFO picks tubes nobody asked for.
      //
      // Unless it is already routed — a preset, a link or a since-closed gate
      // can all leave one there, and hiding the badge on those rows hid the only
      // way to see what is driving the control or to hand the slot back. The
      // rule is about what may be *claimed*, not about what may be shown.
      mod={
        slot !== null || (!inert && s.choices === undefined && claim !== null)
          ? {
              patch: slot === null ? null : modPatch(slot, mod.bpm, mod.master),
              // Running, as opposed to merely patched. The badge is the switch
              // and this is what it reads.
              on: slot?.on === true,
              open: modOpen,
              // The one-click park, from the row you are already looking at. It
              // keeps the source, rate and depth — the point of it is that the
              // wobble comes back exactly as you dialed it.
              onToggleOn: () => {
                if (slot !== null) mod.setSlotOn(s.key, !slot.on)
              },
              onOpenChange: open => {
                // Claim on open, so the first press already moves the picture
                // rather than handing over an editor with nothing patched into
                // it. Handing the slot back is the remove button, one click
                // away — a claim you can see and undo beats a form to fill in.
                if (open && slot === null && claim !== null) {
                  mod.setSlotForKey(s.key, claim)
                }
                mod.setEditing(s.key, open)
              },
              onRemove: () => mod.setSlotForKey(s.key, null),
            }
          : undefined
      }
      modEditor={
        modOpen ? <ModRowEditor controlKey={s.key} claim={claim} /> : undefined
      }
    />
  )
}

// The note under an inert control, and the one-click fix for its gate.
function needsNote(need: SliderNeed, api: ControlsApi) {
  const prereq = sliderFor(need.key)
  return {
    hint: need.hint,
    title: `does nothing until "${prereq.label}" moves — click to set it to ${withUnit(String(need.fix), prereq.unit)}`,
    onFix: () => api.writeControl(need.key, need.fix),
  }
}
