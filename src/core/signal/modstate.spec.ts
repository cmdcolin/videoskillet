import { describe, expect, it } from 'vitest'

import { ModState, swungTo } from './modstate'

const step = (
  m: ModState,
  waves: Parameters<ModState['update']>[0],
  n: number,
  rand: () => number = () => 0.5,
) => {
  let out: number[] = []
  for (let i = 0; i < n; i++) out = m.update(waves, 0.3, 0.9, rand)
  return out
}

const spread = (a: number[]) => Math.max(...a) - Math.min(...a)

describe('ModState', () => {
  it('sine reaches +1 a quarter cycle in and is periodic', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'sine', rateHz: 1 } as const]
    expect(step(m, wave, 15)[0]).toBeCloseTo(1, 6)
    expect(step(m, wave, 45)[0]).toBeCloseTo(0, 6) // full cycle from start
  })

  it('triangle spans -1..1 bipolar', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'triangle', rateHz: 1 } as const]
    expect(step(m, wave, 30)[0]).toBeCloseTo(1, 6) // half cycle = peak
    expect(step(m, wave, 30)[0]).toBeCloseTo(-1, 6) // wrap = trough
  })

  it('turn runs from 0 to 1 at a steady rate and starts again', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'turn', rateHz: 1 } as const]
    expect(step(m, wave, 15)[0]).toBeCloseTo(0.25, 6)
    expect(step(m, wave, 30)[0]).toBeCloseTo(0.75, 6)
    expect(step(m, wave, 30)[0]).toBeCloseTo(0.25, 6)
  })

  it('keeps turns at one rate in step, whenever each was patched', () => {
    const m = new ModState()
    const first = { id: 0, source: 'turn', rateHz: 0.5 } as const
    step(m, [first], 37)
    const late = { id: 1, source: 'turn', rateHz: 0.5 } as const
    const other = { id: 2, source: 'turn', rateHz: 0.2 } as const
    const [a, b, c] = step(m, [first, late, other], 9)
    expect(b).toBe(a)
    expect(c).not.toBeCloseTo(a!, 3)
    // Left on its own, the late one carries on from where the pair had got to.
    expect(step(m, [late], 1)[0]).toBeCloseTo(a! + 0.5 / 60, 6)
  })

  it('a turn carries its control round, and the rest stop at the ends', () => {
    expect(swungTo('turn', 400, 0, 360)).toBe(40)
    expect(swungTo('turn', 200, -180, 180)).toBe(-160)
    expect(swungTo('turn', 90, 0, 360)).toBe(90)
    expect(swungTo('sine', 400, 0, 360)).toBe(360)
  })

  it('walk slews toward the sampled destination and stays bounded', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'walk', rateHz: 2 } as const]
    const vals = Array.from(
      { length: 120 },
      () => m.update(wave, 0, 0, () => 1)[0]!, // dest pinned at +1
    )
    expect(Math.max(...vals.map(Math.abs))).toBeLessThanOrEqual(1)
    expect(vals[119]).toBeGreaterThan(0.9) // converged toward +1
    expect(vals[10]).toBeLessThan(vals[60]!) // monotone-ish approach
  })

  it('audio followers pass the envelope through', () => {
    const m = new ModState()
    const out = m.update(
      [
        { id: 0, source: 'level', rateHz: 1 },
        { id: 1, source: 'hit', rateHz: 1 },
      ],
      0.3,
      0.9,
      () => 0.5,
    )
    expect(out).toEqual([0.3, 0.9])
  })

  it('sample & hold latches a stepped value once per cycle', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'hold', rateHz: 1 } as const]
    // held value only changes on the cycle wrap, so within a cycle it is flat
    const a = step(m, wave, 20, () => 0.75)
    const b = step(m, wave, 10, () => 0.75)
    expect(a[0]).toBe(b[0]) // still inside the same held step
    expect(a[0]).toBeGreaterThanOrEqual(-1)
    expect(a[0]).toBeLessThanOrEqual(1)
  })

  it('smooth noise is bounded and continuous', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'smooth', rateHz: 3 } as const]
    let prev = m.update(wave, 0, 0)[0]!
    for (let i = 0; i < 200; i++) {
      const v = m.update(wave, 0, 0)[0]!
      expect(Math.abs(v)).toBeLessThanOrEqual(1)
      expect(Math.abs(v - prev)).toBeLessThan(0.5) // no jumps
      prev = v
    }
  })

  it('lorenz stays bounded and is aperiodic', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'lorenz', rateHz: 4 } as const]
    const vals = Array.from({ length: 400 }, () => m.update(wave, 0, 0)[0]!)
    expect(Math.max(...vals.map(Math.abs))).toBeLessThanOrEqual(1)
    // never settles: the second half keeps moving as much as the first
    expect(spread(vals.slice(200))).toBeGreaterThan(0.3)
  })

  it('keeps a slot on its own phase when another slot is enabled', () => {
    // The caller compacts its slot list, so a wave's position shifts when an
    // earlier slot switches on. State follows the id, not the position: slot 1
    // must not inherit slot 3's running phase (nor restart it).
    const m = new ModState()
    const slot3 = { id: 3, source: 'sine', rateHz: 1 } as const
    step(m, [slot3], 15) // a quarter cycle in, alone in the list
    const [slot1Val, slot3Val] = m.update(
      [{ id: 1, source: 'sine', rateHz: 1 }, slot3],
      0,
      0,
      () => 0.5,
    )
    // slot 3 carried its own phase into frame 16; slot 1 began at zero. Keyed
    // by position these two would be swapped.
    expect(slot3Val).toBeCloseTo(Math.sin((2 * Math.PI * 16) / 60), 6)
    expect(slot1Val).toBeCloseTo(Math.sin((2 * Math.PI) / 60), 6)
  })

  it('resumes a slot where it left off after being switched off', () => {
    const m = new ModState()
    const wave = [{ id: 0, source: 'sine', rateHz: 1 } as const]
    step(m, wave, 15) // phase a quarter cycle in
    step(m, [], 10) // slot off: nothing advances it
    // picks up at frame 16, rather than restarting from zero
    expect(step(m, wave, 1)[0]).toBeCloseTo(
      Math.sin((2 * Math.PI * 16) / 60),
      6,
    )
  })

  describe('one-shot envelope', () => {
    const TRIG = [{ id: 0, source: 'trig', rateHz: 1 } as const]

    it('rests at zero until it is fired', () => {
      const m = new ModState()
      expect(step(m, TRIG, 120)[0]).toBe(0)
    })

    // The reason `fired` is a set rather than a flag read in the same call: a
    // press lands between two frames, and the next frame has to still see it.
    it('strikes to full on the first frame after a press', () => {
      const m = new ModState()
      m.fire(0)
      // one frame of decay has already run by the time the value comes back
      expect(step(m, TRIG, 1)[0]).toBeCloseTo(Math.exp(-1 / 60), 6)
    })

    it('decays to 1/e in a second at 1 Hz', () => {
      const m = new ModState()
      m.fire(0)
      expect(step(m, TRIG, 60)[0]).toBeCloseTo(Math.exp(-1), 4)
    })

    it('is unipolar and never overshoots', () => {
      const m = new ModState()
      m.fire(0)
      for (let f = 0; f < 90; f++) {
        const v = step(m, TRIG, 1)[0]
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
    })

    it('settles exactly on rest rather than approaching it forever', () => {
      const m = new ModState()
      m.fire(0)
      expect(step(m, TRIG, 900)[0]).toBe(0)
    })

    it('re-strikes from full rather than adding to what is left', () => {
      const m = new ModState()
      m.fire(0)
      const half = step(m, TRIG, 30)[0]
      expect(half).toBeLessThan(1)
      m.fire(0)
      expect(step(m, TRIG, 1)[0]).toBeCloseTo(Math.exp(-1 / 60), 6)
    })

    describe('ring', () => {
      const RING = [{ id: 0, source: 'ring', rateHz: 4 } as const]

      it('rests at zero until it is fired', () => {
        expect(Math.abs(step(new ModState(), RING, 120)[0]!)).toBe(0)
      })

      it('swings to both sides of rest after a strike', () => {
        const m = new ModState()
        m.fire(0)
        const values = Array.from({ length: 30 }, () => step(m, RING, 1)[0]!)
        expect(Math.max(...values)).toBeGreaterThan(0.3)
        expect(Math.min(...values)).toBeLessThan(-0.3)
      })

      it('swings smaller each cycle', () => {
        const m = new ModState()
        m.fire(0)
        const peak = (frames: number) =>
          Math.max(
            ...Array.from({ length: frames }, () =>
              Math.abs(step(m, RING, 1)[0]!),
            ),
          )
        const first = peak(15)
        const second = peak(15)
        expect(second).toBeLessThan(first)
      })

      it('settles exactly on rest', () => {
        const m = new ModState()
        m.fire(0)
        expect(Math.abs(step(m, RING, 1200)[0]!)).toBe(0)
      })

      it('restarts from the same phase on a re-strike', () => {
        const m = new ModState()
        m.fire(0)
        const first = step(m, RING, 3)[0]
        step(m, RING, 20)
        m.fire(0)
        expect(step(m, RING, 3)[0]).toBeCloseTo(first!, 6)
      })
    })

    it('fires every trigger in the bay at once and leaves the LFOs alone', () => {
      const m = new ModState()
      const waves = [
        { id: 0, source: 'trig', rateHz: 1 },
        { id: 1, source: 'sine', rateHz: 1 },
        { id: 2, source: 'trig', rateHz: 4 },
      ] as const
      m.fireAll(waves)
      const out = step(m, waves, 1)
      expect(out[0]).toBeGreaterThan(0.9)
      expect(out[2]).toBeGreaterThan(0.9)
      // the faster decay is already further down, which is what makes two
      // rates fired together read as one gesture with a tail
      expect(out[2]).toBeLessThan(out[0]!)
    })

    // Slot position is identity everywhere else in this file, and a trigger is
    // no exception: firing slot 0 must not strike slot 1's envelope.
    it('fires only the slot it was aimed at', () => {
      const m = new ModState()
      const waves = [
        { id: 0, source: 'trig', rateHz: 1 },
        { id: 1, source: 'trig', rateHz: 1 },
      ] as const
      m.fire(1)
      const out = step(m, waves, 1)
      expect(out[0]).toBe(0)
      expect(out[1]).toBeGreaterThan(0.9)
    })

    // A trigger waits for the next frame and no longer. The bay hands the engine
    // a compacted list, so a parked slot — or one at zero depth — is not on it at
    // all, and ⚡ on that row used to leave a press sitting in `fired` until the
    // slot came back. Two seconds or two minutes later the envelope struck
    // itself, at the velocity of a hit nobody remembered making.
    it('drops a press no routing was there to collect', () => {
      const m = new ModState()
      const parked = [{ id: 3, source: 'trig', rateHz: 2 } as const]
      m.fire(3)
      // frames run with slot 3 off the list
      step(m, [{ id: 0, source: 'sine', rateHz: 1 }], 120)
      // the run switch goes back on: the slot resumes at rest, not mid-strike
      expect(step(m, parked, 1)[0]).toBe(0)
    })

    // The same rule with nothing patched at all, which is the path that only
    // holds because the engine advances the bay every frame rather than skipping
    // an empty one.
    it('drops a press made while the bay is empty', () => {
      const m = new ModState()
      m.fire(0)
      step(m, [], 1)
      expect(step(m, [{ id: 0, source: 'trig', rateHz: 2 }], 1)[0]).toBe(0)
    })
  })

  it('tracks independent phase per slot', () => {
    const m = new ModState()
    const waves = [
      { id: 0, source: 'sine', rateHz: 1 },
      { id: 1, source: 'sine', rateHz: 2 },
    ] as const
    const out = step(m, waves, 15)
    expect(out[0]).toBeCloseTo(1, 6)
    expect(out[1]).toBeCloseTo(0, 6) // twice the rate: half cycle
  })
})

