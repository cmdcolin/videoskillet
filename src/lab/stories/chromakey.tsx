import { DEFAULT_CONTROLS } from '../../core/controls'
import { ChromaKeyBends, LabSwitch } from '../../ui/LabDiagram'
import { SUFFIX, useBackdrop, useForeground } from '../broadcast'
import styles from '../lab.module.css'
import { DrawingBench } from './DrawingPanel'

import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const LAB = 'https://myloveydove.com/videoskillet/lab'
const NEBULA = `${LAB}/cosmic-cliffs.jpg`
const GREEN_SCREEN = `${LAB}/dervish-green-screen${SUFFIX}`

const BACKING_HUE = 252

const STROBE = {
  bKeyFill: 2,
  cfbHold: 6,
  bKeyFillHueDeg: 0,
  bKeyFillMixA: 0.03,
  bKeyFillFraming: 1,
}

const START = {
  ...DEFAULT_CONTROLS,
  bGain: 1,
  bGenlock: 1,
  bKey: 1,
  bKeyHueDeg: BACKING_HUE,
  bKeyAcceptDeg: 40,
  bKeySpill: 0.8,
  bKeyLevel: 0.27,
  bKeyBackY: 0.4,
  ...STROBE,
}

const KEYER: readonly LabOption[] = [
  { label: 'off', patch: { bKey: 0 } },
  { label: 'hue slice', patch: { bKey: 1, bKeyAdditive: 0 } },
  { label: 'inverted', patch: { bKey: -1, bKeyAdditive: 0 } },
  { label: 'additive', patch: { bKey: 1, bKeyAdditive: 1 } },
]

const STORE_AT_REST = {
  cfbHold: DEFAULT_CONTROLS.cfbHold,
  bKeyFillHueDeg: 0,
  bKeyFillMixA: 0,
  bKeyFillFraming: 0,
}

const FILL: readonly LabOption[] = [
  { label: 'backdrop', patch: { bKeyFill: 0, ...STORE_AT_REST } },
  {
    label: 'matte',
    patch: {
      bKeyFill: 1,
      bKeyMatteY: 0.3,
      bKeyMatteHueDeg: 20,
      bKeyMatteSat: 0.4,
      ...STORE_AT_REST,
    },
  },
  { label: 'strobe', patch: STROBE },
  {
    label: 'rainbow',
    patch: {
      bKeyFill: 2,
      cfbHold: 8,
      bKeyFillHueDeg: 30,
      bKeyFillMixA: 0.1,
      bKeyFillFraming: 1,
    },
  },
  {
    label: 'freeze',
    patch: { bKeyFill: 3, ...STORE_AT_REST, bKeyFillFraming: 1 },
  },
]

const EDGE: readonly LabOption[] = [
  { label: 'none', patch: { bKeyEdge: 0 } },
  {
    label: 'border',
    patch: {
      bKeyEdge: 1,
      bKeyEdgeUs: 0.3,
      bKeyEdgeY: 0.8,
      bKeyEdgeHueDeg: 167,
      bKeyEdgeSat: 0.35,
    },
  },
  {
    label: 'drop shadow',
    patch: { bKeyEdge: 2, bKeyEdgeUs: 1.2, bKeyEdgeY: 0, bKeyEdgeSat: 0 },
  },
  {
    label: 'extrude',
    patch: {
      bKeyEdge: 3,
      bKeyEdgeUs: 2.5,
      bKeyEdgeY: 0.45,
      bKeyEdgeHueDeg: 104,
      bKeyEdgeSat: 0.4,
    },
  },
]

const KEY_PATH: readonly LabOption[] = [
  { label: 'trimmed', patch: { bKeyDelayUs: 0 } },
  { label: 'late', patch: { bKeyDelayUs: 0.8 } },
]

const RESETS: readonly LabReset[] = [
  { label: 'wheel', keys: ['bKeyHueDeg', 'bKeyAcceptDeg'] },
]

export function ChromakeyPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  useBackdrop(NEBULA, showPicture, showPortrait)
  useForeground(engine, GREEN_SCREEN)
  return (
    <>
      <DrawingBench
        engine={engine}
        name="chromakey"
        start={START}
        resets={RESETS}
      >
        <ChromaKeyBends />
        <LabSwitch name="Keyer" options={KEYER} />
        <LabSwitch name="Fill" options={FILL} />
        <LabSwitch name="Edge" options={EDGE} />
        <LabSwitch name="Key path" options={KEY_PATH} />
      </DrawingBench>
      <p className={styles.credit}>
        <span>
          Whirling dervish from{' '}
          <a href="https://commons.wikimedia.org/wiki/File:02018_0934_Drehender_Derwisch.webm">
            Drehender Derwisch
          </a>{' '}
          by Silar,{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0">
            CC BY-SA 4.0
          </a>
          , cut out with a matting model and set against a lit green backing.
        </span>
        <span>
          Cosmic Cliffs in the Carina Nebula:{' '}
          <a href="https://science.nasa.gov/asset/webb/cosmic-cliffs-in-the-carina-nebula-nircam-image/">
            NASA, ESA, CSA and STScI
          </a>
        </span>
      </p>
    </>
  )
}
