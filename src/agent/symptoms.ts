import type { ControlKey } from '../core/controls'

// What people call a fault they can see, against the controls that cause it.
// The panel names each control after its mechanism ("sticky shed", "HV sag"),
// and nobody asks for a picture in those words.
export const SYMPTOMS: Readonly<Record<string, readonly ControlKey[]>> = {
  'tear tearing rip shear slip': [
    'tbStickNs',
    'hHold',
    'headSwitchShiftUs',
    'connectorGlitch',
    'audioTear',
  ],
  'wobble wobbly jitter shake shaky wavy unstable': [
    'tbJitterNs',
    'tbWowNs',
    'tbStickNs',
    'underJitterDeg',
  ],
  'roll rolling rolls flip': ['vHold', 'vFreqHz', 'bRollLps', 'audioRoll'],
  'worn old damaged tape vhs': [
    'dropoutRate',
    'trackAmt',
    'tbStickNs',
    'colorUnderMix',
    'headSwitchNoise',
    'dubGens',
  ],
  'grain grainy static fuzz fuzzy': ['noiseIre', 'chromaNoiseIre', 'rfSnow'],
  'bend bent warp lean skew distort': ['hvSagUs', 'bendUs', 'audioSagUs'],
  'broken collapse falling apart lose lost scrambled': [
    'scramble',
    'hHold',
    'vHold',
    'connectorGlitch',
    'hvSagUs',
    'trackAmt',
  ],
  'glitch glitchy dramatic': [
    'tbStickNs',
    'connectorGlitch',
    'trackAmt',
    'dropoutRate',
    'headClog',
  ],
  'grey gray washed colourless saturation saturated vivid': [
    'chromaGain',
    'killThresh',
    'crtSat',
  ],
  'rainbow hue colour color': [
    'scDetuneKHz',
    'tintDeg',
    'cfbDelayUs',
    'burstLock',
  ],
  'feedback tunnel spiral echo trails smear': [
    'fbMix',
    'fbZoom',
    'fbRotateDeg',
    'cfbMix',
    'cfbTrail',
  ],
  'punch zoom': ['crtZoom', 'fbZoom'],
  'blur blurry soft': ['lumaMHz', 'demodMHz', 'fbFocus'],
  'dark darker bright brighter glow': ['abl', 'crtBloom', 'crtCutoff'],
  'slow slower freeze frozen': ['timeScale', 'aPause'],
}
