import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

// Each experiment's modulation ids sit in a range of their own on the bay, so
// a hit on one experiment never fires a slot another one patched.
const ID_RANGE = 1000

export interface Editing {
  id: string
  owns: readonly string[]
  needs?: Partial<Controls>
}

const owned = (owns: readonly string[]) => {
  const keys = new Set<ControlKey>()
  for (const key of CONTROL_KEYS)
    if (
      owns.some(o =>
        o.endsWith('*') ? key.startsWith(o.slice(0, -1)) : key === o,
      )
    )
      keys.add(key)
  return keys
}

// The lab's one session: the engine's board, and the modulation every
// experiment has patched. An experiment is an editor over the board, and it
// edits only the controls it owns, so what the reader set up in other
// experiments stays as it was. The first time an experiment opens it sets up
// its look; opened again it shows the board as it stands, and puts back only
// what its circuit needs to work.
export class Session {
  private readonly mods = new Map<string, ModSlot[]>()
  private readonly ids: string[] = []
  private readonly seen = new Set<string>()
  private readonly editors = new Map<string, Engine>()
  private engine: Engine | null = null
  private quiet: string | null = null
  private current: string | null = null
  private readonly retries = new Map<string, number>()

  attach(engine: Engine) {
    if (engine === this.engine) return
    this.engine = engine
    this.editors.clear()
    this.patchBay()
  }

  // Called as an experiment comes on screen, before it mounts. A new `retry`
  // opens it as if for the first time: after Start over, or after an edit of
  // its address.
  open({ id, owns, needs }: Editing, retry: number) {
    const key = `${id}#${retry}`
    if (key === this.current) return
    this.current = key
    const fresh = this.retries.has(id) && this.retries.get(id) !== retry
    this.retries.set(id, retry)
    if (fresh || !this.seen.has(id)) {
      this.seen.add(id)
      this.quiet = null
      return
    }
    this.quiet = id
    if (needs !== undefined) this.engine?.applyControls(this.kept(owns, needs))
  }

  // Whether the experiment is mounting over a board it set up before, so it
  // should show the board as it stands.
  reopening(id: string) {
    return this.quiet === id
  }

  // The experiment on screen has mounted; what it writes from now on is the
  // reader's.
  settle() {
    this.quiet = null
  }

  // Every control to stock, every patch cord out, and every experiment set up
  // afresh the next time it opens.
  startOver() {
    this.mods.clear()
    this.seen.clear()
    this.editors.clear()
    this.quiet = null
    this.current = null
    this.engine?.applyControls(DEFAULT_CONTROLS)
    this.patchBay()
  }

  // Each experiment's modulation, for the session's link.
  modsByExperiment() {
    return this.ids.map(id => [id, this.modsOf(id)] as const)
  }

  // A linked session: the experiments it names count as set up already, with
  // the modulation they patched.
  restore(
    seen: readonly string[],
    mods: readonly (readonly [string, ModSlot[]])[],
  ) {
    for (const id of seen) this.seen.add(id)
    for (const [id, slots] of mods)
      this.modsOf(id).splice(0, Infinity, ...slots)
    this.patchBay()
  }

  editorFor({ id, owns }: Editing): Engine {
    const engine = this.engine
    if (engine === null) throw new Error('the session has no engine')
    const made = this.editors.get(id)
    if (made !== undefined) return made
    const editor = new Proxy(engine, {
      get: (target, name) => {
        if (name === 'applyControls')
          return (patch: Partial<Controls>) => {
            if (this.quiet === id) return undefined
            return target.applyControls(this.kept(owns, patch))
          }
        if (name === 'setModSlots')
          return (slots: ModSlot[]) => {
            if (this.quiet === id) return
            this.modsOf(id).splice(0, Infinity, ...slots)
            this.patchBay()
          }
        if (name === 'getModSlots') return () => this.modsOf(id)
        if (name === 'fireMod')
          return (slot?: number, level?: number) => {
            const base = this.base(id)
            if (slot !== undefined) target.fireMod(base + slot, level)
            else
              for (const s of this.modsOf(id))
                target.fireMod(base + s.id, level)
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

  private readonly ownedBy = new Map<readonly string[], Set<ControlKey>>()

  private kept(owns: readonly string[], patch: Partial<Controls>) {
    let keys = this.ownedBy.get(owns)
    if (keys === undefined) {
      keys = owned(owns)
      this.ownedBy.set(owns, keys)
    }
    const kept: Partial<Controls> = {}
    for (const key of keys) {
      const value = patch[key]
      if (value !== undefined) kept[key] = value
    }
    return kept
  }

  private modsOf(id: string) {
    let slots = this.mods.get(id)
    if (slots === undefined) {
      slots = []
      this.mods.set(id, slots)
    }
    if (!this.ids.includes(id)) this.ids.push(id)
    return slots
  }

  private base(id: string) {
    this.modsOf(id)
    return (this.ids.indexOf(id) + 1) * ID_RANGE
  }

  private patchBay() {
    this.engine?.setModSlots(
      this.ids.flatMap(id => {
        const base = this.base(id)
        return this.modsOf(id).map(slot =>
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
