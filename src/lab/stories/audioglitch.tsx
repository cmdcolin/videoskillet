import { Fragment, useEffect, useEffectEvent, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { clamp } from '../../core/math'
import { ToggleButton, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { useDeckB } from '../deck'
import { DrumKeys, PlayKey } from '../DrumKeys'
import { withDrums } from '../drumMachine'
import {
  dropParam,
  flagCodec,
  numberCodec,
  pointCodec,
  readParam,
  writeParam,
} from '../hashParams'
import styles from '../lab.module.css'
import { BOXED_SET, FAILING_SET, STEADY_TAPE, wear, wobble } from '../looks'
import { Extra } from '../more'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { anyTake, otherChannel } from '../shows'
import { fireOn } from '../songLook'
import { Throws } from '../throws'
import { useHashState } from '../useHashState'
import { useSongLook } from '../useSongLook'
import { Pads, XYPad } from '../XYPad'

import type { Controls, ModSlot } from '../../core/controls'
import type { Voice } from '../../core/signal/songscore'
import type { Drums } from '../drumMachine'
import type { Look } from '../looks'
import type { SongLook } from '../songLook'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis, PadPoint } from '../XYPad'

const SUPPRESSED_SYNC = 3

// A pad axis turns a control, or, with `slot`, the depth of the routing that
// carries the kick into that control. With `pulls`, the kick lowers the control.
type Knob = PadAxis & { slot?: number; pulls?: boolean }

type Place = 'studio' | 'way' | 'tv'

interface Patch {
  slug: string
  name: string
  // The part of the signal path the sound gets into.
  place: Place
  look: SongLook
  x: Knob
  y: Knob
  // The settings that leave the raw sound running through the picture between
  // kicks. The kick still lands on top. A patch that starts something on the
  // kick has none, since left on it loses the beat.
  sway?: Partial<Controls>
  fix?: { name: string; patch: Look['patch'] }
  // The patch switches to deck B, so an empty deck B gets a station.
  second?: boolean
  // A throw of its own, after the two every patch has.
  throw?: Throw
}

// The amplifier draws on the set's own supply, so a kick pulls the raster over.
const SUPPLY_SLUMPS = wobble(3, 'hvSagUs', 'hit', 1, 0.45, [0, 60])

// Good tape on a set that is holding up. These two boxes print their own grain
// along the picture's outlines, and a worn tape's grain would bury it.
const CLEAN_BOX = { noiseIre: 1.5, chromaGain: 2.1, crtSat: 1.35 }

const PATCHES: readonly Patch[] = [
  {
    // The amplifier shares the set's supply, so a kick empties it: the raster
    // rings, grows and rolls, and snow comes up as the tuner starves.
    slug: 'supply',
    name: 'power supply',
    place: 'tv',
    look: {
      patch: {
        ...FAILING_SET,
        audioRoll: 10,
        audioSagUs: 30,
        hvRing: 0.9,
        vHold: 0.3,
        hHold: 0.2,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'audioLoad', 'hit', 1, 0.7, [0, 12]),
        wobble(2, 'vSize', 'hit', 1, 0.12, [0.01, 4]),
        wobble(3, 'noiseIre', 'hit', 1, 0.12, [0, 150]),
      ],
    },
    sway: {
      audioLoad: 2.5,
      vHold: 0.5,
      hHold: 0.35,
      hvSagUs: 8,
      syncSlicer: 0,
      agc: 0,
    },
    x: {
      key: 'audioLoad',
      slot: 1,
      low: 'light draw',
      high: 'heavy draw',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'audioRoll',
      low: 'holds',
      high: 'lurches',
      min: 0,
      max: 32,
      step: 0.5,
    },
    fix: {
      name: 'Regulated supply',
      patch: { audioSagUs: 0, audioRoll: 0, hvSagUs: 0 },
    },
  },
  {
    // The kick opens a camera loop with a keyer and a colorizer in it, so the
    // subject's outlines fly out of the picture and break up into grain.
    slug: 'burst',
    name: 'colour burst',
    place: 'studio',
    look: {
      patch: { ...BOXED_SET },
      mod: [wobble(1, 'burstLoop', 'hit', 1, 1, [0, 1])],
    },
    sway: { burstLoop: 0.5, burstLifeS: 0.9 },
    x: {
      key: 'burstLoop',
      slot: 1,
      low: 'kick ignored',
      high: 'kick bursts',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'burstHueHz',
      low: 'one colour',
      high: 'every colour',
      min: 0,
      max: 10,
      step: 0.1,
    },
  },
  {
    // The sound and the picture both sit on the select line of the switch
    // between the decks, so each contour of A swaps it for B and the sound
    // moves the contours. Deck B's colour runs free, one turn down the frame.
    slug: 'switch',
    name: 'A/B switch',
    place: 'studio',
    second: true,
    look: {
      patch: {
        ...BOXED_SET,
        bGain: 0,
        bGenlock: 0,
        bLineHz: 0,
        bRollLps: 0,
        bDetuneHz: 61,
        busSteps: 3,
      },
      mod: [
        wobble(1, 'busSound', 'hit', 1, 0.6, [0, 2]),
        wobble(2, 'busKey', 'hit', 1, 0.55, [0, 2]),
      ],
    },
    sway: { busSound: 0.8, busKey: 0.6 },
    x: {
      key: 'busSound',
      slot: 1,
      low: 'by picture',
      high: 'by sound',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'busSteps',
      low: 'few cuts',
      high: 'many cuts',
      min: 1,
      max: 8,
      step: 0.1,
    },
  },
  {
    // The picture comes over a satellite, and the kick knocks the receiver off
    // its tuning. One way the bright parts of the picture lose the carrier, and
    // the other way the dark parts do and the sync goes with them. The beam and
    // the gain hold still, so the picture does not flash white as it comes back.
    slug: 'satellite',
    name: 'satellite link',
    place: 'way',
    look: {
      patch: {
        ...BOXED_SET,
        lumaMHz: 4.2,
        demodMHz: 0.8,
        dropoutRate: 2,
        syncSlicer: 1,
        abl: 0,
        agc: 0,
        dishOn: 1,
        dishOffMHz: 0.4,
        dishDevMHz: 9,
        dishWidthMHz: 5.6,
        dishSnow: 0.35,
      },
      mod: [wobble(1, 'dishOffMHz', 'hit', 1, 0.2, [-6, 6])],
    },
    x: {
      key: 'dishOffMHz',
      slot: 1,
      low: 'loses sync',
      high: 'loses light',
      min: -0.3,
      max: 0.25,
      step: 0.01,
    },
    y: {
      key: 'dishSnow',
      low: 'strong signal',
      high: 'weak signal',
      min: 0.1,
      max: 0.7,
      step: 0.01,
    },
  },
  {
    // The kick pulls the tape, so one sweep of the heads plays many moments of
    // it. The erase head is off, and the backbeat brings up what was there
    // before, light over dark. Sound with no score has only the kick, which
    // brings up a little of it too.
    slug: 'tape',
    name: 'loose tape',
    place: 'studio',
    look: {
      patch: { ...CLEAN_BOX, looseOn: 1 },
      mod: [
        wobble(1, 'loosePull', 'hit', 1, 1, [0, 62]),
        wobble(2, 'looseOld', 'hit', 1, 1.4, [0, 0.86]),
        wobble(3, 'looseOld', 'trig', 9, 4, [0, 0.86]),
        wobble(4, 'looseAt', 'lorenz', 0.4, 0.4, [0, 1]),
        wobble(5, 'looseSlipNs', 'hold', 0.6, 0.2, [0, 1050]),
      ],
      fires: { 3: 'backbeat' },
    },
    x: {
      key: 'loosePull',
      slot: 1,
      low: 'kick ignored',
      high: 'kick tears time',
      min: 0,
      max: 1.6,
      step: 0.02,
    },
    y: {
      key: 'looseOld',
      low: 'wiped between kicks',
      high: 'copies pile up',
      min: 0,
      max: 0.86,
      step: 0.01,
    },
    throw: {
      name: 'Record over the sync',
      key: 'd',
      peak: { looseOld: 1, looseRoll: 1, loosePull: 30 },
      frames: 12,
    },
  },
  {
    // The kick gives each track the heads cross a start of its own, so the strips
    // fly apart and close up into a whole picture before the next one.
    slug: 'strips',
    name: 'pulled tape',
    place: 'studio',
    look: {
      patch: {
        ...CLEAN_BOX,
        looseOn: 1,
        looseAt: 0.42,
        looseSlip: 1,
        loosePull: 8,
      },
      mod: [wobble(1, 'looseUnevenUs', 'hit', 1, 0.8, [0, 39.2])],
    },
    x: {
      key: 'looseUnevenUs',
      slot: 1,
      low: 'kick ignored',
      high: 'strips fly apart',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'loosePull',
      low: 'big chunks',
      high: 'threads',
      min: 2,
      max: 50,
      step: 1,
    },
  },
  {
    // A switch that takes edges in the picture for sync, with its own output on
    // its second input. The kick reaches it down into the picture and draws the
    // wires. The backbeat reaches it down as well, for less long, and throws the
    // wires further out and frays them.
    slug: 'trip',
    name: 'tripped switch',
    place: 'studio',
    look: {
      // Two lines down, each wire comes back in the opposite hue to the last.
      patch: { ...CLEAN_BOX, tripOn: 1, tripLines: 2, tripSlipNs: 560 },
      mod: [
        wobble(1, 'tripReachIre', 'hit', 1, 4, [0, 85]),
        wobble(2, 'tripSlipNs', 'trig', 12, 0.66, [0, 2240]),
        wobble(3, 'tripNoiseIre', 'trig', 6, 0.3, [0, 30]),
        wobble(4, 'tripReachIre', 'trig', 16, 3, [0, 85]),
      ],
      fires: { 2: 'backbeat', 3: 'backbeat', 4: 'backbeat' },
    },
    x: {
      key: 'tripReachIre',
      slot: 1,
      low: 'kick ignored',
      high: 'kick draws wires',
      min: 0,
      max: 6,
      step: 0.1,
    },
    y: {
      key: 'tripSlipNs',
      low: 'wires close',
      high: 'wires far apart',
      min: 280,
      max: 1680,
      step: 280,
    },
    throw: {
      name: 'Let the switch hear itself',
      key: 'd',
      peak: { tripReachIre: 85, tripSelf: 1, tripLap: 5 },
      frames: 12,
    },
  },
  {
    // Each kick sets off a deck's dropout patcher from the shadows up, and its
    // timebase corrector takes the outline of the picture for sync.
    slug: 'patcher',
    name: 'dropout patcher',
    place: 'studio',
    look: {
      patch: {
        misfireMode: 2,
        misfireLevelIre: 0,
        misfireNoiseIre: 10,
        misfireWanderUs: 4,
        noiseIre: 3,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'misfireLevelIre', 'hit', 1, 0.6, [0, 110]),
        wobble(2, 'relockPull', 'hit', 1, 0.6, [0, 1]),
      ],
    },
    sway: { audioBendUs: 25, relockPull: 0.35 },
    x: {
      key: 'misfireLevelIre',
      slot: 1,
      low: 'kick ignored',
      high: 'kick shatters',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'relockPull',
      slot: 2,
      low: 'lines hold',
      high: 'lines tear',
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  {
    // The kick turns up an audio mixer beside the picture, whose bass is the
    // brightness of whole areas of the screen. A worn deck records the flood
    // and takes it for a fault, and a camera at the monitor lets it burn on.
    slug: 'mixer',
    name: 'audio mixer',
    place: 'studio',
    look: {
      patch: {
        deskOn: 1,
        deskQuality: 0.4,
        deskLeakPct: 0,
        deskDry: 0.95,
        deskFader: 0.12,
        syncSlicer: 1,
        deckAfterMixer: 1,
        misfireMode: 1,
        misfireLevelIre: 64,
        misfireNoiseIre: 20,
        misfireWanderUs: 9,
        relockLevelIre: 80,
        noiseIre: 3,
        chromaGain: 2.6,
        hvSagUs: 5,
        fbMix: 0.3,
        fbGain: 1,
        fbZoom: 1.05,
      },
      mod: [
        wobble(1, 'deskFader', 'hit', 1, 0.3, [0, 3]),
        wobble(2, 'deskBassDb', 'hit', 1, 0.5, [-15, 24]),
        wobble(3, 'relockPull', 'hit', 1, 1, [0, 1]),
        wobble(4, 'vSize', 'hit', 1, 0.045, [0.01, 4]),
        wobble(5, 'fbMix', 'hit', 1, 0.4, [0, 1]),
      ],
    },
    sway: { audioBendUs: 30, deskAudioV: 0.02 },
    x: {
      key: 'deskFader',
      slot: 1,
      low: 'kick ignored',
      high: 'kick floods',
      min: 0,
      max: 0.6,
      step: 0.01,
    },
    y: {
      key: 'deskBassDb',
      low: 'bass flat',
      high: 'bass up',
      min: 0,
      max: 15,
      step: 0.5,
    },
  },
  {
    // The kick closes a feedback path round a video enhancer, which howls at
    // the picture's edges and pulls the colour crystal off frequency.
    slug: 'enhancer',
    name: 'video enhancer',
    place: 'way',
    look: {
      patch: {
        ...FAILING_SET,
        enhLoopUs: 7,
        chromaGain: 3,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'enhLoopGain', 'hit', 1, 1, [0, 1.5]),
        wobble(2, 'scDetuneKHz', 'hit', 1, 0.15, [-200, 200]),
        wobble(3, 'hvSagUs', 'hit', 1, 0.2, [-100, 100]),
        wobble(4, 'relockPull', 'hit', 1, 0.6, [0, 1]),
      ],
    },
    sway: { enhLoopGain: 0.8, audioBendUs: 30, audioHueDeg: 120 },
    x: {
      key: 'enhLoopGain',
      slot: 1,
      low: 'kick ignored',
      high: 'kick howls',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'scDetuneKHz',
      slot: 2,
      low: 'colour holds',
      high: 'colour spins',
      min: 0,
      max: 0.5,
      step: 0.01,
    },
  },
  {
    // The kick makes the tape grab the drum and shed its oxide. The compensator
    // patches the gaps from the line above, in the complementary hue.
    slug: 'sticky',
    name: 'sticky tape',
    place: 'studio',
    look: {
      patch: {
        ...FAILING_SET,
        dropoutComp: 1,
        dropoutLenUs: 30,
        chromaGain: 2.4,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'tbStickNs', 'hit', 1, 1, [0, 15000]),
        wobble(2, 'dropoutRate', 'hit', 1, 1, [0, 240]),
        wobble(3, 'hvSagUs', 'hit', 1, 0.2, [-100, 100]),
        wobble(4, 'relockPull', 'hit', 1, 0.5, [0, 1]),
      ],
    },
    sway: { tbStickNs: 6000, audioBendUs: 25, audioHueDeg: 60 },
    x: {
      key: 'tbStickNs',
      slot: 1,
      low: 'kick ignored',
      high: 'kick shears',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'dropoutRate',
      slot: 2,
      low: 'oxide holds',
      high: 'oxide sheds',
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  {
    slug: 'ghost',
    name: 'ghost',
    place: 'way',
    look: {
      patch: {
        ...FAILING_SET,
        ghostDelayUs: 6,
        ghostGain: 0.15,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        SUPPLY_SLUMPS,
        wobble(1, 'ghostGain', 'hit', 1, 0.4, [-1, 1]),
        wobble(2, 'ghostDelayUs', 'hit', 1, 0.2, [0, 20]),
      ],
    },
    sway: { audioBendUs: 30, audioHueDeg: 60, agc: 0, syncSlicer: 0 },
    x: {
      key: 'ghostGain',
      slot: 1,
      low: 'kick ignored',
      high: 'kick doubles',
      min: 0,
      max: 0.5,
      step: 0.01,
    },
    y: {
      key: 'ghostDelayUs',
      low: 'ghost close',
      high: 'ghost far',
      min: 0,
      max: 14,
      step: 0.1,
    },
  },
  {
    // The amplifier's output lands on the video cable with the kick, over sync
    // and picture alike.
    slug: 'cable',
    name: 'video cable',
    place: 'way',
    look: {
      patch: {
        ...FAILING_SET,
        syncSlicer: 0,
        agc: 0,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'audioIre', 'hit', 1, 0.4, [0, 150]),
        wobble(2, 'hvSagUs', 'hit', 1, 0.13, [-100, 100]),
      ],
    },
    sway: { audioBendUs: 40, audioIre: 10 },
    x: {
      key: 'audioIre',
      slot: 1,
      low: 'quiet',
      high: 'loud',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'chromaGain',
      low: 'pale',
      high: 'hot',
      min: 1,
      max: 4,
      step: 0.05,
    },
  },
  {
    // The kick opens the wire from the amplifier to the yoke, so the bass bends
    // the picture for as long as the kick lasts.
    slug: 'deflection',
    name: 'deflection',
    place: 'tv',
    look: {
      patch: {
        ...FAILING_SET,
        hHold: 0.1,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'audioBendUs', 'hit', 1, 0.5, [-80, 80]),
        wobble(2, 'audioHueDeg', 'hit', 1, 0.35, [-180, 180]),
        wobble(3, 'relockPull', 'hit', 1, 0.6, [0, 1]),
      ],
    },
    sway: { audioBendUs: 45, audioHueDeg: 140 },
    x: {
      key: 'audioBendUs',
      slot: 1,
      low: 'straight',
      high: 'bent',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'audioHueDeg',
      slot: 2,
      low: 'tint holds',
      high: 'tint swings',
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  {
    // The kick opens the camera's fader and pushes it in, so the trails burn on
    // after the hit, and the corrector rips them along the outlines.
    slug: 'camera',
    name: 'camera loop',
    place: 'studio',
    look: {
      patch: {
        ...FAILING_SET,
        fbMix: 0.2,
        fbGain: 1.2,
        fbZoom: 1.05,
        fbRotateDeg: 1,
        fbHalo: 1.2,
        fbHaloPx: 14,
        fbKnee: 1,
        chromaGain: 1.8,
        crtSat: 1.3,
      },
      mod: [
        wobble(1, 'fbMix', 'hit', 1, 0.5, [0, 1]),
        wobble(2, 'fbZoom', 'hit', 1, 0.1, [1, 2]),
        wobble(3, 'relockPull', 'hit', 1, 0.8, [0, 1]),
      ],
    },
    sway: { fbMix: 0.5, audioBendUs: 22, audioHueDeg: 50 },
    x: {
      key: 'fbMix',
      slot: 1,
      low: 'kick ignored',
      high: 'kick burns on',
      min: 0,
      max: 0.8,
      step: 0.01,
    },
    y: {
      key: 'fbRotateDeg',
      low: 'level',
      high: 'tilted',
      min: 0,
      max: 3,
      step: 0.05,
    },
  },
  {
    slug: 'scrambler',
    name: 'scrambler',
    place: 'way',
    look: {
      patch: {
        ...FAILING_SET,
        chromaGain: 2.4,
        crtSat: 1.5,
        killThresh: 0,
        accLagLines: 30,
        afpcLagLines: 40,
        hHold: 0.3,
        scrambleMode: SUPPRESSED_SYNC,
      },
      mod: [SUPPLY_SLUMPS, wobble(1, 'scramble', 'hit', 1, 0.35, [0, 1])],
    },
    sway: { audioBendUs: 35, audioHueDeg: 90 },
    x: {
      key: 'scramble',
      slot: 1,
      low: 'kick ignored',
      high: 'kick tears',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'scramble',
      low: 'clear between kicks',
      high: 'torn between kicks',
      min: 0,
      max: 0.5,
      step: 0.01,
    },
  },
  {
    // The kick starves the vertical output stage. The same beam lands in a
    // thinner raster, so the squashed picture burns brighter.
    slug: 'height',
    name: 'picture height',
    place: 'tv',
    look: {
      patch: { ...FAILING_SET, chromaGain: 1.8, crtSat: 1.4, crtBloom: 0.6 },
      mod: [
        wobble(1, 'vSize', 'hit', 1, -0.2, [0.01, 4]),
        wobble(2, 'hvSagUs', 'hit', 1, 0.13, [-100, 100]),
        wobble(3, 'crtBloom', 'hit', 1, 0.35, [0, 6]),
      ],
    },
    sway: { audioBendUs: 20, audioLoad: 3 },
    x: {
      key: 'vSize',
      slot: 1,
      pulls: true,
      low: 'kick ignored',
      high: 'kick squashes',
      min: 0,
      max: 0.25,
      step: 0.005,
    },
    y: {
      key: 'vSize',
      low: 'short between kicks',
      high: 'full between kicks',
      min: 0.6,
      max: 1,
      step: 0.01,
    },
  },
  {
    slug: 'loop',
    name: 'colour loop',
    place: 'studio',
    look: {
      patch: {
        ...STEADY_TAPE,
        cfbMix: 0.8,
        cfbLines: 2,
        chromaGain: 3,
        crtSat: 1.7,
        noiseIre: 3,
        hvSagUs: 5,
        cfbGenlock: 1,
        cfbGain: 1,
        cfbDelayUs: 0.419,
        cfbReturn: 1,
      },
      mod: [
        wobble(1, 'cfbGain', 'hit', 1, 0.05, [-3, 3]),
        wobble(2, 'cfbDelayUs', 'hit', 1, 0.05, [0, 63]),
        wobble(3, 'hvSagUs', 'hit', 1, 0.2, [-100, 100]),
      ],
    },
    sway: { audioLoad: 4, hvSagUs: 10 },
    x: {
      key: 'cfbGain',
      slot: 1,
      low: 'kick ignored',
      high: 'kick floods',
      min: 0,
      max: 0.2,
      step: 0.005,
    },
    y: {
      key: 'cfbGain',
      low: 'dies between kicks',
      high: 'builds between kicks',
      min: 0.6,
      max: 1.15,
      step: 0.01,
    },
  },
  {
    slug: 'subcarrier',
    name: 'subcarrier',
    place: 'tv',
    look: {
      patch: { ...FAILING_SET, chromaGain: 2.6, crtSat: 1.6 },
      mod: [
        wobble(1, 'scDetuneKHz', 'hit', 1, 0.3, [-200, 200]),
        wobble(2, 'hvSagUs', 'hit', 1, 0.15, [-100, 100]),
        wobble(3, 'relockPull', 'hit', 1, 0.8, [0, 1]),
      ],
    },
    sway: { audioHueDeg: 180, audioLoad: 3 },
    x: {
      key: 'scDetuneKHz',
      slot: 1,
      low: 'on frequency',
      high: 'pulled far',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'chromaGain',
      low: 'pale',
      high: 'hot',
      min: 1,
      max: 4,
      step: 0.05,
    },
  },
]

const sign = ({ pulls }: Knob) => (pulls ? -1 : 1)

const valueOf = ({ patch, mod }: Look, knob: Knob) =>
  knob.slot === undefined
    ? (patch[knob.key] ?? DEFAULT_CONTROLS[knob.key])
    : sign(knob) * (mod?.find(m => m.id === knob.slot)?.depth ?? 0)

const rest = ({ look, x, y }: Patch): PadPoint => ({
  x: valueOf(look, x),
  y: valueOf(look, y),
})

const twist = (look: Look, knob: Knob, value: number): Look =>
  knob.slot === undefined
    ? { ...look, patch: { ...look.patch, [knob.key]: value } }
    : {
        ...look,
        mod: (look.mod ?? []).map(m =>
          m.id === knob.slot ? { ...m, depth: sign(knob) * value } : m,
        ),
      }

// What the patch sets beside its two knobs. A supply that holds steady passes
// nothing of the sound on, so it takes out the kick and the wobble alike.
const worn = (
  { look, sway, fix }: Patch,
  fixed: boolean,
  swaying: boolean,
): Look =>
  fix && fixed
    ? { patch: { ...look.patch, ...fix.patch } }
    : swaying
      ? { ...look, patch: { ...look.patch, ...sway } }
      : look

// A knob's value as the board and the bay have it.
const knobOn = (board: Controls, slots: readonly ModSlot[], knob: Knob) =>
  clamp(
    knob.slot === undefined
      ? board[knob.key]
      : sign(knob) * (slots.find(s => s.id === knob.slot)?.depth ?? 0),
    knob.min,
    knob.max,
  )

// Whether the board still has what this preset set, leaving out its knobs.
const kept = (
  board: Controls,
  patch: Patch,
  fixed: boolean,
  swaying: boolean,
) =>
  holds(
    board,
    worn(patch, fixed, swaying).patch,
    [patch.x, patch.y]
      .filter(knob => knob.slot === undefined)
      .map(knob => knob.key),
  )

const spanCodec = ({ min, max }: PadAxis) => numberCodec(min, max)

const padCodec = ({ x, y }: Patch) => pointCodec(spanCodec(x), spanCodec(y))

// Played by hand over the beat. With the burst lost, the colour oscillator runs
// free and the chroma AGC opens up because it has no burst to measure.
const THROWS: readonly Throw[] = [
  {
    name: 'Pull the colour crystal',
    key: 'a',
    peak: { burstLock: 0, scDetuneKHz: 0.08, chromaGain: 3 },
    frames: 80,
  },
  { name: 'Flip the polarity', key: 's', peak: { invert: 1 }, frames: 8 },
]

// After the patches comes the whole set, which moves from look to look with the
// parts of the song. It has no knobs of its own.
const WHOLE_SET = { slug: 'song', name: 'follow the song' }
const CHOICES = [...PATCHES, WHOLE_SET]
const SONG = PATCHES.length

// The patches a row at a time, in the order the signal meets them.
const patchesAt = (place: Place) =>
  PATCHES.flatMap((p, i) => (p.place === place ? [i] : []))
const ROWS = [
  { name: 'Studio', label: 'Studio equipment', choices: patchesAt('studio') },
  {
    name: 'On the way',
    label: 'Between the station and the TV',
    choices: patchesAt('way'),
  },
  { name: 'In the TV', label: 'Inside the TV', choices: patchesAt('tv') },
]

// The joysticks the page opens with, one for each part of the signal path. The
// other patches come up by name, and picking one adds its joystick to these.
const OUT_FRONT = ['supply', 'mixer', 'tape'].map(slug =>
  PATCHES.findIndex(p => p.slug === slug),
)

const patchFromHash = () =>
  Math.max(
    0,
    CHOICES.findIndex(p => p.slug === readParam('patch')),
  )

export const AudioglitchPanel = withDrums(function AudioglitchBooth({
  engine,
  channel,
  onWhack,
  onSoundFile,
  drums,
}: StoryProps & { drums: Drums }) {
  const [chosen, setChosen] = useState(patchFromHash)
  const whole = chosen === SONG
  const patch = PATCHES[chosen] ?? PATCHES[0]!
  const [fixed, setFixed] = useHashState('fix', flagCodec, false, () => {
    const board = engine.getControls()
    return patch.fix !== undefined && holds(board, patch.fix.patch)
  })
  const [swaying, setSwaying] = useHashState(
    'wobble',
    flagCodec,
    false,
    () => patch.sway !== undefined && holds(engine.getControls(), patch.sway),
  )
  const fix = whole ? undefined : patch.fix
  const home = rest(patch)
  const [at, setAt] = useHashState('pad', padCodec(patch), home, () => {
    const board = engine.getControls()
    const slots = engine.getModSlots()
    return {
      x: knobOn(board, slots, patch.x),
      y: knobOn(board, slots, patch.y),
    }
  })
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () =>
      reopened && !whole && !kept(engine.getControls(), patch, fixed, swaying),
  )
  const pick = (index: number, to = rest(PATCHES[index] ?? PATCHES[0]!)) => {
    writeParam('patch', CHOICES[index]!.slug)
    dropParam('pad')
    setChosen(index)
    setAt(to)
    if (lost) engine.applyControls(STORE_AT_REST)
    setLost(false)
  }

  const deck = useDeckB()
  const wantsB = !whole && patch.second === true && deck.spec === null
  useEffect(() => {
    if (wantsB)
      deck.set({
        kind: 'station',
        channel: otherChannel(channel),
        take: anyTake(),
      })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [chosen])

  useEffect(() =>
    onWhack(byKick => {
      if (!byKick) drums.thump()
    }),
  )
  useEffect(() => onSoundFile(drums.openOwn))

  useSongLook(engine, drums, whole)

  const onVoice = useEffectEvent((voice: Voice) => {
    if (!whole && !lost) fireOn(engine, patch.look, voice)
  })
  const { onBeat } = drums
  useEffect(() => onBeat(voice => onVoice(voice)), [onBeat])

  useEffect(() => {
    if (whole) return
    const { x, y } = patch
    const regulated = patch.fix !== undefined && fixed
    const look = worn(patch, fixed, swaying)
    wear(engine, regulated ? look : twist(twist(look, x, at.x), y, at.y))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, fixed, swaying, at, whole])

  const shown =
    whole || OUT_FRONT.includes(chosen) ? OUT_FRONT : [...OUT_FRONT, chosen]

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <PlayKey drums={drums} />
        <ToggleButton
          label={WHOLE_SET.name}
          pressed={whole}
          onChange={to => pick(to ? SONG : 0)}
        />
      </div>
      <Pads>
        {shown.map(i => {
          const p = PATCHES[i]!
          const on = i === chosen
          return (
            <XYPad
              key={p.slug}
              title={p.name}
              label={`${p.name} patch`}
              lit={on && !lost}
              x={p.x}
              y={p.y}
              at={on ? at : rest(p)}
              home={rest(p)}
              onMove={to => {
                if (!on) {
                  pick(i, to)
                  return
                }
                setLost(false)
                setAt(to)
              }}
            />
          )
        })}
      </Pads>
      <Throws
        engine={engine}
        throws={
          whole || patch.throw === undefined ? THROWS : [...THROWS, patch.throw]
        }
      />
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      <Extra>
        <div className={styles.intoRows}>
          {ROWS.map(({ name, label, choices }) => (
            <Fragment key={name}>
              <span className={styles.lineLabel} aria-hidden="true">
                {name}
              </span>
              <ToggleButtonGroup
                label={label}
                options={choices.map(i => CHOICES[i]!.name)}
                value={lost ? -1 : choices.indexOf(chosen)}
                onChange={i => pick(choices[i]!)}
              />
            </Fragment>
          ))}
        </div>
        <div className={styles.intoRow}>
          {fix ? (
            <ToggleButton
              label={fix.name}
              pressed={fixed}
              onChange={to => {
                setLost(false)
                setFixed(to)
                if (to) setSwaying(false)
              }}
            />
          ) : null}
          {whole || patch.sway === undefined ? null : (
            <ToggleButton
              label="Wobble all the time"
              pressed={swaying}
              onChange={to => {
                setLost(false)
                setSwaying(to)
                if (to) setFixed(false)
              }}
            />
          )}
        </div>
        <DrumKeys drums={drums} />
      </Extra>
    </div>
  )
})
