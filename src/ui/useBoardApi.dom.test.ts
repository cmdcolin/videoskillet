// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { asEngine, fakeEngine } from '../lab/fakeEngine'
import { EMPTY_SLOT, N_SLOTS, routingsToSlots, toEngineSlots } from './modSlots'
import { boardApi } from './useBoardApi'

import type { UiSlot } from './modSlots'
import type { ModSlotsApi } from './ModSlotsContext'
import type { AnySlotView } from './slotView'
import type { BoardDesk } from './useBoardApi'

const deck = (over: Partial<AnySlotView> = {}) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the board reads only these members
  ({
    tag: 'A',
    mode: 'url',
    name: 'clip.mp4',
    srcUrl: '/clip.mp4',
    duration: 9,
    playing: true,
    ...over,
  }) as AnySlotView

// The app around the board: one bay, one engine, and a stack of steps.
const app = (over: Partial<BoardDesk> = {}) => {
  const engine = fakeEngine()
  Object.assign(engine, { glideTarget: () => null })
  window.vf = asEngine(engine)
  let slots: readonly UiSlot[] = Array.from(
    { length: N_SLOTS },
    () => EMPTY_SLOT,
  )
  const setSlots = (next: readonly UiSlot[]) => {
    slots = next
    engine.setModSlots(toEngineSlots(next))
  }
  const steps: (() => void)[] = []
  const desk = (): BoardDesk => ({
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the board reads only these members
    bay: {
      slots,
      master: 1,
      setSlots,
      setMaster: vi.fn(),
    } as unknown as ModSlotsApi,
    decks: { a: deck(), b: deck({ tag: 'B', mode: 'bars', srcUrl: '' }) },
    audio: { mode: 'off', select: vi.fn() },
    lastPreset: null,
    error: '',
    getControls: engine.getControls,
    boardOf: () => ({
      look: '',
      sources: [],
      controls: [],
      motion: [],
      link: '#',
    }),
    apply: () => {
      setSlots(routingsToSlots([]))
      return { unknown: [], damaged: false }
    },
    settleSources: () => Promise.resolve(),
    writeControls: engine.applyControls,
    bank: () => {
      const was = engine.getControls()
      const bay = slots
      steps.push(() => {
        engine.applyControls(was)
        setSlots(bay)
      })
    },
    canUndo: steps.length > 0,
    undo: () => steps.pop()?.(),
    ...over,
  })
  return { engine, board: boardApi(desk) }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  window.vf = undefined
  vi.restoreAllMocks()
})

