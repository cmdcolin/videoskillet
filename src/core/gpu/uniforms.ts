// The control board converted to the uniform block, in the units the shaders
// read: physical units in, samples / radians / per-sample rates out. A pure
// function of the controls and the engine's per-frame state so the headless
// profiler (scripts/gpuprof) packs exactly what the app packs.

import { additiveKeyerOn, type Controls } from '../controls'
import { clamp, clamp01 } from '../math'
import {
  ACTIVE_HEIGHT,
  ACTIVE_WIDTH,
  F_H,
  IRE_VIDEO_RANGE,
  LINES,
  SAMPLE_RATE,
  SAMPLES_PER_LINE,
} from '../signal/constants'
import { deskValues } from '../signal/desk'
import { dishValues } from '../signal/dish'
import { demodReach } from '../signal/filters'
import { keyMiss } from '../signal/keyreceiver'
import { lineLoopValues } from '../signal/lineloop'
import { looseValues, tripValues } from '../signal/loosetape'
import { COIL_BEAT } from '../signal/magnet'
import { misfireValues } from '../signal/misfire'
import { valueNoise } from '../signal/noise'
import { cochannelAgc } from '../signal/rfstate'

import type { OsdStep } from '../signal/osdstate'

// Lines down the picture that match one microsecond across it on a 4:3 screen,
// so the key edge generator's border comes out the same width all round.
const LINES_PER_US =
  (ACTIVE_HEIGHT * 4 * SAMPLE_RATE * 1e-6) / (3 * ACTIVE_WIDTH)

export const MAX_GENS = 4

export const dubGenerations = (dubGens: number) =>
  clamp(Math.round(dubGens), 1, MAX_GENS)

// The program bus has no line delay, which is the shader's system 7, so the
// bus's systems past keyed SSAVI sit one below the shader's.
const LINE_DELAY_SYSTEM = 7
export const busScrambleSystem = (mode: number) =>
  mode + (mode >= LINE_DELAY_SYSTEM ? 1 : 0)

// The slowest field oscillator a kick can pull the set down to. A slower one
// makes sync.wgsl's earlyTrigger walk a period of many frames, and at zero the
// period has no end. At 11 Hz the picture still rolls: a period that is a whole
// number of frames, as at 10 or 12 Hz, would hold it still.
const V_OSC_FLOOR_HZ = 11

// A set already resting below the floor keeps its own rate.
export const vOscHz = (rest: number, pull: number): number =>
  Math.max(Math.min(rest, V_OSC_FLOOR_HZ), rest - pull)

// Bent-crystal demod LO: how fast a detuned 3.58 MHz oscillator's phase error
// grows, per composite sample.
export const loRadPerSample = (detuneKHz: number): number =>
  (2 * Math.PI * detuneKHz * 1e3) / SAMPLE_RATE

// Impulse interference arrives in storms, not rain: trains of hits with real
// quiet between flurries. A bursty aperiodic envelope on the random-hit rate —
// rectified-and-squared so the quiet stretches are genuinely silent — and
// deterministic in the frame count, so harness runs stay reproducible.
export const impulseStorm = (t: number): number => {
  const e = Math.max(0, 0.4 + 1.3 * valueNoise(t * 0.6, 5))
  return e * e * (1 + 0.4 * valueNoise(t * 2.7, 9))
}

// The correlation length a bandwidth implies, in active pixels: a path that
// stops at B Hz cannot change faster than one half-cycle of B, and the source
// raster is 754 px across the 910 samples of a line.
export const coilScrape = (t: number): number =>
  0.7 * valueNoise(t * 0.9, 61) + 0.3 * valueNoise(t * 3.7, 62)

export const noiseGrainPx = (bwMHz: number): number =>
  ((SAMPLE_RATE / (2 * Math.max(bwMHz, 0.05) * 1e6)) * ACTIVE_WIDTH) /
  SAMPLES_PER_LINE

