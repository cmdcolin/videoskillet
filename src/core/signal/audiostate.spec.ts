import { afterEach, describe, expect, it, vi } from 'vitest'

import { rngFor } from '../rng'
import { analysisWindow, AudioState, hallTail } from './audiostate'
import { scorePlayer, songScore } from './songscore'

import type { AnalysisSource } from './audiostate'

describe('hall tail', () => {
  const energy = (a: Float32Array) => a.reduce((sum, v) => sum + v * v, 0)

  it('carries unit energy, whatever its length', () => {
    for (const len of [1000, 110250]) {
      const tail = hallTail(new Float32Array(len), rngFor(7))
      expect(energy(tail)).toBeCloseTo(1, 5)
    }
  })

  // The level claim the mix knob rests on: a send at gain 1 returns about as
  // much as it was given, so winding it up adds to the dry instead of washing
  // it out. White in, white through a unit-energy tail, out at the same RMS.
  it('returns what it is given, at gain 1', () => {
    const tail = hallTail(new Float32Array(2048), rngFor(11))
    const rand = rngFor(3)
    const dry = Float32Array.from({ length: 8192 }, () => rand() * 2 - 1)
    let wetEnergy = 0
    for (let i = tail.length; i < dry.length; i++) {
      let acc = 0
      for (let k = 0; k < tail.length; k++) acc += tail[k]! * dry[i - k]!
      wetEnergy += acc * acc
    }
    const span = dry.length - tail.length
    expect(Math.sqrt(wetEnergy / span)).toBeCloseTo(
      Math.sqrt(energy(dry) / dry.length),
      1,
    )
  })

  it('decays', () => {
    const tail = hallTail(new Float32Array(4096), rngFor(5))
    const half = tail.length / 2
    expect(energy(tail.subarray(half))).toBeLessThan(
      energy(tail.subarray(0, half)) / 10,
    )
  })
})

// A source of the shape a runtime with no Web Audio supplies, so the injected
// path can be exercised without an AudioContext — which is also the only way to
// exercise `update` at all under vitest.
const sourceOf = (sample: (i: number) => number): AnalysisSource => ({
  sampleRate: 48000,
  timeDomain: out => {
    for (let i = 0; i < out.length; i++) out[i] = sample(i)
  },
})

describe('analysis source', () => {
  it('leaves the per-line data silent with nothing injected and no graph', () => {
    const a = new AudioState()
    const data = a.update(1)
    expect(data.every(v => v === 0)).toBe(true)
    expect(a.level).toBe(0)
  })

  it('drives the per-line data from an injected window', () => {
    const a = new AudioState()
    a.setAnalysisSource(sourceOf(i => (i % 2 === 0 ? 0.5 : -0.5)))
    a.hear()
    const data = a.update(1)
    expect(data.some(v => v !== 0)).toBe(true)
    // The auto-gain normalises against the running peak, so a half-scale input
    // comes back near full scale rather than at the number that went in.
    expect(Math.max(...data)).toBeGreaterThan(0.5)
    expect(a.level).toBeGreaterThan(0)
  })

  it('clamps however hard it is driven', () => {
    const a = new AudioState()
    a.setAnalysisSource(sourceOf(() => 40))
    a.hear()
    const data = a.update(8)
    expect(Math.max(...data)).toBeLessThanOrEqual(2)
    expect(Math.min(...data)).toBeGreaterThanOrEqual(-2)
  })

  it('punches the onset envelope on a step in the low band', () => {
    const a = new AudioState()
    let loud = 0
    a.setAnalysisSource(
      sourceOf(i => loud * Math.sin((2 * Math.PI * 60 * i) / 48000)),
    )
    a.hear()
    expect(a.hit).toBe(0)
    loud = 0.6
    a.hear()
    expect(a.hit).toBe(1)
  })

  it('sizes its window to the analyser it stands in for', () => {
    const a = new AudioState()
    let asked = 0
    a.setAnalysisSource({
      sampleRate: 48000,
      timeDomain: out => {
        asked = out.length
      },
    })
    a.hear()
    // The offline renderer's own window is sized off this, so a disagreement
    // here is a short read there rather than an error.
    expect(asked).toBe(analysisWindow(48000))
  })

  it('hands the buzz to a sink instead of the speakers', () => {
    const a = new AudioState()
    const taps: number[] = []
    a.setBuzzSink((tap, drive, crackle) => {
      taps.push(tap.length, drive, crackle)
    })
    a.pushBuzz(new Float32Array(8), 0.5, 0)
    expect(taps).toEqual([8, 0.5, 0])
    // Zero drive and zero crackle together are the master gate, and it comes
    // before the sink: a session with the sound off must not compute a track
    // nobody asked for.
    a.pushBuzz(new Float32Array(8), 0, 0)
    expect(taps).toEqual([8, 0.5, 0])
  })

  it('passes impulse crackle on with the picture buzz off', () => {
    const a = new AudioState()
    const taps: number[] = []
    a.setBuzzSink((_tap, drive, crackle) => {
      taps.push(drive, crackle)
    })
    a.pushBuzz(new Float32Array(8), 0, 1)
    expect(taps).toEqual([0, 1])
  })
})

