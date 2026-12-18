import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

// A family is the run of lower-case letters a control's name starts with:
// cfbGain and cfbHold are the frame store's, fbMix the camera loop's. An
// experiment that sets up one control of a family sets up the whole family.
const familyOf = (key: string) => /^[a-z]+/.exec(key)?.[0] ?? key

const FAMILY: ReadonlyMap<string, string> = new Map(
  CONTROL_KEYS.map(key => [key, familyOf(key)]),
)

// Each experiment's modulation ids sit in a range of their own on the bay, so
// a hit on one experiment never fires a slot another one patched.
const ID_RANGE = 1000

interface Part {
  // The controls the experiment has set off stock, so it can set them back.
  written: Set<ControlKey>
  mods: ModSlot[]
}

// The lab's one session: the engine's board, and the modulation every
// experiment has patched. An experiment is an editor over the board. It writes
// what it changes and unmounts when the reader leaves it, and what it set up
// stays on the set.
//
// The experiments were written to wear a whole look over a stock board, so
// each writes through a filter. A control set back to stock is let through
// only when the experiment set that control before, or when the same write
// sets up another control of its family. Everything else the reader built in
// other experiments stays as it was.
export class Session {
  private readonly parts = new Map<string, Part>()
  private readonly ids: string[] = []
  private engine: Engine | null = null
  private readonly editors = new Map<string, Engine>()

  attach(engine: Engine) {
    if (engine === this.engine) return
    this.engine = engine
    this.editors.clear()
    this.patchBay()
  }

  // Every control to stock and every patch cord out.
  startOver() {
    this.parts.clear()
    this.editors.clear()
    this.engine?.applyControls(DEFAULT_CONTROLS)
    this.patchBay()
  }

  editorFor(id: string): Engine {
    const engine = this.engine
    if (engine === null) throw new Error('the session has no engine')
    const made = this.editors.get(id)
    if (made !== undefined) return made
    const editor = new Proxy(engine, {
      get: (target, name) => {
        if (name === 'applyControls')
          return (patch: Partial<Controls>) =>
            target.applyControls(this.passed(id, patch))
        if (name === 'setModSlots')
          return (slots: ModSlot[]) => {
            this.partOf(id).mods = slots
            this.patchBay()
          }
        if (name === 'getModSlots') return () => this.partOf(id).mods
        if (name === 'fireMod')
          return (slot?: number, level?: number) => {
            const own = this.partOf(id).mods
            const base = this.base(id)
            if (slot !== undefined) target.fireMod(base + slot, level)
            else for (const s of own) target.fireMod(base + s.id, level)
          }
        const value: unknown = Reflect.get(target, name, target)
        return typeof value === 'function'
          ? (...args: unknown[]): unknown => Reflect.apply(value, target, args)
          : value
      },
    })
    this.editors.set(id, editor)
    return editor
  }

  private partOf(id: string) {
    let part = this.parts.get(id)
    if (part === undefined) {
      part = { written: new Set(), mods: [] }
      this.parts.set(id, part)
    }
    if (!this.ids.includes(id)) this.ids.push(id)
    return part
  }

  private base(id: string) {
    this.partOf(id)
    return (this.ids.indexOf(id) + 1) * ID_RANGE
  }

  private passed(id: string, patch: Partial<Controls>) {
    const { written } = this.partOf(id)
    const setUp = new Set<string>()
    for (const key of CONTROL_KEYS) {
      const value = patch[key]
      if (value !== undefined && value !== DEFAULT_CONTROLS[key])
        setUp.add(FAMILY.get(key)!)
    }
    const kept: Partial<Controls> = {}
    for (const key of CONTROL_KEYS) {
      const value = patch[key]
      if (value === undefined) continue
      const stock = value === DEFAULT_CONTROLS[key]
      if (stock && !written.has(key) && !setUp.has(FAMILY.get(key)!)) continue
      kept[key] = value
      if (stock) written.delete(key)
      else written.add(key)
    }
    return kept
  }

  private patchBay() {
    this.engine?.setModSlots(
      this.ids.flatMap(id => {
        const base = this.base(id)
        return this.partOf(id).mods.map(slot =>
          slot.bay === undefined
            ? { ...slot, id: base + slot.id }
            : {
                ...slot,
                id: base + slot.id,
                bay: { ...slot.bay, slot: base + slot.bay.slot },
              },
        )
      }),
    )
  }
}