// The Gaussian whose half-power point sits at a band edge, as a sigma in
// composite samples: exp(-2 pi^2 sigma^2 f^2) = 1/sqrt(2) at f = B gives
// sigma = 0.1325 / B. Capped where the gather's radius would stop paying.
export const bandSigmaPx = (bwMHz: number): number =>
  bwMHz > 0 ? Math.min((0.1325 * SAMPLE_RATE) / (bwMHz * 1e6), 8) : 0

// Output weights for the two arms of the noise floor's spectrum (channel.wgsl):
// a 1-2-1 lowpass and a first difference over the same three deviates. Because
// they share taps they are correlated, so holding the floor's level constant
// across the tilt needs the covariance and not just the weights — with unit
// deviates, corr(sum, difference) = 1 / (2 * sqrt(3)). Without this the mid
// positions of the knob are audibly (visibly) quieter than either end, and the
// tilt would read as a noise-amount control with a side effect.
const RHO = 1 / (2 * Math.sqrt(3))
export const noiseTiltWeights = (tilt: number): [number, number] => {
  const t = clamp01(tilt)
  const norm = 1 / Math.sqrt((1 - t) ** 2 + t ** 2 + 2 * t * (1 - t) * RHO)
  return [(1 - t) * norm, t * norm]
}

// What the engine knows this frame that the controls do not: counters, the
// phases it walks between frames, what the sources are showing, and the
// audio side's envelope followers.
export interface UniformEnv {
  frame: number
  canvasW: number
  canvasH: number
  srcAspect: number
  srcMirror: number
  tubeTurn: number
  srcZoom: number
  sliceW: number
  srcNoise: number
  srcNoiseB: number
  srcFrame: number
  beamBlank: number
  scPhase: number
  cfbCarrierPhase: number
  audioHit: number
  audioLevel: number
  impulseTrainPos: number
  impulseTrainStep: number
  // The program deck's crossings this frame (signal/capstan.ts).
  shuttleBars: number
  shuttlePhase: number
  // The shadow mask holds some magnetisation (signal/magnet.ts).
  maskOn: boolean
  osd: OsdStep
  // Where the tracking servo has the band this frame, and how badly.
  trackPos: number
  trackAmt: number
  // Retrace flag from tape tension, µs, over the hand's syncBendUs.
  flagUs: number
  dbgView: number
  // How many frames the loose tape and the tripped switch have been recording.
  looseRan: number
  // The kicks its strips have slipped on (signal/loosetape.ts).
  looseSlip: { turn: number; slide: number }
  tripRan: number
}

// The genlock's H and V phase as the mixer reads them. They step in whole
// subcarrier cycles (four samples) and in line pairs, because the composite
// carries its colour on the subcarrier and the subcarrier turns half a cycle
// from one line to the next. Any other step decodes B in the wrong hue.
export const genlockPhase = (hPosUs: number, vPosLines: number) => ({
  bLockH: 4 * Math.round((hPosUs * 1e-6 * SAMPLE_RATE) / 4),
  bLockRows: 2 * Math.round(vPosLines / 2),
})

