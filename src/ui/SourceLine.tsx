import { use } from 'react'

import { clamp01 } from '../core/math'
import {
  HOME_SOURCE,
  SCREEN_SHARE,
  SOURCE_DESC,
  SOURCE_KIND,
  SOURCE_KIND_ORDER,
} from '../sources/modes'
import {
  ControlStoreContext,
  useControlReading,
  useControlsApi,
} from './ControlsContext'
import { cx } from './cx'
import {
  MIX_MODES,
  MIX_MODE_SHORT,
  MIX_MODE_TITLE,
  mixLabel,
  mixLevel,
  mixModeOf,
  mixPick,
  mixThrow,
  nextWipe,
} from './mixModel'
import { MenuItem, Popover } from './Popover'
import styles from './SourceLine.module.css'
import { AUDIO_DESC, AUDIO_MODES } from './useAudio'

import type { SourceBMode, SourceKind, SourceMode } from '../sources/modes'
import type { MixMode } from './mixModel'
import type { SlotView } from './slotView'
import type { AudioMode } from './useAudio'
import type { CSSProperties } from 'react'

type Mode = SourceMode | SourceBMode
type Fields = 'tag' | 'mode' | 'name' | 'select'
type DeckA = Pick<SlotView<SourceMode>, Fields>
type DeckB = Pick<SlotView<SourceBMode>, Fields>

const SHORT: Record<Mode, string> = {
  none: 'off',
  bars: 'bars',
  sweep: 'sweep',
  'tv static': 'tv static',
  'vhs static': 'vhs static',
  synth: 'synth',
  cat: 'photo',
  portrait: 'portrait',
  'clip-test': 'test clip',
  'wiki-random': 'commons',
  'ia-random': 'archive',
  browse: 'browse…',
  teletype: 'text card…',
  file: 'video or photo file…',
  library: 'your clips…',
  url: 'video url…',
  youtube: 'any site url…',
  webcam: 'camera',
  screen: 'screen…',
}

const KIND_HEAD: Record<SourceKind, string | null> = {
  off: null,
  pattern: 'generated',
  bundled: 'bundled',
  pool: 'archives',
  yours: 'yours',
  live: 'live',
}

const NAMED: ReadonlySet<SourceKind> = new Set(['pool', 'yours'])

const current = (deck: { mode: Mode; name: string }) =>
  NAMED.has(SOURCE_KIND[deck.mode]) && deck.name !== ''
    ? deck.name
    : SHORT[deck.mode].replace('…', '')

