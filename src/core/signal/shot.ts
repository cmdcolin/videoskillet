// A one-shot preset played over whatever the board is doing: its envelopes
// struck together, its settings held for as long as they ring, and nothing left
// behind once they have settled. The bay is for a patch someone keeps; this is
// for a hit someone plays.

import { ModState } from './modstate'

import type { Controls, ModSlot } from '../controls'

export interface ShotPlan {
  slots: readonly ModSlot[]
  setup: Partial<Controls>
  level: number
}

export interface ShotStep {
  slots: readonly ModSlot[]
  values: readonly number[]
  setup: Partial<Controls>
}

export class Shot {
  private plan: ShotPlan | null = null
  private state = new ModState()

  get running(): boolean {
    return this.plan !== null
  }

  start(plan: ShotPlan): void {
    this.plan = plan
    this.state = new ModState()
    this.state.fireAll(plan.slots, plan.level)
  }

  stop(): void {
    this.plan = null
  }

  step(rand: () => number = Math.random): ShotStep | null {
    const plan = this.plan
    if (plan === null) return null
    const values = this.state.update(plan.slots, 0, 0, rand)
    if (!this.state.ringing) this.plan = null
    return { slots: plan.slots, values, setup: plan.setup }
  }
}