describe('the board for a script', () => {
  it('sets, reports what did not land, and undoes in one step', () => {
    const { board } = app()
    const { applied, problems } = board.set({ noiseIre: 6, noiseIr: 2 })
    expect(applied).toEqual(['noiseIre'])
    expect(problems[0]).toContain('noiseIre')
    expect(board.state().controls).toEqual({ noiseIre: 6 })
    expect(board.undo()).toMatchObject({
      undone: true,
      state: { controls: {} },
    })
    expect(board.undo().undone).toBe(false)
  })

  it('banks no step for a set that lands nothing', () => {
    const { board } = app()
    board.set({ nothing: 1 })
    expect(board.state().canUndo).toBe(false)
  })

  it('routes, repatches in place, pulls, and undoes', () => {
    const { board } = app()
    const { motion, problems } = board.route({
      tbStickNs: { source: 'hit', depth: 0.5 },
    })
    expect(motion).toEqual([
      { id: 0, target: 'tbStickNs', source: 'hit', rateHz: 1, depth: 0.5 },
    ])
    expect(problems[0]).toContain("sound('video')")
    board.route({ tbStickNs: { source: 'walk', rateHz: 2, depth: 0.2 } })
    expect(board.state().motion).toHaveLength(1)
    expect(board.route({ tbStickNs: null }).motion).toEqual([])
    expect(board.undo().state.motion[0]?.source).toBe('walk')
  })

  it('says when the bay is full', () => {
    const { board } = app()
    const keys = Object.keys(DEFAULT_CONTROLS)
      .filter(k => board.controls().some(c => c.key === k))
      .slice(0, N_SLOTS + 1)
    const { motion, problems } = board.route(
      Object.fromEntries(keys.map(k => [k, { source: 'sine', depth: 0.1 }])),
    )
    expect(motion).toHaveLength(N_SLOTS)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('is full')
  })

  it("lists a script's own routing written on the engine", () => {
    const { board, engine } = app()
    engine.setModSlots([
      {
        id: 7,
        target: 'tintDeg',
        source: 'sine',
        rateHz: 1,
        depth: 0.1,
        min: -180,
        max: 180,
      },
    ])
    expect(board.state().motion).toHaveLength(1)
  })

  it('names a clip that has shown no picture', () => {
    const { board } = app({
      decks: { a: deck({ duration: 0 }), b: deck({ mode: 'bars' }) },
    })
    expect(board.state().problems[0]).toContain('/clip.mp4')
  })

  it('adds problems to what apply always returned', () => {
    const { board } = app()
    expect(board.apply('#preset=nope')).toMatchObject({
      unknown: [],
      damaged: false,
    })
    expect(board.apply('#preset=nope').problems).toHaveLength(1)
  })

  it('leaves the microphone to a person', () => {
    const { board } = app()
    // @ts-expect-error -- a script can pass anything
    expect(() => board.sound('mic')).toThrow('A person picks')
  })

  it('cuts to a board when its fault breaks, and heals once the clip loads', async () => {
    const heal = vi.fn()
    const apply = vi.fn(() => ({ unknown: [], damaged: false }))
    let loaded = () => {}
    const settleSources = () =>
      new Promise<void>(resolve => {
        loaded = resolve
      })
    const { engine, board } = app({ apply, settleSources })
    engine.startFault.mockReturnValue(heal)
    const arrived = board.arrive('#preset=vhs', 'roll')
    expect(apply).not.toHaveBeenCalled()
    engine.startFault.mock.calls[0]![0].onCut()
    expect(apply).toHaveBeenCalledWith('#preset=vhs')
    await Promise.resolve()
    expect(heal).not.toHaveBeenCalled()
    loaded()
    expect(await arrived).toMatchObject({ problems: [] })
    expect(heal).toHaveBeenCalledOnce()
    expect(apply).toHaveBeenCalledOnce()
  })

  it('heals at once and says so when the clip cannot load', async () => {
    const heal = vi.fn()
    const { engine, board } = app({
      error: 'video error: 404',
      settleSources: () => new Promise(() => {}),
    })
    engine.startFault.mockReturnValue(heal)
    const arrived = board.arrive('#preset=vhs', 'roll')
    engine.startFault.mock.calls[0]![0].onCut()
    expect((await arrived).problems).toContain('video error: 404')
    expect(heal).toHaveBeenCalledOnce()
  })

  it('lands a board still waiting for its cut before the next write', async () => {
    const apply = vi.fn(() => ({ unknown: [], damaged: false }))
    const { engine, board } = app({ apply })
    const arrived = board.arrive('#preset=vhs', 'roll')
    board.set({ noiseIre: 6 })
    expect(apply).toHaveBeenCalledOnce()
    engine.startFault.mock.calls[0]![0].onCut()
    await arrived
    expect(apply).toHaveBeenCalledOnce()
    expect(board.state().controls).toEqual({ noiseIre: 6 })
  })

  it('morphs over the seconds asked, and names the arrivals it takes', async () => {
    const apply = vi.fn(() => ({ unknown: [], damaged: false }))
    const { board } = app({ apply })
    await board.arrive('#preset=vhs', 'morph', 4)
    expect(apply).toHaveBeenCalledWith('#preset=vhs', 4)
    await expect(board.arrive('#', 'wipe')).rejects.toThrow('"collapse"')
    await expect(board.arrive('#', 'morph', -1)).rejects.toThrow('seconds')
  })
})
