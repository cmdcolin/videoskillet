import { describe, expect, test } from 'vitest'

import { autoStep, SCENES, startAuto } from './pinAuto'

import type { Watch } from './watch'

const still: Watch = {
  brightness: 0.4,
  motion: 0,
  sinceCut: 100,
  level: 0,
  hit: 0,
}

const run = (
  watches: (t: number) => Watch,
  seconds: number,
  rand = () => 0,
) => {
  let state = startAuto(0)
  const moves = []
  for (let t = 100; t <= seconds * 1000; t += 100) {
    const step = autoStep(state, watches(t), t, rand)
    state = step.state
    moves.push({ t, ...step.move })
  }
  return moves
}

describe('the pin matrix playing by itself', () => {
  test('changes the patch on a cut once the last one has had its time', () => {
    const cutAt = 4000
    const moves = run(
      t => ({ ...still, sinceCut: t >= cutAt ? (t - cutAt) / 1000 : 100 }),
      6,
    )
    const changed = moves.filter(m => m.pins !== undefined)
    expect(changed.map(m => m.t)).toEqual([4000])
    expect(changed[0]!.said).toMatch(/^The clip cut/)
    expect(changed[0]!.hit).toBeDefined()
  })

  test('holds a patch through a cut that comes too soon', () => {
    const moves = run(
      t => ({ ...still, sinceCut: t >= 1000 ? (t - 1000) / 1000 : 100 }),
      2,
    )
    expect(moves.some(m => m.pins !== undefined)).toBe(false)
  })

  test('never plays the same hit on two cuts in a row', () => {
    const moves = run(
      t => ({ ...still, sinceCut: (t % 3000) / 1000 }),
      60,
      Math.random,
    )
    const hits = moves.flatMap(m => (m.hit === undefined ? [] : [m.hit]))
    expect(hits.length).toBeGreaterThan(10)
    expect(hits.every((h, i) => i === 0 || h !== hits[i - 1])).toBe(true)
    expect(new Set(hits)).toEqual(new Set(['punch', 'degauss', 'knock']))
  })

  test('changes the patch on a long shot, and plays a hit every other time', () => {
    const moves = run(() => still, 25)
    const changes = moves.filter(m => m.pins !== undefined)
    expect(changes.map(m => m.t)).toEqual([6000, 12000, 18000, 24000])
    expect(changes.map(m => m.hit !== undefined)).toEqual([
      false,
      true,
      false,
      true,
    ])
  })

  test('keeps the kick patches for when there is sound', () => {
    let state = startAuto(0)
    for (let t = 6000; t < 6000 * 30; t += 6000) {
      const step = autoStep(state, still, t, Math.random)
      state = step.state
      expect(SCENES[state.scene]!.beat).not.toBe(true)
    }
  })

  test('speeds the walk with motion and lifts the depth with energy', () => {
    const calm = run(() => still, 3).at(-1)!
    const busy = run(() => ({ ...still, motion: 0.8 }), 3).at(-1)!
    expect(busy.walkRate).toBeGreaterThan(calm.walkRate + 1)
    expect(busy.depth).toBeGreaterThan(calm.depth)
  })

  test('strikes once per beat', () => {
    const moves = run(
      t => ({ ...still, level: 0.5, hit: t % 500 === 300 ? 1 : 0 }),
      2,
    )
    expect(moves.filter(m => m.strike).length).toBe(4)
  })

  test('lands a cut on the next kick when there is sound', () => {
    const cutAt = 4000
    const moves = run(
      t => ({
        ...still,
        level: 0.5,
        hit: t === 4600 ? 1 : 0,
        sinceCut: t >= cutAt ? (t - cutAt) / 1000 : 100,
      }),
      6,
    )
    const changed = moves.filter(m => m.pins !== undefined)
    expect(changed.map(m => m.t)).toEqual([4600])
    expect(changed[0]!.hit).toBeDefined()
    expect(changed[0]!.strike).toBe(true)
    expect(changed[0]!.said).toMatch(/^On the kick: The clip cut/)
  })

  test('lands a waiting change anyway when no kick comes', () => {
    const moves = run(
      t => ({
        ...still,
        level: 0.5,
        sinceCut: t >= 4000 ? (t - 4000) / 1000 : 100,
      }),
      6,
    )
    expect(moves.filter(m => m.pins !== undefined).map(m => m.t)).toEqual([
      5000,
    ])
  })
})