export function uniformValues(c: Controls, env: UniformEnv) {
  const [noiseLoW, noiseHiW] = noiseTiltWeights(c.noiseTilt)
  return {
    frame: env.frame,
    gen: 0,
    lastGen: dubGenerations(c.dubGens) - 1,
    canvasW: env.canvasW,
    canvasH: env.canvasH,
    srcAspect: env.srcAspect,
    srcMirror: env.srcMirror,
    tubeTurn: env.tubeTurn,
    srcZoom: env.srcZoom,
    sliceW: env.sliceW,
    srcNoise: env.srcNoise,
    srcNoiseB: env.srcNoiseB,
    srcNoiseGrain: noiseGrainPx(c.srcNoiseBwMHz),
    srcNoiseLine: c.srcNoiseLine,
    srcNoiseLevel: c.srcNoiseLevel,
    srcNoiseHold: 60 / Math.max(c.srcNoiseHz, 0.5),
    srcFrame: env.srcFrame,
    // A swapped pair is wired one way or the other, so the polarity snaps.
    invert: c.invert >= 0.5 ? 1 : 0,
    deint: c.deint,
    capLumaSigma: bandSigmaPx(c.capLumaMHz),
    capChromaSigma: bandSigmaPx(c.capChromaMHz),
    capYcDelay: c.capYcDelayNs * 1e-9 * SAMPLE_RATE,
    capNoise: c.capNoiseIre / IRE_VIDEO_RANGE,
    capChromaNoise: c.capChromaNoiseIre / IRE_VIDEO_RANGE,
    synthShape: c.synthShape,
    synthMix: c.synthMix,
    synthLevel: c.synthLevel,
    synthColor: c.synthColor,
    synthHue: (c.synthHueDeg * Math.PI) / 180,
    synthOver: c.synthOver,
    // Authored in Hz per unit luma, converted to the same cycles-per-sample
    // the oscillator's own walk is in — the FM input adds to that walk, so the
    // two have to arrive in the same units.
    synthFm: c.synthFm / SAMPLE_RATE,
    synthFmSrc: c.synthFmSrc,
    synthColorSrc: c.synthColorSrc,
    synthColorMode: c.synthColorMode,
    synthColorSoft: c.synthColorSoftPx,
    synthBSrc: c.synthBSrc,
    synthShapeX: c.synthShapeX,
    synthShapeY: c.synthShapeY,
    synthShapeSize: c.synthShapeSize,
    synthShapeFold: c.synthShapeFold,
    synthDelay: c.synthDelayUs * 1e-6 * SAMPLE_RATE,
    synthVca: c.synthVca,
    synthSync: c.synthSyncIre,
    synthCvSrc: c.synthCvSrc,
    synthDirt: c.synthDirt,
    beamBlank: env.beamBlank,
    chromaGain: c.chromaGain,
    burstLock: c.burstLock,
    tint: (c.tintDeg * Math.PI) / 180,
    demodAxis: (c.demodAxisDeg * Math.PI) / 180,
    matrixClip: c.matrixClip,
    scDetunePhase: env.scPhase,
    scDetunePerSample: loRadPerSample(c.scDetuneKHz),
    vir: c.vir,
    virLag: c.virLag,
    killThresh: c.killThresh,
    accLines: c.accLagLines,
    afpcLines: c.afpcLagLines,
    svideoBleed: c.svideoBleed,
    combMode: c.combMode,
    hHold: c.hHold,
    syncSlicer: c.syncSlicer,
    vHold: c.vHold,
    // beat between the free-running v-osc and the incoming field rate: a
    // slower oscillator retraces late, so the raster start creeps down the
    // source and the picture climbs
    vRollRate: LINES * (60 / vOscHz(c.vFreqHz, c.audioRoll * env.audioHit) - 1),
    syncBend: (c.syncBendUs + env.flagUs) * 1e-6 * SAMPLE_RATE,
    bendAmt: c.bendUs * 1e-6 * SAMPLE_RATE,
    bendShape: c.bendShape,
    bendPeriod: c.bendPeriod,
    vSize: c.vSize,
    // The curvature stays short of where the ramp would stop rising, so the
    // sweep is monotone and decode can invert it.
    vLin: 0.45 * c.vLin,
    vFold: c.vFold,
    retrace: c.retraceLines,
    flyback: c.flybackLines,
    hvSag: (c.hvSagUs + c.audioSagUs * env.audioHit) * 1e-6 * SAMPLE_RATE,
    hvRing: c.hvRing,
    // beat between the free-running H-osc and the incoming line rate, in
    // samples of phase gained per line
    hRate:
      SAMPLES_PER_LINE *
      (F_H / (F_H + c.hDetuneHz + c.audioTear * env.audioLevel) - 1),
    audioBend: c.audioBendUs * 1e-6 * SAMPLE_RATE,
    audioLoad: c.audioLoad,
    audioIre: c.audioIre,
    audioHue: (c.audioHueDeg * Math.PI) / 180,
    noiseSigma: c.noiseIre,
    noiseLoW,
    noiseHiW,
    impulseRate:
      c.impulseRate *
      (c.impulseMains + (1 - c.impulseMains) * impulseStorm(env.frame / 60)),
    impulseIre: c.impulseIre,
    impulseTrainPos: env.impulseTrainPos,
    impulseTrainStep: env.impulseTrainStep,
    impulseMains: c.impulseMains,
    strikeRate: c.strikeRate,
    ghostDelay: c.ghostDelayUs * 1e-6 * SAMPLE_RATE,
    ghostGain: c.ghostGain,
    humAmp: c.humAmp,
    humMod: c.humMod,
    colorUnderMix: c.colorUnderMix,
    chromaNoise: c.chromaNoiseIre,
    dropoutRate: c.dropoutRate,
    dropoutLen: c.dropoutLenUs * 1e-6 * SAMPLE_RATE,
    dropoutComp: c.dropoutComp,
    headSwitchNoise: c.headSwitchNoise,
    headClog: c.headClog,
    // whole samples: the shader indexes with it, and sub-sample trims are
    // below what a delay-line mistrim resolves anyway
    ycDelay: Math.round(c.ycDelayNs * 1e-9 * SAMPLE_RATE),
    diffGain: c.diffGain,
    diffPhase: (c.diffPhaseDeg * Math.PI) / 180,
    fmOverdev: c.fmOverdev,
    fmStreak: Math.max(c.fmStreakUs * 1e-6 * SAMPLE_RATE, 1),
    polarityFlip: c.polarityFlip,
    termination: c.termination,
    chromaPinOnly: c.chromaPinOnly,
    bChromaPin: c.bChromaPin,
    connectorGlitch: c.connectorGlitch,
    connectorMode: c.connectorMode,
    potOhms: 0,
    potSpeed: 0,
    seriesCap: 0,
    mixPot: c.mixPot,
    mixPotTravel: 0,
    mixPotSpeed: 0,
    scramble: c.scramble,
    scrambleMode: busScrambleSystem(c.scrambleMode),
    decoderDb: c.decoderDb,
    decoderSkew: Math.round(c.decoderSkewUs * 1e-6 * SAMPLE_RATE),
    decoderInvert: c.decoderInvert,
    decoderKeyMiss: keyMiss(c.decoderKeyKHz),
    mvAgcIre: 160 * c.macrovision,
    mvStripe: (c.mvStripeDeg * Math.PI) / 180,
    vbi: c.vbi,
    cc: c.cc,
    ccBox: c.ccBox,
    ccRomAddr: c.ccRomAddr,
    ccRomData: c.ccRomData,
    ccRomCross: c.ccRomCross,
    ccRomSlip: c.ccRomSlip,
    ccRomLineSlip: c.ccRomLineSlip,
    ccRomStride: c.ccRomStride,
    ccRomRot: c.ccRomRot,
    ccPageAddr: c.ccPageAddr,
    ccPageSlip: c.ccPageSlip,
    cgMix: c.cgMix,
    cgX: c.cgX,
    cgY: c.cgY,
    cgScale: c.cgScale,
    cgKeyDelay: c.cgKeyDelayNs * 1e-9 * SAMPLE_RATE,
    cgClip: c.cgClip,
    // A bandwidth as the half-cycle it cannot change faster than, in samples —
    // the same conversion noiseGrainPx makes, in the units this pass reads.
    cgSoft: SAMPLE_RATE / (2 * Math.max(c.cgKeyMHz, 0.05) * 1e6),
    cgEdgeX: c.cgEdgeX,
    cgEdgeY: c.cgEdgeY,
    cgFill: c.cgFill,
    cgHue: (c.cgHueDeg * Math.PI) / 180,
    cgSat: c.cgSat,
    cgBus: 0,
    cgFlip: 0,
    cgInvert: c.cgInvert,
    cgRomAddr: c.cgRomAddr,
    cgRomData: c.cgRomData,
    cgRomCross: c.cgRomCross,
    cgRomSlip: c.cgRomSlip,
    cgRomLineSlip: c.cgRomLineSlip,
    cgRomStride: c.cgRomStride,
    cgRomRot: c.cgRomRot,
    cgPageAddr: c.cgPageAddr,
    cgPageSlip: c.cgPageSlip,
    cgTrailFall: c.cgTrailS > 0 ? 1 / (60 * c.cgTrailS) : 0,
    cgTrailGrain: c.cgTrailGrain,
    osdLevel: env.osd.visible ? c.osd : 0,
    osdLabel: env.osd.label,
    osdBar: env.osd.bar,
    osdCounter: c.osdCounter,
    osdCounterS: env.osd.counterS,
    osdBlue: env.osd.muted ? 1 : 0,
    osdEdge: c.osdEdge,
    osdX: c.osdX,
    osdY: c.osdY,
    osdSize: c.osdSize,
    enhClampOff: c.enhClampUs * 1e-6 * SAMPLE_RATE,
    // RC leak per sample from the coupling time constant; 0 us is the
    // DC-coupled box, which never lets the level move at all.
    enhDroop:
      c.enhDroopUs > 0
        ? 1 - Math.exp(-1 / (c.enhDroopUs * 1e-6 * SAMPLE_RATE))
        : 0,
    // A screwdriver across the coil shorts a few turns and then a few more as
    // the hand slips, so the tuning wanders on a hand's time scale with a
    // scrape of fast jitter on top.
    enhPeakFc:
      ((c.enhPeakMHz + c.enhScrapeMHz * coilScrape(env.frame / 60)) * 1e6) /
      SAMPLE_RATE,
    // Pole radius: 0.85 rings for a handful of samples, 1.0 rings forever,
    // and above it the stage is regenerative and climbs to the rails.
    enhPeakR: 0.85 + 0.2 * c.enhPeakQ,
    enhPeakBoost: c.enhPeakBoost,
    enhSync: c.enhSync,
    enhSlice: c.enhSliceIre,
    enhLoopGain: c.enhLoopGain,
    enhLoopHold: Math.exp(-1 / (c.enhLoopUs * 1e-6 * SAMPLE_RATE)),
    ...misfireValues({
      mode: c.misfireMode,
      levelIre: c.misfireLevelIre,
      noiseIre: c.misfireNoiseIre,
      dashUs: c.misfireDashUs,
      wanderUs: c.misfireWanderUs,
      pull: c.relockPull,
      edgeIre: c.relockLevelIre,
      edgeNoiseIre: c.relockNoiseIre,
    }),
    ...lineLoopValues({
      gain: c.lineLoopGain,
      feed: c.lineLoopFeed,
      delayNs: c.lineLoopDelayNs,
      driftNs: c.lineLoopDriftNs,
    }),
    ...deskValues({
      quality: c.deskQuality,
      gain: c.deskGain,
      howl: c.deskHowl,
      audioV: c.deskAudioV,
      leakPct: c.deskLeakPct,
      send: c.deskSend,
      echoLines: c.deskEchoLines,
      fader: c.deskFader,
      pedalFlip: c.deskPedalFlip !== 0,
      pedalKHz: c.deskPedalKHz,
      pedalSpeed: c.deskPedalSpeed,
      pedalChunk: c.deskPedalChunk,
      bassDb: c.deskBassDb,
      boom: c.deskBoom,
      boomHz: c.deskBoomHz,
      dry: c.deskDry,
    }),
    ...dishValues({
      offMHz: c.dishOffMHz,
      devMHz: c.dishDevMHz,
      widthMHz: c.dishWidthMHz,
      snow: c.dishSnow,
    }),
    ...looseValues(
      {
        pull: c.loosePull,
        at: c.looseAt,
        skewUs: c.looseSkewUs,
        unevenUs: c.looseUnevenUs,
        tint: c.looseTint,
        old: c.looseOld,
        lap: c.looseLap,
        slipNs: c.looseSlipNs,
        roll: c.looseRoll,
      },
      env.frame,
      env.looseRan,
      env.looseSlip,
    ),
    ...tripValues(
      {
        reachIre: c.tripReachIre,
        noiseIre: c.tripNoiseIre,
        lap: c.tripLap,
        lines: c.tripLines,
        slipNs: c.tripSlipNs,
        self: c.tripSelf,
      },
      env.frame,
      env.tripRan,
    ),
    fbMix: c.fbMix,
    fbZoom: c.fbZoom,
    fbRotate: (c.fbRotateDeg * Math.PI) / 180,
    fbSweep: c.fbMirror > 0.5 ? -1 : 1,
    fbShiftX: c.fbShiftX,
    fbShiftY: c.fbShiftY,
    fbGain: c.fbGain,
    fbFocus: c.fbFocus,
    fbVign: c.fbVign,
    fbBlack: c.fbBlack,
    fbKnee: c.fbKnee,
    fbIris: c.fbIris,
    fbLag: c.fbLag,
    fbComet: c.fbComet,
    fbHalo: c.fbHalo,
    fbHaloPx: c.fbHaloPx,
    fbPull: c.fbPullPx,
    fbStick: c.fbStick,
    fbStickRate: 1 - Math.exp(-1 / (c.fbStickS * 60)),
    fbRegShift: c.fbRegShiftPx / ACTIVE_WIDTH,
    fbRegSize: c.fbRegSizePct / 100,
    crtCutoff: c.crtCutoff,
    crtGamma: c.crtGamma,
    crtSat: c.crtSat,
    crtSpot: c.crtSpot,
    crtGrain: c.crtGrain,
    crtBloom: c.crtBloom,
    crtHalation: c.crtHalation,
    crtGlow: c.crtGlow,
    crtHaloKey: c.crtHaloKey,
    crtHaloGold: c.crtHaloGold,
    crtSvm: c.crtSvm,
    crtSvmWidth: c.crtSvmWidth,
    crtConverge: c.crtConverge,
    crtPurity: c.crtPurity,
    crtPurityX: c.crtPurityX,
    crtPurityY: c.crtPurityY,
    crtPuritySize: c.crtPuritySize,
    magField: c.magField,
    magPull: c.magPull,
    magStain: c.magStain,
    magX: c.magX,
    magY: c.magY,
    magReach: c.magReach,
    magSide: c.magSide,
    maskOn: env.maskOn ? 1 : 0,
    coil: c.degauss,
    coilPhase: (env.frame * COIL_BEAT) % 1,
    aGain: c.aGain,
    bGain: c.bGain,
    bRing: c.bRing,
    busClip: c.busClip,
    busDiode: c.busDiode,
    busSound: c.busSound,
    busKey: c.busKey,
    busSteps: c.busSteps,
    busCut: c.busCut,
    busBounce: c.busBounce,
    bLeak: c.bLeak,
    bCapture: c.bCaptureUs * 1e-6 * SAMPLE_RATE,
    ...genlockPhase(c.bHPosUs, c.bVPosLines),
    bHue: (c.bHueDeg * Math.PI) / 180,
    bVidGain: c.bVidGain,
    bInv: c.bInv,
    deintB: c.deintB,
    // No deck is paused on the program bus — a held deck is a fault on one
    // source's feed, and packFeed overwrites these with that deck's state.
    bPause: 0,
    bPauseBar: 0,
    bGenlock: c.bGenlock,
    wipeMode: c.wipeMode,
    wipeSoft: c.wipeSoft,
    pipMix: c.pipMix,
    pipX: c.pipX,
    pipY: c.pipY,
    pipW: c.pipW,
    pipH: c.pipH,
    pipBorder: c.pipBorder,
    pipSoft: c.pipSoft,
    pipKey: c.pipKey,
    pipKeyLevel: c.pipKeyLevel,
    pipKeySoft: c.pipKeySoft,
    bKey: c.bKey,
    bKeyHue: (c.bKeyHueDeg * Math.PI) / 180,
    bKeyAccept: (c.bKeyAcceptDeg * Math.PI) / 180,
    bKeyClip: c.bKeyClip,
    bKeySoft: c.bKeySoft,
    bKeySpill: c.bKeySpill,
    bKeyDelay: c.bKeyDelayUs * 1e-6 * SAMPLE_RATE,
    bKeySource: c.bKeySource,
    bKeyAdditive: additiveKeyerOn(c.bKeySource, c.bKeyAdditive) ? 1 : 0,
    bKeyLevel: c.bKeyLevel,
    bKeyBackY: c.bKeyBackY,
    bKeyFeed: 0,
    bKeyEdge: c.bKeyEdge,
    bKeyEdgeH: c.bKeyEdgeUs * 1e-6 * SAMPLE_RATE,
    bKeyEdgeV: c.bKeyEdgeUs * LINES_PER_US,
    bKeyEdgeY: c.bKeyEdgeY,
    bKeyEdgeHue: (c.bKeyEdgeHueDeg * Math.PI) / 180,
    bKeyEdgeSat: c.bKeyEdgeSat,
    bKeyFill: c.bKeyFill,
    bKeyMatteY: c.bKeyMatteY,
    bKeyMatteHue: (c.bKeyMatteHueDeg * Math.PI) / 180,
    bKeyMatteSat: c.bKeyMatteSat,
    bKeyFillHue: (c.bKeyFillHueDeg * Math.PI) / 180,
    bKeyFillMixA: c.bKeyFillMixA,
    bKeyFillFlip: 0,
    trackAmt: env.trackAmt,
    trackPos: env.trackPos,
    shuttleBars: env.shuttleBars,
    shuttlePhase: env.shuttlePhase,
    stripSkew: 0,
    cfbMix: c.cfbMix,
    cfbDiode: c.cfbDiode,
    cfbGain: c.cfbGain,
    cfbDelay: c.cfbDelayUs * 1e-6 * SAMPLE_RATE,
    cfbLines: c.cfbLines,
    cfbKey: c.cfbKey,
    cfbKeyLevel: c.cfbKeyLevel,
    cfbKeySoft: c.cfbKeySoft,
    cfbTrail: c.cfbTrail,
    cfbFlip: 0,
    cfbFilterFc: (c.cfbFilterMHz * 1e6) / SAMPLE_RATE,
    cfbFilterQ: c.cfbFilterQ,
    cfbFilterBoost: c.cfbFilterBoost,
    cfbServo: c.cfbServoUs * 1e-6 * SAMPLE_RATE,
    cfbRing: c.cfbRing,
    cfbKeyExt: c.cfbKeyExt,
    cfbKeyHue: (c.cfbKeyHueDeg * Math.PI) / 180,
    cfbKeyAccept: (c.cfbKeyAcceptDeg * Math.PI) / 180,
    cfbRingSrc: c.cfbRingSrc,
    cfbCarrierPhase: env.cfbCarrierPhase,
    cfbCarrierPerSample: loRadPerSample(c.cfbCarrierKHz),
    cfbReturn: c.cfbReturn,
    cfbClock: c.cfbClockPct * 0.01,
    cfbNoise: c.cfbNoiseIre,
    cfbGenlock: c.cfbGenlock,
    // Mistuning frees the sound carrier from its trap, so the buzz the
    // soundIre knob dials in deliberately arrives uninvited — same term,
    // two causes on one wire.
    soundIre: c.soundIre + 15 * Math.max(c.rfMistuneMHz, 0) ** 1.5,
    rfSoften: clamp01(-c.rfMistuneMHz),
    rfIntermod: 0.22 * Math.max(c.rfMistuneMHz, 0),
    rfAdjIre: 18 * c.rfAdjacent,
    rfCoAmp: c.rfCochannel,
    rfCoAgc: c.rfCochannel > 0 ? cochannelAgc(c.rfCochannel) : 1,
    rfSnow: c.rfSnow,
    ingressIre: 11 * c.ingress,
    agc: c.agc,
    abl: c.abl,
    chromaCoarse: c.chromaCoarse,
    demodReach: demodReach(c.demodMHz * 1e6, c.chromaTail),
    scanBeam: c.scanBeam,
    scanBloom: c.scanBloom,
    phosphor: c.phosphor,
    phosphorMode: c.phosphorMode,
    phosphorSkew: c.phosphorSkew,
    phosphorBleed: c.phosphorBleed,
    // A field of full white at rate 1 wears the coating to half efficiency in
    // a second; the dose is a count of such fields.
    burnRate: c.burnRate / 60,
    burnDepth: c.burnDepth,
    crtSharp: c.crtSharp,
    maskAmt: c.maskAmt,
    maskPitch: c.maskPitch,
    crtZoom: c.crtZoom,
    crtZoomX: c.crtZoomX,
    crtZoomY: c.crtZoomY,
    dbgView: env.dbgView,
  }
}