function SourceMenu<T extends Mode>(props: {
  deck: { tag: string; mode: T; name: string; select: (m: T) => void }
  offered: readonly T[]
  align: 'start' | 'end'
}) {
  const { deck } = props
  const bands = SOURCE_KIND_ORDER.map(kind => ({
    kind,
    modes: props.offered.filter(m => SOURCE_KIND[m] === kind),
  })).filter(b => b.modes.length > 0)
  return (
    <Popover
      align={props.align}
      trigger={attrs => (
        <button
          type="button"
          className={cx(styles.pick, deck.mode === 'none' && styles.pickOff)}
          popoverTarget={attrs.popoverTarget}
          style={attrs.style}
          title={SOURCE_DESC[deck.mode]}
          aria-label={`source ${deck.tag}`}
        >
          <span className={styles.tag}>{deck.tag}</span>
          <span className={styles.name}>{current(deck)}</span>
          <span className={styles.caret}>▾</span>
        </button>
      )}
    >
      {id => (
        <div className={styles.list}>
          {bands.map(b => (
            <div key={b.kind} className={styles.band}>
              {KIND_HEAD[b.kind] === null ? null : (
                <div className={styles.head}>{KIND_HEAD[b.kind]}</div>
              )}
              {b.modes.map(m => (
                <MenuItem
                  key={m}
                  icon={deck.mode === m ? '✓' : ''}
                  label={SHORT[m]}
                  hint=""
                  title={SOURCE_DESC[m]}
                  closes={id}
                  onClick={() => deck.select(m)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </Popover>
  )
}

// System audio comes through a screen share, so a phone without one is not
// offered it.
const SOUND_MODES = AUDIO_MODES.filter(m => m !== 'system' || SCREEN_SHARE)

const SOUND_SHORT: Record<AudioMode, string> = {
  off: 'off',
  mic: 'microphone',
  system: 'shared tab',
  file: 'song file…',
  video: 'clip sound',
}

// The audio input, the third source: it feeds no picture and drives sync and
// deflection. The menu sits at the end of the mix row, and the Sound stage on
// the chain map keeps the controls that shape it.
function SoundMenu(props: {
  mode: AudioMode
  name: string
  offered: readonly AudioMode[]
  select: (m: AudioMode) => void
}) {
  const shown =
    props.mode === 'file' && props.name !== ''
      ? props.name
      : props.mode === 'off'
        ? 'sound'
        : SOUND_SHORT[props.mode].replace('…', '')
  return (
    <Popover
      align="end"
      trigger={attrs => (
        <button
          type="button"
          className={cx(
            styles.pick,
            styles.sound,
            props.mode === 'off' && styles.pickOff,
          )}
          popoverTarget={attrs.popoverTarget}
          style={attrs.style}
          title={AUDIO_DESC[props.mode]}
          aria-label="sound"
        >
          <span className={styles.tag}>♪</span>
          <span className={styles.name}>{shown}</span>
          <span className={styles.caret}>▾</span>
        </button>
      )}
    >
      {id => (
        <div className={styles.list}>
          {props.offered.map(m => (
            <MenuItem
              key={m}
              icon={props.mode === m ? '✓' : ''}
              label={SOUND_SHORT[m]}
              hint=""
              title={AUDIO_DESC[m]}
              closes={id}
              onClick={() => props.select(m)}
            />
          ))}
        </div>
      )}
    </Popover>
  )
}

const FADER_KEYS: ReadonlySet<string> = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
])

function MixFader(props: { dim: boolean; wake: () => void }) {
  const store = use(ControlStoreContext)
  const { writeControls, beginHand } = useControlsApi()
  const p = useControlReading(mixLevel)
  const mode = useControlReading(mixModeOf)
  const hold = () => {
    beginHand()
    if (props.dim) props.wake()
  }
  const fill: CSSProperties & Record<'--lo' | '--hi' | '--def', string> = {
    '--lo': '0%',
    '--hi': `${p * 100}%`,
    '--def': '0%',
  }
  return (
    <input
      type="range"
      className={cx(styles.fader, props.dim && styles.off)}
      style={fill}
      aria-label="how much of B"
      title={
        mode === 'wipe'
          ? 'where the wipe edge sits: all A at the left, all B at the right'
          : mode === 'inset'
            ? 'how solid the inset is'
            : 'how much of B: all A at the left, all B at the right'
      }
      min={0}
      max={1}
      step={0.01}
      value={p}
      onPointerDown={hold}
      onKeyDown={e => {
        if (FADER_KEYS.has(e.key)) hold()
      }}
      onChange={e =>
        writeControls(mixThrow(store.get(), clamp01(Number(e.target.value))))
      }
    />
  )
}

// How B goes over A. A menu, since it is set once in a while; the button says
// which one is on.
function MixMenu(props: { dim: boolean; wake: () => void }) {
  const store = use(ControlStoreContext)
  const { writeControls, beginHand } = useControlsApi()
  const mode = useControlReading(mixModeOf)
  const label = useControlReading(c => mixLabel(c, mixModeOf(c)))
  const pick = (m: MixMode) => {
    const c = store.get()
    const next = mode === m && m === 'wipe' ? nextWipe(c) : mixPick(c, m)
    if (next !== c) beginHand()
    if (props.dim) props.wake()
    if (next !== c) writeControls(next)
  }
  return (
    <Popover
      align="start"
      trigger={attrs => (
        <button
          type="button"
          className={cx(styles.pick, props.dim && styles.off)}
          popoverTarget={attrs.popoverTarget}
          style={attrs.style}
          title={`how A and B combine: ${MIX_MODE_TITLE[mode]}`}
          aria-label={`mix: ${label}`}
        >
          <span className={styles.tag}>mix</span>
          <span className={styles.name}>{label}</span>
          <span className={styles.caret}>▾</span>
        </button>
      )}
    >
      {id => (
        <div className={styles.mixes}>
          {MIX_MODES.map(m => (
            <button
              key={m}
              type="button"
              className={styles.mix}
              aria-pressed={mode === m}
              // The wipe leaves the menu up, so pressing it again for the next
              // shape does not mean opening it again.
              popoverTarget={m === 'wipe' ? undefined : id}
              popoverTargetAction={m === 'wipe' ? undefined : 'hide'}
              onClick={() => pick(m)}
            >
              <span className={styles.tick}>{mode === m ? '✓' : ''}</span>
              <span>{mode === m ? label : m}</span>
              <span className={styles.mixSays}>{MIX_MODE_SHORT[m]}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}

export function SourceLine(props: {
  a: DeckA
  b: DeckB
  offered: readonly SourceMode[]
  sound?: {
    mode: AudioMode
    name: string
    offered?: readonly AudioMode[]
    select: (m: AudioMode) => void
  }
}) {
  const offeredB: readonly SourceBMode[] = ['none', ...props.offered]
  const bOff = props.b.mode === 'none'
  const wake = () => props.b.select(HOME_SOURCE.b)
  return (
    <div className={styles.line}>
      <div className={styles.decks}>
        <SourceMenu deck={props.a} offered={props.offered} align="start" />
        <MixFader dim={bOff} wake={wake} />
        <SourceMenu deck={props.b} offered={offeredB} align="end" />
      </div>
      <div className={styles.decks}>
        <MixMenu dim={bOff} wake={wake} />
        {props.sound === undefined ? null : (
          <SoundMenu
            mode={props.sound.mode}
            name={props.sound.name}
            offered={props.sound.offered ?? SOUND_MODES}
            select={props.sound.select}
          />
        )}
      </div>
    </div>
  )
}
