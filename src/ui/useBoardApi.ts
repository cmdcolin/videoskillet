import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

import { findPresets, linkProblems, NO_SOUND } from '../agent/link'
import { measure } from '../agent/measure'
import {
  checkLimit,
  checkRoutes,
  checkSet,
  checkWords,
  findControls,
  hears,
  idleControls,
  running,
  settings,
} from '../agent/verbs'
import { DEFAULT_CONTROLS } from '../core/controls'
import { BOARD_HELP } from './boardHelp'
import { boardQuery, boardText, controlRanges } from './boardText'
import { DEMOS } from './demos'
import { N_SLOTS, patchSlot, unpatch } from './modSlots'
import { matchPreset } from './presets'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Board, BoardApi, BoardApplied, BoardState } from './boardText'
import type { ModSlotsApi } from './ModSlotsContext'
import type { AnySlotView } from './slotView'
import type { AudioMode } from './useAudio'

// What `window.vfBoard` works on: the app's own verbs, as this render has them.
export interface BoardDesk {
  bay: ModSlotsApi
  decks: { a: AnySlotView; b: AnySlotView }
  audio: { mode: AudioMode; select: (mode: AudioMode) => void }
  lastPreset: string | null
  // The app's error banner, or '' when it is down.
  error: string
  getControls: () => Controls
  boardOf: (controls: Controls) => Board
  apply: (text: string) => BoardApplied
  writeControls: (next: Controls) => void
  // Keeps the controls and the bay for undo.
  bank: () => void
  canUndo: boolean
  undo: () => void
}

const engineNow = (): Engine => {
  if (window.vf === undefined)
    throw new Error('The engine is still starting: try again in a second.')
  return window.vf
}

const motion = () => running(window.vf?.getModSlots() ?? [])

// A clip from a link that has shown no length is loading or is not there.
const waiting = (slot: AnySlotView) =>
  slot.srcUrl !== '' && slot.mode === 'url' && slot.duration === 0

const deckState = (slot: AnySlotView) => ({
  mode: slot.mode,
  name: slot.name,
  playing: slot.playing,
})

const stateOf = (desk: BoardDesk): BoardState => {
  const now = desk.getControls()
  const exact = matchPreset(now)?.name
  const { a, b } = desk.decks
  const sound = window.vf?.audioState
  return {
    preset: exact ?? desk.lastPreset,
    edited: exact === undefined,
    sources: { a: deckState(a), b: deckState(b) },
    controls: settings(now, DEFAULT_CONTROLS),
    motion: motion(),
    sound: {
      input: desk.audio.mode,
      level: Number((sound?.level ?? 0).toFixed(2)),
      hit: Number((sound?.hit ?? 0).toFixed(2)),
    },
    canUndo: desk.canUndo,
    problems: [
      ...(desk.error === '' ? [] : [desk.error]),
      ...[a, b]
        .filter(waiting)
        .map(
          s =>
            `Source ${s.tag} has no picture from ${s.srcUrl}: it is still loading, or it cannot be read.`,
        ),
    ],
    link: desk.boardOf(now).link,
  }
}

const SCRIPT_INPUTS = ['off', 'video'] as const

// The board for a script running in the page, as one object for the life of the
// app. Each verb reaches the latest render, and each write is flushed before it
// returns, so a script reads back the board it just made.
export const boardApi = (desk: () => BoardDesk): BoardApi => ({
  help: () => BOARD_HELP,
  find: (words, limit) => {
    const query = checkWords(words)
    const most = checkLimit(limit)
    return {
      controls: findControls(
        query,
        desk().getControls(),
        DEFAULT_CONTROLS,
        most,
      ),
      presets: findPresets(query, most),
    }
  },
  state: () => stateOf(desk()),
  measure: seconds => measure(engineNow(), seconds),
  apply: text => {
    const asked = String(text)
    const done = flushSync(() => desk().apply(asked))
    return {
      ...done,
      problems: linkProblems(boardQuery(asked), desk().audio.mode !== 'off'),
    }
  },
  set: patch => {
    const { values, write, problems } = checkSet(patch)
    flushSync(() => {
      if (write.applied.length === 0) return
      desk().bank()
      desk().writeControls({ ...desk().getControls(), ...values })
    })
    return {
      ...write,
      problems: [
        ...problems,
        ...idleControls(values, desk().getControls(), DEFAULT_CONTROLS),
      ],
    }
  },
  route: patch => {
    const { routes, pulled, problems } = checkRoutes(patch)
    const { bay } = desk()
    let slots = bay.slots
    for (const key of pulled) {
      const at = slots.findIndex(s => s.target === key)
      if (at >= 0) slots = unpatch(slots, at)
    }
    for (const { target, ...routing } of routes) {
      const next = patchSlot(slots, target, routing)
      if (next === null)
        problems.push(
          `The bay holds ${N_SLOTS} routings and is full, so ${target} was left out. Pull one with { key: null }.`,
        )
      else slots = next.map(s => (s.target === target ? { ...s, on: true } : s))
    }
    flushSync(() => {
      if (slots === bay.slots) return
      desk().bank()
      bay.setSlots(slots)
      // A frozen bay would take the routing and show nothing.
      if (routes.length > 0 && bay.master === 0) bay.setMaster(1)
    })
    if (routes.some(r => hears(r.source)) && desk().audio.mode === 'off')
      problems.push(`${NO_SOUND} sound('video') plays the clip's own.`)
    return { motion: motion(), problems }
  },
  sound: input => {
    const mode = SCRIPT_INPUTS.find(m => m === input)
    if (mode === undefined)
      throw new Error(
        `sound takes ${SCRIPT_INPUTS.map(m => `"${m}"`).join(' or ')}, not ${JSON.stringify(input)}. A person picks a microphone or a file from the ♪ menu.`,
      )
    flushSync(() => desk().audio.select(mode))
    return stateOf(desk()).sound
  },
  undo: () => {
    const undone = desk().canUndo
    if (undone) {
      flushSync(() => desk().undo())
      // A morph would leave the board part-way when this returns.
      const to = window.vf?.glideTarget() ?? null
      if (to !== null) window.vf?.applyControls(to)
    }
    return { undone, state: stateOf(desk()) }
  },
  read: () => boardText(desk().boardOf(desk().getControls())),
  demos: () => DEMOS.map(d => ({ name: d.name, says: d.says, link: d.link })),
  controls: controlRanges,
})

export function useBoardApi(desk: BoardDesk) {
  const latest = useRef(desk)
  // No dep array: every verb reaches this render's state.
  useEffect(() => {
    latest.current = desk
  })
  useEffect(() => {
    const api = boardApi(() => latest.current)
    window.vfBoard = api
    return () => {
      if (window.vfBoard === api) window.vfBoard = undefined
    }
  }, [])
}
