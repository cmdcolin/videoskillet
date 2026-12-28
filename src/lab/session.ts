import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Bay, Routing } from './story'

// Each experiment's modulation ids sit in a range of their own on the bay, so
// a hit on one experiment never fires a slot another one patched.
const ID_RANGE = 1000

// The name a script's routings go by in the session's link, beside the
// experiments' own names.
const SCRIPT = 'script'

const sameSlot = (a: ModSlot, b: ModSlot) =>
  a.id === b.id &&
  a.target === b.target &&
  a.source === b.source &&
  a.rateHz === b.rateHz &&
  a.depth === b.depth &&
  a.min === b.min &&
  a.max === b.max &&
  a.bay?.slot === b.bay?.slot &&
  a.bay?.field === b.bay?.field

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
//
// A script in the page writes `vf.setModSlots` on the engine itself, past the
// session. `adopt` finds such a write by the bay no longer being the list the
// session laid down: a routing the script left as it was stays with its
// experiment, one it took out is gone, and the rest are the script's own and
// stay in when an experiment patches the bay again.
export class Session {
  private readonly mods = new Map<string, ModSlot[]>()
  private readonly ids: string[] = []
  private readonly seen = new Set<string>()
  private readonly editors = new Map<string, Engine>()
  private engine: Engine | null = null
  private quiet: string | null = null
  private current: string | null = null
  private readonly retries = new Map<string, number>()
  private readonly bays = new Map<string, Bay>()
  private readonly changed = new Listeners()
  private readonly rewired = new Listeners()
  private script: ModSlot[] = []
  private laid: readonly ModSlot[] = []
  private linked: Controls | null = null

  // The page calls this while it renders, so it tells no listener. The panel
  // renders with the page and reads the bay again then.
  attach(engine: Engine) {
    if (engine === this.engine) return
    this.adopt()
    this.engine = engine
    this.editors.clear()
    this.lay()
    if (this.linked !== null) engine.applyControls(this.linked)
    this.linked = null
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

  // Every control to stock, every patch cord out, the glass free of any magnet,
  // and every experiment set up afresh the next time it opens. A linked board
  // still waiting for an engine goes too.
  startOver() {
    this.mods.clear()
    this.script = []
    this.seen.clear()
    this.editors.clear()
    this.quiet = null
    this.current = null
    this.linked = null
    this.engine?.applyControls(DEFAULT_CONTROLS)
    this.engine?.demagnetise()
    this.patchBay()
  }

  // Takes one experiment off the board as the reader leaves it: the controls it
  // names to stock and its routings out. It sets up its look afresh the next
  // time it opens.
  putAway(id: string, controls: readonly string[]) {
    this.seen.delete(id)
    this.modsOf(id).length = 0
    const stock = this.kept(controls, DEFAULT_CONTROLS)
    if (this.linked !== null) this.linked = { ...this.linked, ...stock }
    this.engine?.applyControls(stock)
    this.engine?.demagnetise()
    this.patchBay()
  }

  // Each experiment's modulation, for the session's link.
  modsByExperiment(): (readonly [string, readonly ModSlot[]])[] {
    this.hearScript()
    return [
      ...this.ids.map(id => [id, this.modsOf(id)] as const),
      [SCRIPT, this.script],
    ]
  }

  // A linked session: the experiments it names count as set up already, with
  // the modulation they patched, over its board. Called before the engine is
  // attached, so the experiment on screen opens again over the linked board.
  restore(
    seen: readonly string[],
    mods: readonly (readonly [string, ModSlot[]])[],
    board: Controls | null = null,
  ) {
    this.linked = board
    for (const id of seen) this.seen.add(id)
    for (const [id, slots] of mods)
      if (id === SCRIPT) this.script = slots
      else this.modsOf(id).splice(0, Infinity, ...slots)
    this.patchBay()
  }

  // The whole bay as one experiment's panel sees it, for a panel that shows
  // what is running.
  bayFor(id: string): Bay {
    const made = this.bays.get(id)
    if (made !== undefined) return made
    let read: {
      from: readonly ModSlot[]
      routings: readonly Routing[]
    } | null = null
    const bay: Bay = {
      subscribe: this.changed.subscribe,
      onScript: this.rewired.subscribe,
      routings: () => {
        if (read?.from !== this.laid) {
          const base = this.base(id)
          const own = new Set(this.modsOf(id).map(slot => base + slot.id))
          const script = new Set(this.script)
          read = {
            from: this.laid,
            routings: this.laid.map(slot => ({
              key: slot.id,
              slot,
              own:
                own.has(slot.id) && !script.has(slot)
                  ? slot.id - base
                  : undefined,
              script: script.has(slot),
            })),
          }
        }
        return read.routings
      },
      levels: () => {
        this.hearScript()
        const live = this.engine?.readModLive()
        return new Map(
          live?.slots.map((slot, i) => [slot.id, live.values[i] ?? 0]),
        )
      },
      fire: key => this.engine?.fireMod(key),
      pull: key => {
        this.hearScript()
        this.script = this.script.filter(slot => slot.id !== key)
        for (const other of this.ids) {
          const slots = this.modsOf(other)
          const at = slots.findIndex(s => this.base(other) + s.id === key)
          if (at >= 0) slots.splice(at, 1)
        }
        this.patchBay()
      },
      pullScript: () => {
        this.hearScript()
        if (this.script.length === 0) return
        this.script = []
        this.patchBay()
      },
    }
    this.bays.set(id, bay)
    return bay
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
            this.hearScript()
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

  // Takes a script's write to the engine's bay into the session, and says
  // whether there was one.
  private adopt() {
    const bay = this.engine?.getModSlots()
    if (bay === undefined || bay === this.laid) return false
    const laid = new Map(this.laid.map(slot => [slot.id, slot]))
    const kept = new Set<number>()
    for (const slot of bay) {
      const was = laid.get(slot.id)
      if (was !== undefined && sameSlot(was, slot)) kept.add(slot.id)
    }
    const board = new Set<number>()
    for (const id of this.ids) {
      const base = this.base(id)
      const slots = this.modsOf(id).filter(slot => kept.has(base + slot.id))
      this.modsOf(id).splice(0, Infinity, ...slots)
      for (const slot of slots) board.add(base + slot.id)
    }
    this.script = bay.filter(slot => !board.has(slot.id))
    this.laid = bay
    return true
  }

  private hearScript() {
    if (!this.adopt()) return
    this.rewired.emit()
    this.changed.emit()
  }

  private patchBay() {
    this.lay()
    this.changed.emit()
  }

  // An experiment's routing takes the place of a script's on the same id.
  private lay() {
    const board = this.ids.flatMap(id => {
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
    })
    const taken = new Set(board.map(slot => slot.id))
    this.script = this.script.filter(slot => !taken.has(slot.id))
    const bay = [...board, ...this.script]
    this.laid = bay
    this.engine?.setModSlots(bay)
  }
}