describe('a live sound with a beat', () => {
  it('strikes each kick once, on the frame it sounds', async () => {
    const step = 0.125
    const a = new AudioState()
    const first = 1 / 60 + 0.004
    let now = 0
    const kick = (t: number) => {
      const into = t % (4 * step)
      return 0.6 * Math.exp(-into * 12) * Math.sin(2 * Math.PI * 60 * into)
    }
    a.setAnalysisSource({
      sampleRate: 48000,
      timeDomain: out => {
        for (let i = 0; i < out.length; i++)
          out[i] = kick(Math.max(0, now - (out.length - 1 - i) / 48000))
      },
      now: () => now,
    })
    a.learnBeat(() =>
      Promise.resolve({
        bpm: 120,
        // Counted from the first frame heard.
        start: 4 * step - first,
        steps: 128,
        kick: Array.from({ length: 32 }, (_, n) => n * 4),
      }),
    )
    const late: number[] = []
    for (let frame = 1; frame < 60 * 24; frame++) {
      now = first + (frame - 1) / 60
      a.hear()
      if (a.hit === 1 && now > 18) late.push(now % (4 * step))
      a.update(1)
      await Promise.resolve()
      await Promise.resolve()
    }
    expect(late).toHaveLength(12)
    expect(Math.max(...late)).toBeLessThan(1 / 60)
  })
})

