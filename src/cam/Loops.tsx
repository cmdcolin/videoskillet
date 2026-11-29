import { useState } from 'react'

import { cameraBusShare } from '../ui/cameraLap'
import { SLIDER_BY_KEY, loopGroups } from '../ui/controls'
import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { CloseIcon } from './icons'
import { KEYER_KNOBS } from './keyed'
import { ShutterButton } from './Shutter'
import { Knob } from './Tune'

import type { ControlKey, Controls } from '../core/controls'
import type { LoopPlace, SliderDef } from '../ui/controls'
import type { SheetShutter } from './Tune'

// The knobs that do most of each loop's work, in the order a hand reaches for
// them: how much returns, how hard, and where each lap lands.
const MAIN: Record<LoopPlace, ControlKey[]> = {
  camera: ['fbMix', 'fbGain', 'fbZoom', 'fbRotateDeg', 'fbShiftX', 'fbShiftY'],
  mixer: [
    'cfbMix',
    'cfbGain',
    'cfbDelayUs',
    'cfbLines',
    'cfbTrail',
    'cfbServoUs',
  ],
}

type Part = LoopPlace | 'key'

const PARTS: { part: Part; tab: string; name: string; about: string }[] = [
  {
    part: 'camera',
    tab: 'camera',
    name: 'camera loop',
    about: 'a camera pointed at the screen, fed back into the input',
  },
  {
    part: 'mixer',
    tab: 'mixer',
    name: 'mixer loop',
    about: 'the mixer’s output patched back into its own input',
  },
  {
    part: 'key',
    tab: 'key',
    name: 'colour key',
    about:
      'the camera keyed on a colour, filled from the mixer’s frame store; tap the picture to pick the colour',
  },
]

const LOOP_PLACES: LoopPlace[] = ['camera', 'mixer']

// The sheet opens on the loop that is running, and on the camera loop when
// both are or neither is.
const runningPart = (c: Controls): Part =>
  c.fbMix === 0 && c.cfbMix !== 0 ? 'mixer' : 'camera'

const cameraBusNote = (share: number) =>
  share === 0
    ? 'the A/B mix keeps the camera off the screen, so this loop has nothing to go round'
    : `the A/B mix shows the camera at ${Math.round(Math.abs(share) * 100)}%, which scales every lap of this loop; raise the gain to make it back`

const sliders = (place: LoopPlace, more: boolean) => {
  const all = loopGroups(place).flatMap(g => g.sliders)
  const main = MAIN[place].flatMap(k => all.filter(s => s.key === k))
  return more ? [...main, ...all.filter(s => !main.includes(s))] : main
}

const keyerSliders = (more: boolean): SliderDef[] =>
  [...KEYER_KNOBS.main, ...(more ? KEYER_KNOBS.more : [])].flatMap(
    k => SLIDER_BY_KEY.get(k) ?? [],
  )

export interface KeyerSwitch {
  on: boolean
  disabled: boolean
  onSwitch: (on: boolean) => void
}

// Every feedback knob on the set, whatever look is up, one part at a time:
// the camera loop, the mixer loop, and the chroma keyer, which switches the
// camera onto B and fills what it cuts from the frame store. Each shows its
// main knobs, and the rest of them after `more`. A knob moved here lands on
// top of the look, the same as one moved in the tune sheet.
export function Loops(props: {
  controls: Controls
  keyer: KeyerSwitch
  tweaked: boolean
  shutter: SheetShutter
  onKnob: (key: ControlKey, value: number) => void
  onReset: () => void
  onClose: () => void
}) {
  const [more, setMore] = useState(false)
  const [part, setPart] = useState(() => runningPart(props.controls))
  const camBus = cameraBusShare(props.controls)
  const shown = PARTS.find(p => p.part === part) ?? PARTS[0]!
  const defs =
    part === 'key'
      ? props.keyer.on
        ? keyerSliders(more)
        : []
      : sliders(part, more)
  return (
    <section className={styles.sheet} aria-label="Feedback loops">
      <header className={styles.sheetHead}>
        <span className={styles.places} role="tablist" aria-label="Feedback">
          {PARTS.map(p => (
            <button
              key={p.part}
              role="tab"
              aria-selected={p.part === part}
              aria-label={p.name}
              className={cx(styles.place, p.part === part && styles.placeOn)}
              onClick={() => setPart(p.part)}
            >
              {p.tab}
            </button>
          ))}
        </span>
        <button
          className={styles.sheetButton}
          disabled={!props.tweaked}
          onClick={() => props.onReset()}
        >
          reset
        </button>
        <ShutterButton mini {...props.shutter} />
        <button
          className={styles.sheetClose}
          aria-label="close"
          onClick={() => props.onClose()}
        >
          <CloseIcon />
        </button>
      </header>
      <div className={styles.knobs}>
        <p className={styles.about}>
          {shown.name}: {shown.about}
        </p>
        {part === 'camera' && camBus !== 1 ? (
          <p className={styles.about}>{cameraBusNote(camBus)}</p>
        ) : null}
        {part === 'key' ? (
          <div className={styles.knob}>
            <span className={styles.knobName}>key</span>
            <span className={styles.choices}>
              {[false, true].map(on => (
                <button
                  key={String(on)}
                  className={cx(
                    styles.choice,
                    props.keyer.on === on && styles.choiceOn,
                  )}
                  aria-pressed={props.keyer.on === on}
                  disabled={props.keyer.disabled}
                  onClick={() => props.keyer.onSwitch(on)}
                >
                  {on ? 'on' : 'off'}
                </button>
              ))}
            </span>
          </div>
        ) : null}
        {defs.map(def => (
          <Knob
            key={def.key}
            def={def}
            value={props.controls[def.key]}
            onChange={v => props.onKnob(def.key, v)}
          />
        ))}
        {part === 'key' && !props.keyer.on ? null : (
          <button
            className={cx(styles.sheetButton, styles.moreKnobs)}
            aria-pressed={more}
            onClick={() => setMore(!more)}
          >
            {more ? 'fewer knobs' : 'more knobs'}
          </button>
        )}
      </div>
    </section>
  )
}

// The keys this sheet can move, for a reset that leaves the look's other
// knobs alone.
export const LOOP_KEYS: ReadonlySet<string> = new Set([
  ...LOOP_PLACES.flatMap(place => sliders(place, true).map(s => s.key)),
  ...keyerSliders(true).map(s => s.key),
])
