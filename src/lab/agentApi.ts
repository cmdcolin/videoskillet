import { useEffect, useRef } from 'react'

import { measure } from '../agent/measure'
import { DEFAULT_CONTROLS } from '../core/controls'
import { labApi } from './labApi'

import type { Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { ModSource } from '../core/signal/modstate'
import type { LabState, LabVerbs } from './labApi'

// The lab builds on src/core alone, and the control table is the panel's. A
// script's verbs are the exception, because a search and a range check have no
// other source. The table is fetched when a script first asks, so a visitor
// never downloads it.
const table = () => import('../agent/verbs')

// A script's routings take ids under this; the experiments' own are above it
// (session.ts).
const SCRIPT_IDS = 1000
const HISTORY = 50

const SOURCES: readonly ModSource[] = [
  'sine',
  'triangle',
  'turn',
  'walk',
  'smooth',
  'hold',
  'lorenz',
  'level',
  'hit',
  'climb',
  'note',
  'trig',
  'pull',
  'ring',
]

const isScripts = (slot: ModSlot) => slot.id < SCRIPT_IDS

const freeId = (slots: readonly ModSlot[]) => {
  let id = 1
  while (slots.some(s => s.id === id)) id++
  return id
}

// React draws an experiment a moment after a link opens it.
const drawn = () =>
  new Promise(resolve => {
    setTimeout(resolve, 60)
  })

interface Step {
  // The experiment it was made on. Another has a board of its own.
  story: string
  controls: Partial<Controls>
  slots: ModSlot[] | null
  pins: string[] | null
}

export const labVerbs = (
  engine: Engine,
  soundName: () => string | null,
): LabVerbs => {
  const past: Step[] = []
  const drop = () => {
    while (past.length > 0 && past.at(-1)!.story !== labApi.story()) past.pop()
  }
  const bank = (step: Omit<Step, 'story'>) => {
    drop()
    past.push({ ...step, story: labApi.story() })
    if (past.length > HISTORY) past.shift()
  }
  const problemsNow = () =>
    soundName() === null
      ? [
          'No sound is playing, so routings on hit, level, climb and note rest until some is: steps.play() starts one, and play(url) plays a song.',
        ]
      : []
  const state = async (): Promise<LabState> => {
    await drawn()
    const { running, settings } = await table()
    const pins = labApi.pins?.describe()
    const audio = engine.audioState
    return {
      story: labApi.story(),
      controls: settings(engine.getControls(), DEFAULT_CONTROLS),
      motion: running(engine.getModSlots()),
      pins:
        pins === undefined
          ? null
          : {
              in: pins.pins,
              rates: pins.rates,
              depth: pins.depth,
              rig: pins.rig,
              scene: pins.scene,
            },
      sound: {
        playing: soundName(),
        level: Number(audio.level.toFixed(2)),
        hit: Number(audio.hit.toFixed(2)),
      },
      canUndo: past.at(-1)?.story === labApi.story(),
      link: labApi.read(),
    }
  }
  return {
    state,
    measure: seconds => measure(engine, seconds),
    find: async (words, limit) => {
      const { checkLimit, checkWords, findControls } = await table()
      const query = checkWords(words)
      return {
        controls: findControls(
          query,
          engine.getControls(),
          DEFAULT_CONTROLS,
          checkLimit(limit),
        ),
      }
    },
    set: async patch => {
      const { checkSet, idleControls } = await table()
      const { values, write, problems } = checkSet(patch)
      const now = engine.getControls()
      if (write.applied.length > 0)
        bank({
          controls: Object.fromEntries(
            Object.entries(now).filter(([key]) => key in values),
          ),
          slots: null,
          pins: null,
        })
      engine.applyControls(values)
      return {
        ...write,
        problems: [
          ...problems,
          ...idleControls(values, engine.getControls(), DEFAULT_CONTROLS),
        ],
      }
    },
    route: async patch => {
      const { checkRoutes, hears, rangeOf, running } = await table()
      const { routes, pulled, problems } = checkRoutes(patch, SOURCES)
      const was = engine.getModSlots()
      if (routes.length + pulled.length > 0)
        bank({
          controls: {},
          slots: was.filter(isScripts),
          pins: labApi.pins?.describe().pins ?? null,
        })
      let slots = was.filter(s => !pulled.some(key => key === s.target))
      for (const { target, source, rateHz, depth } of routes) {
        const old = slots.find(s => isScripts(s) && s.target === target)
        slots = [
          ...slots.filter(s => s !== old),
          {
            id: old?.id ?? freeId(slots),
            target,
            source,
            rateHz,
            // A pull is the one-shot that drops the control.
            depth: source === 'pull' ? -depth : depth,
            ...rangeOf(target),
          },
        ]
      }
      if (routes.length + pulled.length > 0) engine.setModSlots(slots)
      return {
        motion: running(engine.getModSlots()),
        problems: [
          ...problems,
          ...(routes.some(r => hears(r.source)) ? problemsNow() : []),
        ],
      }
    },
    undo: async () => {
      drop()
      const step = past.pop()
      if (step !== undefined) {
        engine.applyControls(step.controls)
        if (step.slots !== null) {
          engine.setModSlots([
            ...engine.getModSlots().filter(s => !isScripts(s)),
            ...step.slots,
          ])
          const pins = labApi.pins
          if (step.pins !== null && pins !== undefined) {
            const now = pins.describe().pins
            if (now.join() !== step.pins.join()) pins.set(step.pins)
          }
        }
      }
      return { undone: step !== undefined, state: await state() }
    },
  }
}

// The verbs a script shares with the app's `window.vfBoard`, on every
// experiment.
export function useAgentVerbs(engine: Engine | null, sound: string | null) {
  const playing = useRef(sound)
  useEffect(() => {
    playing.current = sound
  })
  useEffect(() => {
    if (engine === null) return undefined
    const verbs = labVerbs(engine, () => playing.current)
    Object.assign(labApi, verbs)
    return () => {
      for (const name of Object.keys(verbs))
        Reflect.deleteProperty(labApi, name)
    }
  }, [engine])
}