describe('a struck onset envelope', () => {
  const quiet = () => {
    const a = new AudioState()
    a.setAnalysisSource(sourceOf(() => 0))
    return a
  }

  it('reads full on the frame of a strike, whatever the detector hears', () => {
    const a = quiet()
    a.strike()
    a.hear()
    expect(a.hit).toBe(1)
  })

  it('falls away once a frame has been drawn with it', () => {
    const a = quiet()
    a.strike()
    a.hear()
    a.hear()
    expect(a.hit).toBe(1)
    a.update(1)
    a.hear()
    expect(a.hit).toBeLessThan(0.9)
  })

  it('fades by the clock, however many frames are drawn', () => {
    const after = (seconds: number, fps: number) => {
      const a = quiet()
      a.strike()
      a.hear()
      a.update(1)
      for (let n = 0; n < Math.round(seconds * fps); n++) {
        a.hear(undefined, 1 / fps)
        a.update(1)
      }
      return a.hit
    }
    const usual = after(0.2, 60)
    expect(usual).toBeCloseTo(0.82 ** 12, 6)
    for (const fps of [10, 15, 20, 30, 120])
      expect(after(0.2, fps), `${fps} fps`).toBeCloseTo(usual, 6)
  })

  it('keeps the detector out for the same time at any frame rate', () => {
    const heardAfter = (fps: number) => {
      const a = new AudioState()
      let loud = 0
      a.setAnalysisSource(
        sourceOf(i => loud * Math.sin((2 * Math.PI * 60 * i) / 48000)),
      )
      a.strike()
      for (let n = 0; n < fps * 10; n++) {
        loud = n % (fps / 2) < fps / 4 ? 0.6 : 0
        a.hear(undefined, 1 / fps)
        a.update(1)
        if (n > 0 && a.hit === 1) return n / fps
      }
      return Infinity
    }
    for (const fps of [20, 60, 120]) {
      expect(heardAfter(fps), `${fps} fps`).toBeGreaterThanOrEqual(1.9)
      expect(heardAfter(fps), `${fps} fps`).toBeLessThan(3)
    }
  })

  it('goes on listening after a kick by hand', () => {
    const a = new AudioState()
    let loud = 0
    a.setAnalysisSource(
      sourceOf(i => loud * Math.sin((2 * Math.PI * 60 * i) / 48000)),
    )
    a.strikeByHand()
    let next = Infinity
    for (let n = 0; n < 120 && next === Infinity; n++) {
      loud = n % 30 < 15 ? 0.6 : 0
      a.hear()
      a.update(1)
      if (n > 10 && a.hit === 1) next = n / 60
    }
    expect(next).toBeLessThan(1.2)
  })

  it('lets a strike fade with no sound to read', () => {
    const a = new AudioState()
    a.strike()
    a.hear()
    expect(a.hit).toBe(1)
    a.update(1)
    for (let f = 0; f < 10; f++) a.hear()
    expect(a.hit).toBeLessThan(0.25)
  })

  it('shows a cue’s strike in the frame that calls it, until it is let go', () => {
    const a = quiet()
    const stop = a.onFrame(() => a.strike())
    a.hear()
    expect(a.hit).toBe(1)
    stop()
    a.update(1)
    a.hear()
    expect(a.hit).toBeLessThan(0.9)
  })

  it('stays still through a break in the score, and hears the sound when it stops', () => {
    const a = new AudioState()
    let loud = 0
    a.setAnalysisSource(
      sourceOf(i => loud * Math.sin((2 * Math.PI * 60 * i) / 48000)),
    )
    const score = songScore({ bpm: 120, steps: 128, kick: [0] })
    const play = scorePlayer(a)
    let now = 0
    const stop = a.onFrame(() => play(score, now))
    const frames = (count: number) => {
      let struck = 0
      for (let i = 0; i < count; i++) {
        loud = i % 30 < 15 ? 0.6 : 0
        a.hear()
        if (a.hit === 1) struck++
        a.update(1)
        now += 1 / 60
      }
      return struck
    }
    expect(frames(600)).toBe(1)
    stop()
    expect(frames(600)).toBeGreaterThan(5)
  })

  it('leaves the next input to the detector when a sequenced one goes', () => {
    const a = new AudioState()
    let loud = 0
    a.setAnalysisSource(
      sourceOf(i => loud * Math.sin((2 * Math.PI * 60 * i) / 48000)),
    )
    a.strike()
    a.disconnect()
    a.hear()
    loud = 0.6
    a.hear()
    expect(a.hit).toBe(1)
  })
})

describe('a sound made of nodes', () => {
  const node = () => {
    const made = {
      gain: { value: 1, setTargetAtTime: vi.fn() },
      delayTime: { value: 0 },
      frequency: { value: 0 },
      connect: vi.fn((to: unknown) => to),
      disconnect: vi.fn(),
    }
    return made
  }
  const stub = () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        currentTime = 10
        sampleRate = 48000
        outputLatency = 0.03
        baseLatency = 0
        destination = node()
        createGain = node
        createDelay = node
        createBiquadFilter = node
        createConvolver = node
        createAnalyser = () => ({ ...node(), getFloatTimeDomainData: () => {} })
        createBuffer = () => ({ getChannelData: () => new Float32Array(8) })
        resume = () => Promise.resolve()
      },
    )
  }
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('has no clock until there is a sound', () => {
    expect(new AudioState().nodeTime()).toBe(null)
  })

  // The room hears a node 50 ms and the output latency after it plays, and sees
  // a frame until `seenIn + upFor` from now.
  it('says what the room hears as the frame leaves the screen', () => {
    stub()
    const a = new AudioState()
    a.context()
    a.hear({ seenIn: 0.033, upFor: 0.017 })
    expect(a.nodeTime()).toBeCloseTo(10 + 0.05 - 0.03 - 0.05)
  })

  it('fades a node before it takes it out', () => {
    stub()
    vi.useFakeTimers()
    const a = new AudioState()
    const synth = node()
    const unplug = a.playNode(synth as unknown as AudioNode)
    expect(a.active).toBe(true)
    unplug()
    unplug()
    expect(a.active).toBe(false)
    expect(synth.disconnect).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(synth.disconnect).toHaveBeenCalledTimes(1)
  })
})
