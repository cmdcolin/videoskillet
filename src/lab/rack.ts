import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

// A family is the run of lower-case letters a control's name starts with:
// cfbGain and cfbHold are the frame store's, fbMix the camera loop's, bKeyHueDeg
// and bGain deck B's. Two experiments that set the same family share one part
// of the studio, and the experiment the reader came to last holds it.
const familyOf = (key: string) => /^[a-z]+/.exec(key)?.[0] ?? key

const FAMILY: ReadonlyMap<string, string> = new Map(
  CONTROL_KEYS.map(key => [key, familyOf(key)]),
)

interface Layer {
  id: string
  board: Partial<Controls>
  mods: ModSlot[]
}

const offDefault = (board: Partial<Controls>) => {
  const kept: Partial<Controls> = {}
  for (const key of CONTROL_KEYS) {
    const value = board[key]
    if (value !== undefined && value !== DEFAULT_CONTROLS[key])
      kept[key] = value
  }
  return kept
}

// Every experiment the reader has opened keeps running on the one engine. Each
// writes its controls and modulation into a layer of its own, and the set shows
// the layers laid over each other in the order the reader came to them, the
// experiment on screen on top. An experiment that writes a control family
// takes the whole family over from the ones under it, so a part such as the
// frame store is set up by one experiment at a time.
export class Rack {
  private layers: Layer[] = []
  private readonly engines = new Map<string, Engine>()

  constructor(private readonly engine: Engine) {}

  ids() {
    return this.layers.map(layer => layer.id)
  }

  bringUp(id: string) {
    const layer = this.layerOf(id)
    this.layers = [...this.layers.filter(l => l !== layer), layer]
    this.apply()
  }

  drop(id: string) {
    this.layers = this.layers.filter(layer => layer.id !== id)
    this.engines.delete(id)
    this.apply()
  }

  // The engine as one experiment sees it: its reads and writes reach its own
  // layer, and everything else is the engine itself.
  engineFor(id: string): Engine {
    const made = this.engines.get(id)
    if (made !== undefined) return made
    const layer = () => this.layerOf(id)
    const proxy = new Proxy(this.engine, {
      get: (target, name) => {
        if (name === 'applyControls')
          return (patch: Partial<Controls>) => {
            const own = layer()
            own.board = offDefault({ ...own.board, ...patch })
            return this.apply()
          }
        if (name === 'getControls')
          return () => ({ ...DEFAULT_CONTROLS, ...layer().board })
        if (name === 'setModSlots')
          return (slots: ModSlot[]) => {
            layer().mods = slots
            this.apply()
          }
        if (name === 'getModSlots') return () => layer().mods
        const value: unknown = Reflect.get(target, name, target)
        return typeof value === 'function'
          ? (...args: unknown[]): unknown => Reflect.apply(value, target, args)
          : value
      },
    })
    this.engines.set(id, proxy)
    return proxy
  }

  private layerOf(id: string) {
    let layer = this.layers.find(l => l.id === id)
    if (layer === undefined) {
      layer = { id, board: {}, mods: [] }
      this.layers.push(layer)
    }
    return layer
  }

  private apply() {
    const holder = new Map<string, Layer>()
    for (const layer of this.layers)
      for (const key of Object.keys(layer.board))
        holder.set(FAMILY.get(key)!, layer)
    const board: Controls = { ...DEFAULT_CONTROLS }
    for (const layer of this.layers)
      for (const key of CONTROL_KEYS) {
        const value = layer.board[key]
        if (value !== undefined && holder.get(FAMILY.get(key)!) === layer)
          board[key] = value
      }
    this.engine.setModSlots(
      this.layers.flatMap(layer =>
        layer.mods.filter(slot => {
          if (slot.bay !== undefined) return true
          const held = holder.get(FAMILY.get(slot.target)!)
          return held === undefined || held === layer
        }),
      ),
    )
    return this.engine.applyControls(board)
  }
}
