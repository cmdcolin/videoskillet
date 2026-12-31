// Which of source B's and the two feeds' passes have anything to do this
// frame, as pure functions of the controls. They live outside Engine because
// they are the one part of the pass graph that is decidable without a GPU —
// and because the containment between them is an invariant worth a test rather
// than a comment: break it one way and mix_b resamples a bComp buffer nothing
// wrote this frame, break it the other and a full re-encode of B runs to
// produce a frame identical to A's.
//
//   bFeedOn ⊆ bWaveOn ⊆ bChainOn, and bOn ⊆ bChainOn
//
// Engine holds the same predicates as bound methods so the pass `when()`
// callbacks, the bind-group swap and the uniform packing all read one answer.

import { insetShown } from '../controls'
import { STRIP_OFFSET } from '../signal/crossings'

import type { ControlKey, Controls } from '../controls'
import type { Crossings } from '../signal/capstan'
import type { DeckPause } from '../signal/mixstate'

export type FeedSource = 'a' | 'b'

// Why the feeds cannot run, or null when both halves built. It names every half
// that failed, because an error report that names one reads as the other having
// built.
export const buildFaults = (halves: readonly object[]): string | null => {
  const faults = halves.filter(h => h instanceof Error).map(e => e.message)
  return faults.length > 0 ? faults.join('\n') : null
}

// The two per-source feeds, as the control keys each one reads. feed_deck.wgsl
// and feed_cable.wgsl state every mechanism once and read whichever source's
// values their instance was bound to, so the two feeds differ only by this table: adding a per-source
// fault is one entry here plus one block in a shader, not a pair of symmetric
// edits that can silently fall out of step.
//
// `gen` sits far above the dub generations (0..MAX_GENS) purely to decorrelate
// each feed's noise seeds from the program-bus channel's and from each other.
export const FEEDS = {
  a: {
    gen: 101,
    scramble: 'aScramble',
    scrambleMode: 'aScrambleMode',
    termination: 'aTermination',
    noise: 'aNoiseIre',
    polarity: 'aPolarity',
    hum: 'aHumIre',
    connector: 'aConnector',
    connectorMode: 'aConnectorMode',
    potOhms: 'aPotOhms',
    potFiddle: 'aPotFiddle',
    dropoutRate: 'aDropoutRate',
    dropoutLen: 'aDropoutLenUs',
    pause: 'aPause',
    chromaPin: 'aChromaPin',
    seriesCap: 'aSeriesCapMHz',
    headClog: 'aHeadClog',
  },
  b: {
    gen: 102,
    scramble: 'bScramble',
    scrambleMode: 'bScrambleMode',
    termination: 'bTermination',
    noise: 'bNoiseIre',
    polarity: 'bPolarity',
    hum: 'bHumIre',
    connector: 'bConnector',
    connectorMode: 'bConnectorMode',
    potOhms: 'bPotOhms',
    potFiddle: 'bPotFiddle',
    dropoutRate: 'bDropoutRate',
    dropoutLen: 'bDropoutLenUs',
    pause: 'bPause',
    chromaPin: 'bChromaPin',
    seriesCap: 'bSeriesCapMHz',
    headClog: 'bHeadClog',
  },
} as const satisfies Record<
  FeedSource,
  { gen: number } & Record<
    | 'scramble'
    | 'scrambleMode'
    | 'termination'
    | 'noise'
    | 'polarity'
    | 'hum'
    | 'connector'
    | 'connectorMode'
    | 'potOhms'
    | 'potFiddle'
    | 'dropoutRate'
    | 'dropoutLen'
    | 'pause'
    | 'chromaPin'
    | 'seriesCap'
    | 'headClog',
    ControlKey
  >
>

// Whether this source's feed carries any amplitude damage — the faults both
// feeds share. The paused deck is deliberately not in here: A's engages its
// feed outright, B's only on the dirty path, and those two conditions are the
// whole difference between the gates below.
//
// The three signed entries have to test `!== 0`, not `> 0`: a daisy-chained
// terminator is negative, a ground loop on the opposite mains leg is a hum bar
// 180 degrees round, and a negative pin is the lead's colour wire out of the
// jack, each a fault whichever way it points.
export function feedFaults(c: Controls, src: FeedSource): boolean {
  const f = FEEDS[src]
  return (
    c[f.scramble] > 0 ||
    c[f.termination] !== 0 ||
    c[f.noise] > 0 ||
    c[f.polarity] > 0 ||
    c[f.hum] !== 0 ||
    c[f.connector] > 0 ||
    c[f.potOhms] > 0 ||
    c[f.potFiddle] > 0 ||
    c[f.dropoutRate] > 0 ||
    c[f.chromaPin] !== 0 ||
    c[f.seriesCap] > 0 ||
    c[f.headClog] > 0
  )
}

// Whether any of the three boxes on A's cable is patched in.
const boxesOn = (c: Controls) =>
  c.synthDelayUs > 0 || c.synthVca > 0 || c.synthSyncIre > 0

// Whether those boxes take their control voltage from input B's picture. B's
// waveform is then read by A's feed, with B's fader open or closed.
export function bCvOn(c: Controls, bEnabled: boolean): boolean {
  return bEnabled && c.synthCvSrc > 1.5 && boxesOn(c)
}

