// Code the reader writes in the lab, which makes a sound with Web Audio and says
// what each hit and note does to the picture. It only ever runs what was typed
// or handed over by a script in this tab, so it never goes in the address.

import { CONTROL_KEYS } from '../core/controls'
import { UNIPOLAR } from '../core/signal/modstate'
import { wear, wobble } from './looks'

import type { ControlKey, Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { ModSource } from '../core/signal/modstate'

export const FIRST_CODE = `// Change something and press Run.
const bpm = 132
const kicks = 'x...x...x...x.x.'
const notes = [
  33, 0, 33, 45, 0, 33, 36, 0,
  33, 0, 45, 33, 0, 40, 36, 0,
]

// The picture plays off a loose tape, cut into strips.
tv.set({ looseOn: 1, looseSlip: 1, loosePull: 14 })
// Each hit throws the strips apart.
tv.move('looseUnevenUs', 'hit', 0, 28)
// Each note picks the part that stays whole.
tv.move('looseAt', 'note', 0.2, 0.7)

every(60 / bpm / 4, (step, time) => {
  if (kicks[step % 16] === 'x') {
    kick(time)
    tv.hit(time)
  }
  const note = notes[step % 16]
  if (note > 0) {
    bass(time, note)
    tv.note(time, (note - 33) / 12)
  }
})

function kick(time) {
  const tone = new OscillatorNode(audio)
  const level = new GainNode(audio)
  tone.frequency.setValueAtTime(160, time)
  tone.frequency.exponentialRampToValueAtTime(45, time + 0.1)
  level.gain.setValueAtTime(0.9, time)
  level.gain.exponentialRampToValueAtTime(0.001, time + 0.35)
  tone.connect(level).connect(out)
  tone.start(time)
  tone.stop(time + 0.4)
}

function bass(time, note) {
  const tone = new OscillatorNode(audio, { type: 'sawtooth' })
  const filter = new BiquadFilterNode(audio)
  filter.Q.value = 12
  const level = new GainNode(audio)
  tone.frequency.value = 440 * 2 ** ((note - 69) / 12)
  filter.frequency.setValueAtTime(1400, time)
  filter.frequency.exponentialRampToValueAtTime(120, time + 0.15)
  level.gain.setValueAtTime(0.25, time)
  level.gain.exponentialRampToValueAtTime(0.001, time + 0.2)
  tone.connect(filter).connect(level).connect(out)
  tone.start(time)
  tone.stop(time + 0.25)
}
`

// How far ahead of the sound the code is asked for its steps, in seconds, and
// how often, in milliseconds. A busy page may miss a few turns.
const AHEAD = 0.15
const EVERY_MS = 25
const SHORTEST_STEP = 0.01

const SOURCES: readonly ModSource[] = [
  'hit',
  'note',
  'level',
  'sine',
  'triangle',
  'walk',
  'smooth',
  'hold',
]

const isControl = (key: string): key is ControlKey =>
  CONTROL_KEYS.some(k => k === key)
const checked = (key: string) => {
  if (!isControl(key)) throw new Error(`The TV has no setting "${key}".`)
  return key
}
const isSource = (name: string): name is ModSource =>
  SOURCES.some(s => s === name)

export const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : String(e)

/** Runs `code` until the function it hands back is called. Throws what the code
    throws as it starts, and hands `onError` what a step throws later. */
export function runSound(
  engine: Engine,
  code: string,
  onError: (message: string) => void,
): () => void {
  const { audioState } = engine
  const audio = audioState.context()
  const out = audio.createGain()
  const patch: Partial<Controls> = {}
  const mod: ModSlot[] = []
  const loops: {
    seconds: number
    play: (step: number, time: number) => void
    step: number
    next: number
  }[] = []
  let due: { time: number; act: () => void }[] = []

  const at = (time: number, act: () => void) => {
    due.push({ time, act })
  }
  const tv = {
    set: (settings: Record<string, number>) => {
      for (const [key, value] of Object.entries(settings))
        patch[checked(key)] = value
    },
    move: (key: string, source: string, from: number, to: number, hz = 1) => {
      const target = checked(key)
      if (!isSource(source))
        throw new Error(
          `Nothing called "${source}" moves a setting. Use ${SOURCES.join(', ')}.`,
        )
      const oneWay = UNIPOLAR.has(source)
      const range = [Math.min(from, to), Math.max(from, to)] as const
      const way = to < from ? -1 : 1
      patch[target] = oneWay ? from : (from + to) / 2
      mod.push(
        wobble(
          mod.length + 1,
          target,
          source,
          hz,
          way * (oneWay ? 1 : 0.5),
          range,
        ),
      )
    },
    hit: (time: number, strength = 1) =>
      at(time, () => audioState.strike(strength)),
    // From 0 for the lowest note to 1 for the highest.
    note: (time: number, height: number) =>
      at(time, () => {
        audioState.note = height * 2 - 1
      }),
  }
  const every = (
    seconds: number,
    play: (step: number, time: number) => void,
  ) => {
    if (!(seconds >= SHORTEST_STEP))
      throw new Error(`A step lasts at least ${SHORTEST_STEP} seconds.`)
    loops.push({ seconds, play, step: 0, next: audio.currentTime + 0.05 })
  }

  // oxlint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call -- running what the reader typed is the point of the page
  new Function('audio', 'out', 'tv', 'every', code)(audio, out, tv, every)
  wear(engine, { patch, mod })

  const unplug = audioState.playNode(out)
  const offFrame = audioState.onFrame(() => {
    // The code says when it hits, so the kick detector stays out of it.
    audioState.holdDetector()
    const now = audioState.nodeTime()
    if (now === null) return
    const ready = due.filter(d => d.time <= now)
    due = due.filter(d => d.time > now)
    for (const { act } of ready) act()
  })
  const stop = () => {
    clearInterval(timer)
    offFrame()
    unplug()
    audioState.note = null
  }
  const turn = () => {
    try {
      for (const loop of loops) {
        // A tab that slept picks up from now, and drops what it missed.
        loop.next = Math.max(loop.next, audio.currentTime)
        while (loop.next < audio.currentTime + AHEAD) {
          loop.play(loop.step, loop.next)
          loop.step++
          loop.next += loop.seconds
        }
      }
    } catch (e) {
      stop()
      onError(messageOf(e))
    }
  }
  const timer = setInterval(turn, EVERY_MS)
  return stop
}
