import { presetControls, waitsForHit } from './presets'
import { subtleLoop } from './subtleLoop'

import type { PresetDef } from './presets'

export const LOOP_GROUP = 'Feedback loops'
export const SHOT_GROUP = 'One-shots'

export const STARTERS = [
  'heldGhostsInTheDark',
  'diamondTearInTheDark',
  'theLightIsALapBehind',
  'burnthrough',
  'rainbowStorm',
  'violetTears',
  'crushedContours',
]

export const GROUP_ORDER = [
  'Clean',
  LOOP_GROUP,
  SHOT_GROUP,
  'Circuit bent',
  'Past the redline',
  'RF / Broadcast',
  'Cross-wired',
  'Sync / Deflection',
  'Decoder',
  'Full board',
  'Tape wear',
  'Bad cables',
  'Phosphor / CRT',
  'A/B mixing',
  'Switcher',
]

export const LEADS = [
  ...STARTERS,
  'swimmingRainbow',
  'colourInPieces',
  'colourWalksOffTheEdges',
  'acidZebra',
  'combedByAMagnet',
  'zebraOnAndOff',
  'negativeZebra',
  'tornCircleInTheDark',
  'crushedSyncInTheDark',
  'shadowsHalfDecoded',
  'warmTornShadows',
  'subcarrierSiren',
  'chasingItsOwnColour',
  'carvedByTheLivePicture',
  'theFaceStaysOutOfIt',
  'clockAndCrystal',
  'litAtTheEdges',
  'moltenOutlines',
  'flipChain',
  'rungsInTheLight',
  'cometTails',
  'swingingMagnet',
  'nightTube',
  'silkscreen',
  'latchedEnhancer',
  'tornBands',
  'jitteryRingMod',
  'slowSwim',
  'twoMultipliers',
  'contourLines',
  'outOfHeadroom',
  'soundAtTheRails',
  'lightThatStays',
  'chromaRails',
  'scrambledChannel',
  'triModeScrambler',
  'marbledChannel',
  'boxInALoop',
  'videoCipher',
  'ssavi',
  'bootlegFight',
  'sVideoMiswire',
  'negative',
  'inRelief',
  'supplyChaos',
  'fullCollapse',
  'collapsedAxes',
  'eatenTape',
  'tintInASlowHand',
  'hueRidesTheLight',
  'greenTerminal',
  'radarTube',
  'rainbowGhosts',
  'zebraTrails',
  'ghostOutlines',
  'neonLace',
  'keySweep',
  'extrudedRibbons',
  'leakingFader',
  'keyOffADub',
]

const rankIn = (list: readonly string[], name: string) => {
  const i = list.indexOf(name)
  return i === -1 ? list.length : i
}

const groupRank = (name: string) => rankIn(GROUP_ORDER, name)

const presetRank = (p: PresetDef) => rankIn(LEADS, p.name)

const groupOf = (p: PresetDef) => (waitsForHit(p) ? SHOT_GROUP : p.group)

const bigGeometry = (p: PresetDef) =>
  subtleLoop(presetControls(p.patch)) ? 0 : 1

export const groupPresets = (presets: readonly PresetDef[]) =>
  presets
    .reduce<{ name: string; defs: PresetDef[] }[]>((acc, p) => {
      const name = groupOf(p)
      const g = acc.find(x => x.name === name)
      if (g === undefined) acc.push({ name, defs: [p] })
      else g.defs.push(p)
      return acc
    }, [])
    .toSorted((a, b) => groupRank(a.name) - groupRank(b.name))
    .map(g => ({
      ...g,
      defs: g.defs.toSorted(
        (a, b) =>
          presetRank(a) - presetRank(b) ||
          (g.name === LOOP_GROUP ? bigGeometry(a) - bigGeometry(b) : 0),
      ),
    }))