// Whether A's transport has to act on A alone. A's deck is the program deck,
// so with nothing summed after it the crossings stay on the bus. Summed dirty
// with B, the same crossings on the bus would put A's noise bars across B's
// picture and move both pictures by A's strip timing. A deck off play speed
// into a dirty mixer hands over its own unsteady sync, and the sync fight is
// between that and B's, so there the transport moves into A's feed.
export function aShuttleFed(c: Controls, bEnabled: boolean): boolean {
  return (
    bEnabled &&
    c.shuttleX !== 1 &&
    c.bGenlock < 0.5 &&
    (c.bGain !== 0 || c.bRing !== 0 || c.mixPot > 0)
  )
}

// A's feed runs on its own account: A is the program bus, so a fault on its
// cable bites whether or not anything is patched into the other input.
export function aFeedOn(c: Controls, bEnabled: boolean): boolean {
  return (
    feedFaults(c, 'a') ||
    c[FEEDS.a.pause] > 0 ||
    boxesOn(c) ||
    aShuttleFed(c, bEnabled)
  )
}

// Whether B is on the air as a second transmitter on our channel. The tuner
// reads B's waveform before the detector, with the mixer left out of it.
export function bAirOn(c: Controls, bEnabled: boolean): boolean {
  return bEnabled && c.rfCochannel > 0
}

// Whether anything is patched to the select line of the A/B switch.
const selectOn = (c: Controls) => c.busSound !== 0 || c.busKey !== 0

// Who consumes B's materialized waveform: the dirty sum resamples it, and the
// genlocked dissolve reads it at the output sample — only the PiP inset still
// re-encodes from yuvB. B reaches the bus through the fader, the bus cut, the
// A/B switch, the crosspoint leak or (dirty only) the ring mod, so with those at zero the buffer
// is never read. The genlocked fader is a crossfade the shader clamps to [0,1],
// so a negative bGain left over from a session on the dirty path is a closed
// fader, not a reason to re-encode B. The boxes on A's cable read the buffer
// too, when their control input is patched to B.
export function bWaveOn(c: Controls, bEnabled: boolean): boolean {
  return (
    bCvOn(c, bEnabled) ||
    bAirOn(c, bEnabled) ||
    (bEnabled &&
      (c.busCut > 0 ||
        selectOn(c) ||
        c.bLeak > 0 ||
        (c.bGenlock < 0.5
          ? c.bGain !== 0 || c.bRing !== 0 || c.mixPot > 0
          : c.bGain > 0)))
  )
}

// B's feed only exists to damage a waveform something downstream will read, so
// it is gated on that first. Genlocked, the TBC the genlock implies strips the
// timing damage, which is why a held B deck engages the feed on the dirty path
// alone — with genlock on the button is just a freeze frame.
export function bFeedOn(c: Controls, bEnabled: boolean): boolean {
  return (
    bWaveOn(c, bEnabled) &&
    (feedFaults(c, 'b') ||
      c.bShuttleX !== 1 ||
      (c.bGenlock < 0.5 && c[FEEDS.b.pause] > 0))
  )
}

// The picture-search fields of one feed's uniforms, from that deck's capstan.
// A's transport stays on the bus until B is summed dirty (`aShuttleFed`).
// Genlocked, the TBC lines B's strips up again.
const AT_PLAY = { shuttleBars: 0, shuttlePhase: 0, stripSkew: 0 }

export function feedShuttle(
  c: Controls,
  src: FeedSource,
  deck: Crossings,
  bEnabled: boolean,
) {
  if (src === 'a' && !aShuttleFed(c, bEnabled)) return AT_PLAY
  return {
    shuttleBars: deck.bars,
    shuttlePhase: deck.phase,
    stripSkew: src === 'a' || c.bGenlock < 0.5 ? STRIP_OFFSET : 0,
  }
}

// The program bus's share of A's transport: all of it, or none of it once the
// crossings have moved into A's feed.
export function busShuttle(
  c: Controls,
  deck: Crossings,
  bEnabled: boolean,
): Crossings {
  return aShuttleFed(c, bEnabled) ? { ...deck, bars: 0 } : deck
}

export function feedDeck(c: Controls, src: FeedSource, deck: DeckPause) {
  return src === 'b' && c.bGenlock >= 0.5
    ? { ...deck, pause: 0, shift: 0, row: 0 }
    : deck
}

// What mix_b can actually change, and so when mix_b is dispatched.
// The genlocked path is a crossfade against the program bus, so it reads
// neither the A fader nor the ring mod: a value left on either from a session
// on the dirty path would otherwise re-encode B for a frame identical to the
// one A already wrote.
export function bOn(c: Controls, bEnabled: boolean): boolean {
  return (
    bEnabled &&
    (insetShown(c.pipMix) ||
      c.busCut > 0 ||
      selectOn(c) ||
      c.bLeak > 0 ||
      (c.bGenlock < 0.5
        ? c.bGain !== 0 || c.bRing !== 0 || c.aGain !== 1 || c.mixPot > 0
        : c.bGain > 0))
  )
}

// What the source-B chain ahead of the mixer (composeB, encodeChromaB,
// encodeCompositeB) is dispatched for: a mixer with something to change, A's
// boxes reading B's picture with B off the bus, or B on the air.
export function bChainOn(c: Controls, bEnabled: boolean): boolean {
  return bOn(c, bEnabled) || bCvOn(c, bEnabled) || bAirOn(c, bEnabled)
}
