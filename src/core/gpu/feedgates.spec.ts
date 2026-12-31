import { describe, expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../controls'
import {
  aFeedOn,
  aShuttleFed,
  bAirOn,
  bChainOn,
  bCvOn,
  bFeedOn,
  bOn,
  busShuttle,
  bWaveOn,
  FEEDS,
  feedDeck,
  buildFaults,
  feedFaults,
  feedShuttle,
} from './feedgates'

import type { Controls } from '../controls'

// The feed table's own field names — what a per-source fault is declared as,
// independent of which input's control key it resolves to.
type FeedFault = keyof (typeof FEEDS)['a']

const at = (patch: Partial<Controls>): Controls => ({
  ...DEFAULT_CONTROLS,
  ...patch,
})

// Every way a control can turn a gate on, so a combination nobody thought to
// try by hand is still covered. Each entry is one control off its default.
const KNOBS: Partial<Controls>[] = [
  {},
  { aScramble: 1 },
  { aTermination: -1 },
  { aTermination: 1 },
  { aNoiseIre: 5 },
  { aPolarity: 1 },
  { aHumIre: 12 },
  { aHumIre: -12 },
  { aConnector: 0.5 },
  { aDropoutRate: 10 },
  { aPause: 0.8 },
  { aChromaPin: 0.6 },
  { aChromaPin: -1 },
  { aSeriesCapMHz: 1 },
  { bScramble: 1 },
  { bTermination: -1 },
  { bNoiseIre: 5 },
  { bPolarity: 1 },
  { bHumIre: 12 },
  { bHumIre: -12 },
  { bConnector: 0.5 },
  { bDropoutRate: 10 },
  { bPause: 0.8 },
  { bShuttleX: 5 },
  { bHeadClog: 0.8 },
  { aHeadClog: 0.8 },
  { bShuttleX: 0 },
  { bChromaPin: 1 },
  { bChromaPin: -1 },
  { bSeriesCapMHz: 1 },
  { bGain: 0.5 },
  { bGain: -0.5 },
  { bRing: 0.5 },
  { aGain: 0.5 },
  { pipMix: 0.7 },
  { busCut: 0.3 },
  { busSound: 0.8 },
  { busKey: 0.6 },
  { bLeak: 0.05 },
  { bGenlock: 1 },
  { bGenlock: 1, bGain: 0.5 },
  { bGenlock: 1, bGain: -0.5 },
  { bGenlock: 1, bPause: 0.8 },
  { bGenlock: 1, bGain: 0.5, bShuttleX: -3 },
  { bGenlock: 1, bRing: 0.5 },
  { bGenlock: 1, bNoiseIre: 5 },
  { bGenlock: 1, busCut: 0.3 },
  { bGenlock: 1, busSound: 0.8 },
  { bGenlock: 1, bLeak: 0.05 },
  { bGain: 0.5, bPause: 0.8, bScramble: 1 },
  { synthCvSrc: 2 },
  { synthCvSrc: 2, synthDelayUs: 1 },
  { synthCvSrc: 2, synthVca: 0.5, bGenlock: 1 },
  { synthCvSrc: 2, synthSyncIre: 20, bNoiseIre: 5 },
  { synthCvSrc: 1, synthDelayUs: 1 },
  { rfCochannel: 0.5 },
  { rfCochannel: 0.5, bNoiseIre: 5 },
]

describe('feed gates', () => {
  // The invariant the pass graph rests on. bFeedOn dispatching without bWaveOn
  // would damage a buffer nothing reads; bWaveOn without bChainOn would encode
  // a waveform from chroma nothing wrote this frame, and bOn without bChainOn
  // would leave mix_b reading the same stale chroma. Both are a stale frame on
  // screen, and nothing reports them.
  it('nests the B gates', () => {
    for (const patch of KNOBS)
      for (const bEnabled of [false, true]) {
        const c = at(patch)
        const where = `${JSON.stringify(patch)} bEnabled=${bEnabled}`
        if (bFeedOn(c, bEnabled))
          expect(bWaveOn(c, bEnabled), `bFeedOn ⊄ bWaveOn: ${where}`).toBe(true)
        if (bWaveOn(c, bEnabled))
          expect(bChainOn(c, bEnabled), `bWaveOn ⊄ bChainOn: ${where}`).toBe(
            true,
          )
        if (bOn(c, bEnabled))
          expect(bChainOn(c, bEnabled), `bOn ⊄ bChainOn: ${where}`).toBe(true)
      }
  })

  it("runs B's chain for A's boxes with B off the bus", () => {
    const c = at({ synthCvSrc: 2, synthDelayUs: 1 })
    expect(bCvOn(c, true)).toBe(true)
    expect(bWaveOn(c, true)).toBe(true)
    expect(bOn(c, true)).toBe(false)
    expect(bCvOn(c, false)).toBe(false)
    expect(bCvOn(at({ synthCvSrc: 2 }), true)).toBe(false)
    expect(bCvOn(at({ synthCvSrc: 1, synthDelayUs: 1 }), true)).toBe(false)
  })

  it('encodes B on the air for the tuner with the mixer left out', () => {
    const c = at({ rfCochannel: 0.5 })
    expect(bAirOn(c, true)).toBe(true)
    expect(bWaveOn(c, true)).toBe(true)
    expect(bChainOn(c, true)).toBe(true)
    expect(bOn(c, true)).toBe(false)
    expect(bAirOn(c, false)).toBe(false)
    expect(bAirOn(at({}), true)).toBe(false)
  })

  // Source B switched off is the whole B chain switched off — but not A's feed,
  // which is the cable into the program bus and owes B nothing for its faults.
  // That asymmetry is why Feed A sits on the Source spine and Feed B in the A/B
  // section. Every knob here leaves A's deck at play speed.
  it('keeps A’s faults independent of source B', () => {
    for (const patch of KNOBS) {
      const c = at(patch)
      expect(bOn(c, false)).toBe(false)
      expect(bWaveOn(c, false)).toBe(false)
      expect(bFeedOn(c, false)).toBe(false)
      expect(aFeedOn(c, false)).toBe(aFeedOn(c, true))
    }
    expect(aFeedOn(at({ aPause: 0.8 }), false)).toBe(true)
    expect(aFeedOn(at({ aNoiseIre: 5 }), false)).toBe(true)
  })

  it('leaves a clean board dispatching nothing', () => {
    const c = at({})
    expect(aFeedOn(c, true)).toBe(false)
    expect(bOn(c, true)).toBe(false)
    for (const src of ['a', 'b'] as const)
      expect(feedFaults(c, src)).toBe(false)
  })

  // Genlock implies a time-base corrector, so it strips the paused deck's
  // timing damage — the button becomes a plain freeze frame and feedB has
  // nothing to do. Amplitude damage still rides through the clean dissolve.
  it('strips a held deck’s damage on the genlocked path only', () => {
    const held = { bGain: 0.5, bPause: 0.8 }
    expect(bFeedOn(at(held), true)).toBe(true)
    expect(bFeedOn(at({ ...held, bGenlock: 1 }), true)).toBe(false)
    expect(bFeedOn(at({ ...held, bGenlock: 1, bNoiseIre: 5 }), true)).toBe(true)
  })

  it('runs B’s feed off play speed on both paths, with the strips lined up behind the TBC', () => {
    const search = { bGain: 0.5, bShuttleX: 5 }
    expect(bFeedOn(at(search), true)).toBe(true)
    expect(bFeedOn(at({ ...search, bGenlock: 1 }), true)).toBe(true)
    const deck = { bars: 4, phase: 2, stepped: false }
    expect(feedShuttle(at(search), 'b', deck, true).stripSkew).toBeGreaterThan(
      0,
    )
    expect(
      feedShuttle(at({ ...search, bGenlock: 1 }), 'b', deck, true),
    ).toEqual({
      shuttleBars: 4,
      shuttlePhase: 2,
      stripSkew: 0,
    })
  })

  it('strips a genlocked paused B’s capstan wander and vertical hunt', () => {
    const held = { pause: 0.8, shift: 12.5, bar: 140, row: 2 }
    const search = { bPause: 0.8, bShuttleX: 0 }
    expect(feedDeck(at({ ...search, bGenlock: 1 }), 'b', held)).toEqual({
      pause: 0,
      shift: 0,
      bar: 140,
      row: 0,
    })
    expect(feedDeck(at(search), 'b', held)).toEqual(held)
    expect(feedDeck(at({ ...search, bGenlock: 1 }), 'a', held)).toEqual(held)
  })

  // A's deck is the program deck, so alone its crossings belong to the bus.
  it('keeps A’s transport on the bus with nothing summed after it', () => {
    const deck = { bars: 4, phase: 2, stepped: false }
    for (const c of [
      at({ shuttleX: 5 }),
      at({ shuttleX: 5, bGain: 0.5, bGenlock: 1 }),
      at({ shuttleX: 5, pipMix: 0.7 }),
    ]) {
      expect(aShuttleFed(c, true)).toBe(false)
      expect(feedShuttle(c, 'a', deck, true)).toEqual({
        shuttleBars: 0,
        shuttlePhase: 0,
        stripSkew: 0,
      })
      expect(busShuttle(c, deck, true)).toEqual(deck)
    }
    expect(aShuttleFed(at({ shuttleX: 5, bGain: 0.5 }), false)).toBe(false)
  })

  // Off play speed into a dirty sum, A's bars and strip timing are A's alone,
  // and the bus draws none of them a second time.
  it('moves A’s transport into its feed when B is summed dirty', () => {
    const deck = { bars: -1, phase: 2, stepped: false }
    for (const mix of [{ bGain: 0.5 }, { bRing: 0.5 }, { mixPot: 1 }]) {
      const c = at({ shuttleX: 0, ...mix })
      expect(aShuttleFed(c, true)).toBe(true)
      expect(aFeedOn(c, true)).toBe(true)
      const fed = feedShuttle(c, 'a', deck, true)
      expect(fed.shuttleBars).toBe(-1)
      expect(fed.shuttlePhase).toBe(2)
      expect(fed.stripSkew).toBeGreaterThan(0)
      expect(busShuttle(c, deck, true).bars).toBe(0)
    }
    expect(aShuttleFed(at({ shuttleX: 1, bGain: 0.5 }), true)).toBe(false)
  })

  // The fader is clamped to [0,1] by the genlocked branch, so a negative bGain
  // is a closed fader — dispatching a full re-encode of B for it produced a
  // frame identical to the one A had already written.
  it('treats a negative fader as closed when genlocked', () => {
    expect(bWaveOn(at({ bGain: -0.5 }), true)).toBe(true)
    expect(bWaveOn(at({ bGain: -0.5, bGenlock: 1 }), true)).toBe(false)
    expect(bOn(at({ bGain: -0.5, bGenlock: 1 }), true)).toBe(false)
  })

  // Both reach the bus past a closed fader, on either path, so B's waveform has
  // to be materialized for them or mix_b resamples a buffer nothing wrote.
  it('opens B for the cut, the A/B switch and the leak with the fader shut', () => {
    for (const bGenlock of [0, 1])
      for (const patch of [
        { busCut: 0.3 },
        { busSound: 0.8 },
        { busKey: 0.6 },
        { bLeak: 0.05 },
      ]) {
        const c = at({ ...patch, bGenlock })
        expect(c.bGain).toBe(0)
        expect(bWaveOn(c, true)).toBe(true)
        expect(bOn(c, true)).toBe(true)
        expect(bWaveOn(c, false)).toBe(false)
      }
  })

  // The feeds decorrelate their noise from the program bus and from each other
  // by gen seed; two feeds sharing one would make A's snow and B's identical.
  it('gives each feed its own generation seed', () => {
    expect(FEEDS.a.gen).not.toBe(FEEDS.b.gen)
  })

  // The failure this exists for: a fault added to the FEEDS table and to
  // a feed shader but not to feedFaults dispatches no pass, so its slider does
  // nothing until some *other* fault on the same input happens to be up — which
  // reads as an intermittent bug rather than a missing line. Every field in the
  // table has to be classified here, so adding one forces the choice rather
  // than defaulting to silence.
  //
  // OFF_GATE is everything that cannot open it on its own: `gen` is a seed,
  // scrambleMode / connectorMode / dropoutLen shape a fault some other field
  // turns on, and `pause` is deliberately outside feedFaults (see its comment).
  const OFF_GATE = [
    'gen',
    'scrambleMode',
    'connectorMode',
    'dropoutLen',
    'pause',
  ]
  // One value off default per trigger, in each direction the control travels:
  // the three signed ones only open the gate on !== 0, so a > 0 test would let
  // a daisy-chained terminator, the opposite mains leg or a lead on its luma
  // pin through silently.
  const OPENS: [Exclude<FeedFault, 'gen'>, number[]][] = [
    ['scramble', [1]],
    ['termination', [-1, 1]],
    ['noise', [5]],
    ['polarity', [1]],
    ['hum', [12, -12]],
    ['connector', [0.5]],
    ['dropoutRate', [10]],
    ['potOhms', [300]],
    ['potFiddle', [0.5]],
    ['chromaPin', [0.6, -1]],
    ['seriesCap', [1]],
    ['headClog', [0.8]],
  ]

  it('classifies every field of the feed table', () => {
    for (const src of ['a', 'b'] as const)
      expect(Object.keys(FEEDS[src]).toSorted()).toEqual(
        [...OFF_GATE, ...OPENS.map(([field]) => field)].toSorted(),
      )
  })

  it('opens the gate for every fault the table names', () => {
    for (const src of ['a', 'b'] as const)
      for (const [field, values] of OPENS)
        for (const v of values) {
          const c: Controls = { ...DEFAULT_CONTROLS, [FEEDS[src][field]]: v }
          expect(feedFaults(c, src), `${src}.${field} = ${v}`).toBe(true)
          // and it is this input's fault alone — the other feed stays clean,
          // which is the whole point of a per-source feed
          expect(feedFaults(c, src === 'a' ? 'b' : 'a')).toBe(false)
        }
  })
})

describe('buildFaults', () => {
  const deck = new Error('feed_deck: refused')
  const cable = new Error('feed_cable: refused')
  const built = {}

  it('is null when both halves built', () => {
    expect(buildFaults([built, built])).toBeNull()
  })

  it('names the half that failed, whichever it is', () => {
    expect(buildFaults([deck, built])).toBe('feed_deck: refused')
    expect(buildFaults([built, cable])).toBe('feed_cable: refused')
  })

  it('names both when both failed', () => {
    expect(buildFaults([deck, cable])).toBe(
      'feed_deck: refused\nfeed_cable: refused',
    )
  })
})
