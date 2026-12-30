import { useSyncExternalStore } from 'react'

import { cx } from './cx'
import { MORPH_LABELS, MORPH_SECONDS } from './morph'
import styles from './PatchSection.module.css'
import { Section } from './Section'
import { ToggleButtonGroup } from './ToggleButtonGroup'

import type { MorphSeconds, MorphStore } from './morph'
import type { ProfileFlash } from './useSavedProfiles'
import type { ReactNode } from 'react'

// Everything about the board on screen that is read rather than pressed in a
// hurry: where it goes (share, save), how it comes back (reset), how long its
// changes take to arrive, and what it is made of.
//
// A section of the panel rather than a menu under a button called `board`. The
// menu was a grab-bag behind a word, and the word was the only thing naming
// what the app thinks of as one object: the whole set of controls, bay and all,
// that makes the picture. A heading says that name where it can be read, wears
// what just happened to a save, and still folds to one line — which is how it
// is nearly always, since the verbs inside it are the ones a session presses a
// few times an hour.
//
// It sits above the presets rather than at the foot of the panel so the name
// lands near the top row whose boards it is about, and folded it costs the
// catalog one line.
export function PatchSection(props: {
  // The look on its way out of the app.
  onShare: () => void
  // The library of saved presets, as its own button: a name box and the list,
  // which are more than a row of a section can hold.
  saved: ReactNode
  // What just happened to a save. The heading answers for it, since ctrl+S
  // saves with this section folded.
  saveFlash: ProfileFlash | null
  // The whole board back to stock.
  onReset: () => void
  // How long every arriving board takes to get here. It is in this section
  // rather than in a settings dialog because it changes what randomize, the
  // presets and undo all *do*, and because the duration you want is a function
  // of what you are doing right now: a cut while dialing a look in, a long
  // morph while performing one.
  morphSeconds: MorphSeconds
  onSetMorph: (seconds: MorphSeconds) => void
  // A morph's progress, as a store rather than a value: it changes every frame,
  // and a prop would mean App re-rendering the whole panel at that rate to
  // carry it down here. Subscribed to by the two buttons that draw it.
  morphStore: MorphStore
  onStopMorph: () => void
  // Every control sitting off stock, as a button that opens them (ChangeList).
  changes: ReactNode
}) {
  return (
    <Section
      title="This patch"
      defaultOpen={false}
      summary={FLASH_WORDS[props.saveFlash?.kind ?? 'idle']}
      // While a morph travels and this section is folded, the heading carries
      // the one thing about it that cannot wait: how far it has got, and the
      // way to stop it half way. Open, the morph row below says both, and two
      // stop buttons on one screen would be two answers to the same question.
      //
      // Open, the heading carries the save instead. `summary` is folded-only
      // across the whole panel, which is right for a state you can read by
      // opening the section — but a save leaves no trace in the body to read,
      // so with this section open ctrl+S used to report nothing anywhere on
      // screen. The word belongs in the same place either way.
      help={({ open }) =>
        open ? (
          <SaveWord flash={props.saveFlash} />
        ) : (
          <MorphFlight store={props.morphStore} onStop={props.onStopMorph} />
        )
      }
    >
      <div className={styles.verbs}>
        <button
          className={styles.btn}
          onClick={() => props.onShare()}
          title="copy a link to this patch, save a still or record a video"
        >
          share
        </button>
        {props.saved}
        <button
          className={styles.btn}
          onClick={() => props.onReset()}
          title="put the whole patch back to stock: every control, the modulation bay and the stab gate — the same as the “clean” preset. Your sources and where you are looking stay as they are, and ctrl+z undoes it"
        >
          reset
        </button>
      </div>
      <MorphControl
        morphSeconds={props.morphSeconds}
        onSetMorph={props.onSetMorph}
        store={props.morphStore}
        onStop={props.onStopMorph}
      />
      {props.changes}
    </Section>
  )
}

// How the last save went, in the line the heading shows. Words rather than a
// tick: a mark on a heading is a legend to learn, and the heading has the room
// this one needs.
const FLASH_WORDS = {
  idle: undefined,
  saved: 'saved',
  failed: 'not saved',
  'needs-auth': 'sign in to save',
}

// How far a morph has got, swept across the button that stops it. A long morph
// is otherwise indistinguishable from an app that ignored you: at 30s the first
// second of an undo moves almost nothing.
//
// Swept by transform rather than width: a scale is composited, so eighteen
// hundred frames of it never touch layout. Progress moves every frame, so only
// the components that draw it subscribe — held in App it would re-render the
// whole panel at the frame rate.
function MorphFill(props: { store: MorphStore }) {
  const progress = useSyncExternalStore(props.store.subscribe, props.store.get)
  return progress === null ? null : (
    <span
      className={styles.flightFill}
      style={{ transform: `scaleX(${progress})` }}
    />
  )
}

// The one stop button, worn by the folded heading and by the morph row alike.
// Shared rather than written out at both call sites: the row's own copy was
// built without the fill, so a morph stopped from an open section travelled
// with no sign of how far it had got.
function StopHere(props: { store: MorphStore; onStop: () => void }) {
  return (
    <button
      className={cx(styles.btn, styles.flight)}
      onClick={() => props.onStop()}
      title="stop here and keep the half-way patch. Grabbing any slider does the same"
    >
      <MorphFill store={props.store} />
      <span className={styles.flightLabel}>stop here</span>
    </button>
  )
}

// The stop button, drawn only while something is travelling.
function MorphFlight(props: { store: MorphStore; onStop: () => void }) {
  const travelling = useSyncExternalStore(
    props.store.subscribe,
    () => props.store.get() !== null,
  )
  return travelling ? (
    <StopHere store={props.store} onStop={props.onStop} />
  ) : null
}

// The same word `summary` carries while the section is folded, for the heading
// of an open one.
function SaveWord(props: { flash: ProfileFlash | null }) {
  const word = FLASH_WORDS[props.flash?.kind ?? 'idle']
  return word === undefined ? null : (
    <span className={styles.saveWord}>{word}</span>
  )
}

const MORPH_OPTIONS = MORPH_SECONDS.map(s => MORPH_LABELS[s])

// How long a patch takes to arrive, and while one travels, the way to stop it
// half way and keep what is there. The durations stay in the cell while the stop
// button covers them, so the row keeps its size.
function MorphControl(props: {
  morphSeconds: MorphSeconds
  onSetMorph: (seconds: MorphSeconds) => void
  store: MorphStore
  onStop: () => void
}) {
  const travelling = useSyncExternalStore(
    props.store.subscribe,
    () => props.store.get() !== null,
  )
  return (
    <div
      className={styles.morphRow}
      title="how long presets, rolls and undo take to arrive. Rolling again on the way carries on from wherever the patch has got to"
    >
      <span>morph</span>
      <span className={styles.morphSlot}>
        <span className={cx(travelling && styles.morphHidden)}>
          <ToggleButtonGroup
            label="how long changes take to arrive"
            solid
            options={MORPH_OPTIONS}
            value={MORPH_SECONDS.indexOf(props.morphSeconds)}
            onChange={i => props.onSetMorph(MORPH_SECONDS[i] ?? 1)}
          />
        </span>
        {travelling ? (
          <StopHere store={props.store} onStop={props.onStop} />
        ) : null}
      </span>
    </div>
  )
}
