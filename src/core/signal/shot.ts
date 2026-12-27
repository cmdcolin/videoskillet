// A one-shot preset played over whatever the board is doing: its envelopes
// struck together, its settings held as deeply as they ring, and nothing left
// behind once they have settled. The bay is for a patch someone keeps; this is
// for a hit someone plays.

import { CONTROL_KEYS } from '../controls'
import { clamp01 } from '../math'
import { ModState } from './modstate'

import type { ControlKey, Controls, ModSlot } from '../controls'

export interface ShotPlan {
  slots: readonly ModSlot[]
  setup: Partial<Controls>
  level: number
  switchKeys: ReadonlySet<ControlKey>
  inert: (key: ControlKey, board: Controls) => boolean
  // Leaves a shot that is already ringing to finish, unless that one yields too.
  yields?: boolean
}

export interface ShotStep {
  slots: readonly ModSlot[]
  values: readonly number[]
  depth: number
  setup: Partial<Controls>
}

function heldSetup(
  plan: ShotPlan,
  depth: number,
  board: Controls,
): Partial<Controls> {
  const out: Partial<Controls> = {}
  for (const k of CONTROL_KEYS) {
    const to = plan.setup[k]
    if (to !== undefined) {
      if (!plan.switchKeys.has(k)) {
        out[k] = board[k] + (to - board[k]) * depth
      } else if (plan.inert(k, board)) {
        out[k] = to
      }
    }
  }
  return out
}

export class Shot {
  private plan: ShotPlan | null = null
  private state = new ModState()

  get running(): boolean {
    return this.plan !== null
  }

  start(plan: ShotPlan): void {
    if (plan.yields === true && this.plan !== null && this.plan.yields !== true)
      return
    this.plan = plan
    this.state = new ModState()
    this.state.fireAll(plan.slots, plan.level)
  }

  stop(): void {
    this.plan = null
  }

  step(board: Controls, rand: () => number = Math.random): ShotStep | null {
    const plan = this.plan
    if (plan === null) return null
    const values = this.state.update(plan.slots, 0, 0, rand)
    if (!this.state.ringing) this.plan = null
    const depth = clamp01(this.state.loudest)
    return {
      slots: plan.slots,
      values,
      depth,
      setup: heldSetup(plan, depth, board),
    }
  }
}
