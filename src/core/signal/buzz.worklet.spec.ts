import { describe, expect, it } from 'vitest'

import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const SAMPLE_RATE = 48000
const BLOCK = 128
const LINES = 525

type Listener = (e: { data: { samples: Float32Array } }) => void

interface Processor {
  process(inputs: unknown, outputs: Float32Array[][]): boolean
}

function load() {
  const listeners: Listener[] = []
  const clock = { currentTime: 0 }
  let made: (new () => Processor) | undefined
  class AudioWorkletProcessor {
    port = {
      addEventListener: (_: string, f: Listener) => listeners.push(f),
      start: () => {},
    }
  }
  const context = {
    AudioWorkletProcessor,
    sampleRate: SAMPLE_RATE,
    registerProcessor: (_: string, c: new () => Processor) => {
      made = c
    },
    get currentTime() {
      return clock.currentTime
    },
  }
  runInNewContext(
    readFileSync(new URL('./buzz.worklet.js', import.meta.url), 'utf8'),
    context,
  )
  if (made === undefined) throw new Error('worklet registered nothing')
  const send = (samples: Float32Array) => {
    for (const f of listeners) f({ data: { samples } })
  }
  return { processor: new made(), clock, send }
}

interface Feed {
  seconds: number
  fps: (t: number) => number
  on?: (t: number) => boolean
  markAt?: number
  firstAt?: number
  callbackBlocks?: number
}

// Frames arrive at `fps(t)` from `firstAt` while `on(t)` holds, each a constant
// 0.5 except the first frame after `markAt`, which is 1. The audio thread
// renders `callbackBlocks` blocks per callback and handles messages only
// between callbacks, as browsers do. Returns the starved blocks in each second
// of audio and how long the marker took to reach the output.
function run({
  seconds,
  fps,
  on = () => true,
  markAt = Infinity,
  firstAt = 0,
  callbackBlocks = 1,
}: Feed) {
  const { processor, clock, send } = load()
  const out = [[new Float32Array(BLOCK)]]
  const starved = Array.from({ length: seconds }, () => 0)
  const dt = BLOCK / SAMPLE_RATE
  let nextFrame = firstAt
  let markedAt = Infinity
  let heardAt = Infinity
  for (let n = 0; n * dt < seconds; n++) {
    const t = n * dt
    clock.currentTime = t
    if (n % callbackBlocks === 0) {
      for (; nextFrame <= t; nextFrame += 1 / fps(nextFrame)) {
        if (on(nextFrame)) {
          const mark = nextFrame >= markAt && markedAt === Infinity
          if (mark) markedAt = t
          send(new Float32Array(LINES).fill(mark ? 1 : 0.5))
        }
      }
    }
    processor.process([], out)
    const last = out[0]![0]!.at(-1)!
    if (on(t) && last < 0.49) starved[Math.floor(t)]!++
    if (last > 0.75 && heardAt === Infinity) heardAt = t
  }
  return { starved, lag: heardAt - markedAt }
}

const sum = (xs: number[]) => xs.reduce((a, n) => a + n, 0)

describe('the buzz worklet', () => {
  it('plays a steady frame rate without a gap once primed', () => {
    const { starved, lag } = run({ seconds: 4, fps: () => 60, markAt: 3 })
    expect(starved.slice(1)).toEqual([0, 0, 0])
    expect(lag).toBeLessThan(0.09)
  })

  it('starts playing when the first frame arrives after the audio has', () => {
    const { starved } = run({ seconds: 3, fps: () => 60, firstAt: 0.05 })
    expect(starved.slice(1)).toEqual([0, 0])
  })

  it('plays through audio callbacks that each take several frames', () => {
    for (const callbackBlocks of [8, 16, 32]) {
      const { starved } = run({ seconds: 6, fps: () => 60, callbackBlocks })
      expect(starved.slice(1)).toEqual([0, 0, 0, 0, 0])
    }
  })

  it('follows the auto frame lock from 60 to 30 fps within a second', () => {
    const { starved } = run({ seconds: 8, fps: t => (t < 3 ? 60 : 30) })
    expect(starved[3]).toBeLessThan(100)
    expect(starved.slice(4)).toEqual([0, 0, 0, 0])
  })

  it('keeps the delay short when the frame lock lets go', () => {
    const { starved, lag } = run({
      seconds: 6,
      fps: t => (t < 3 ? 30 : 60),
      markAt: 4.5,
    })
    expect(starved.slice(1)).toEqual([0, 0, 0, 0, 0])
    expect(lag).toBeLessThan(0.15)
  })

  it('rides out jittery frame times and the odd long frame', () => {
    let seed = 1
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const fps = () =>
      rand() < 1 / 30 ? 1 / 0.07 : 1 / (1 / 60 + (rand() - 0.5) * 0.012)
    const { starved } = run({ seconds: 8, fps, callbackBlocks: 8 })
    expect(sum(starved.slice(1))).toBeLessThan(40)
  })

  it('resumes at full rate after the drive has been at zero', () => {
    const { starved } = run({
      seconds: 10,
      fps: () => 60,
      on: t => t < 2 || t >= 5,
    })
    expect(starved.slice(6)).toEqual([0, 0, 0, 0])
  })
})