describe('climb', () => {
  const waves = [{ id: 0, source: 'climb', rateHz: 1 }] as const
  const kick = (m: ModState) => {
    m.update(waves, 0, 1)
    let out = 0
    for (let i = 0; i < 20; i++) out = m.update(waves, 0, 0)[0]!
    return out
  }

  it('rises a step on each hit and reaches the top on the seventh', () => {
    const m = new ModState()
    const levels = Array.from({ length: 7 }, () => kick(m))
    expect(levels[0]).toBeCloseTo(1 / 7, 1)
    expect(levels[6]).toBeCloseTo(1, 1)
    for (let i = 1; i < 7; i++)
      expect(levels[i]).toBeGreaterThan(levels[i - 1]!)
  })

  it('drops to rest on the hit after the top', () => {
    const m = new ModState()
    for (let i = 0; i < 7; i++) kick(m)
    expect(m.update(waves, 0, 1)[0]).toBe(0)
  })

  it('counts a hit once however long its envelope stays up', () => {
    const m = new ModState()
    for (let i = 0; i < 30; i++) m.update(waves, 0, 0.9)
    const held = m.update(waves, 0, 0.9)[0]!
    expect(held).toBeCloseTo(1 / 7, 2)
  })

  it('follows the phrase of a sound that knows its bars', () => {
    const m = new ModState()
    expect(m.update(waves, 0, 0, Math.random, 0.25)[0]).toBe(0.25)
    expect(m.update(waves, 0, 1, Math.random, 0.75)[0]).toBe(0.75)
  })
})

describe('the note', () => {
  const waves = [{ id: 1, source: 'note' as const, rateHz: 1 }]
  const at = (m: ModState, note: number | null) =>
    m.update(waves, 0, 0, Math.random, null, note)[0]!

  it('slides to a new note within a few frames and holds it', () => {
    const m = new ModState()
    for (let i = 0; i < 4; i++) at(m, 1)
    expect(at(m, 1)).toBeGreaterThan(0.98)
    for (let i = 0; i < 4; i++) at(m, -0.5)
    expect(at(m, -0.5)).toBeCloseTo(-0.5, 1)
  })

  it('settles to the middle when no melody plays', () => {
    const m = new ModState()
    for (let i = 0; i < 6; i++) at(m, 1)
    for (let i = 0; i < 10; i++) at(m, null)
    expect(Math.abs(at(m, null))).toBeLessThan(0.01)
  })
})
