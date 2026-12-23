import { useState, useSyncExternalStore } from 'react'

import { cx } from './cx'
import { DRIFT_MODE_WORDS, DRIFT_SECONDS } from './drift'
import styles from './LookBar.module.css'
import { STAB_ON_HZ } from './modSlots'
import { MORPH_LABELS, MORPH_SECONDS } from './morph'
import { mutateAmountFor } from './mutate'
import { MenuItem, Popover } from './Popover'
import { ToggleButtonGroup } from './ToggleButtonGroup'

import type { DriftMode } from './drift'
import type { MorphSeconds, MorphStore } from './morph'
import type { MutateAmount } from './mutate'
import type { ProfileFlash } from './useSavedProfiles'
import type { ReactNode } from 'react'

// What the board menu, and the saved presets it opens, hang off.
export const BOARD_ANCHOR = '--board-menu'

// The verbs that act on the whole board, in the panel's top row: roll a new one,
// and walk back and forth. Anything
// done once in a while (share, save, reset, how changes arrive, the list of what
// moved) is in the board menu at the end of the row.
export function LookBar(props: {
  onSurprise: () => void
  onMutate: (amount: MutateAmount) => void
  // The third roll, and the only one that leaves every resting value alone: it
  // re-cables the modulation bay. It belongs in this segmented set rather than
  // in the bay's own stage — which is a box on the map, shut until you press it
  // — because it is the same gesture as the two beside it and gets pressed the
  // same way, repeatedly, while looking at the picture.
  onRollMotion: (amount: MutateAmount) => void
  // The three rolls that did not earn a word in the row. Each is a different
  // *shape* of random rather than a different amount of the ones above — see
  // the menu at the foot of this file for what each is for — and they are
  // behind the set's `⋯` because the row has no width left for a fourth word
  // and the segmented three are the ones a session reaches for by reflex.
  onSurpriseOne: () => void
  onSpike: (amount: MutateAmount) => void
  onCross: () => void
  // The nudge with nobody pressing it (ui/drift.ts). Outside the segmented set
  // rather than a fourth member of it, because it is not another roll: each of
  // the three in the set answers one press, and this is a mode the board stays
  // in until you say otherwise. It says which of its two states it is in in
  // words for the same reason — a switch whose only tell is a lit border is one
  // you have to press to find out about.
  drifting: boolean
  onToggleDrift: () => void
  // Which of the three shapes the switch sets going, and the caret that picks
  // one. Held by App rather than here because every stage heading's switch reads
  // it too — a heading has no room for a caret of its own.
  driftMode: DriftMode
  onPickDriftMode: (mode: DriftMode) => void
  // The stab gate, in the same menu because it is the same trip at frames
  // instead of seconds (signal/stab.ts). The row it belongs to is in the bay,
  // which is a box on the map: this is the switch, not the editor.
  gated: boolean
  onToggleStab: () => void
  // How long the verbs in this row take to arrive, and the button that cycles
  // it. It belongs here rather than in a settings dialog because it changes what
  // every other button in the row *does*, and because the duration you want is a
  // function of what you are doing right now: a cut while dialing a look in, a
  // long morph while performing one.
  morphSeconds: MorphSeconds
  onSetMorph: (seconds: MorphSeconds) => void
  // A morph's progress, as a store rather than a value: it changes every frame,
  // and a prop would mean App re-rendering the whole panel at that rate to carry
  // it down here. Subscribed to by the one button that draws it.
  morphStore: MorphStore
  onStopMorph: () => void
  // The rows of every control off stock, at the foot of the board menu. Handed
  // the menu's id, so a caption can close it.
  changes: (menu: string) => ReactNode
  // The library of saved presets, as a row of the board menu.
  saved: ReactNode
  // What just happened to a save. The board button answers for it, since ctrl+S
  // saves with the menu shut.
  saveFlash: ProfileFlash | null
  // The whole board back to stock.
  onReset: () => void
  // The look on its way out of the app, beside the other verbs about the look
  // as it stands.
  onShare: () => void
  // While a video records, a button beside the board menu stops it.
  recording: boolean
  onStopRecording: () => void
  canUndo: boolean
  onUndo: () => void
  canRedo: boolean
  onRedo: () => void
}) {
  // Undo and redo are both always drawn, so no press reflows the row under the
  // pointer.
  return (
    <div className={cx(styles.bar, styles.grow)}>
      <div className={styles.group}>
        <Rolls
          onSurprise={props.onSurprise}
          onMutate={props.onMutate}
          onRollMotion={props.onRollMotion}
          onSurpriseOne={props.onSurpriseOne}
          onSpike={props.onSpike}
          onCross={props.onCross}
          drifting={props.drifting}
          onToggleDrift={props.onToggleDrift}
          driftMode={props.driftMode}
          onPickDriftMode={props.onPickDriftMode}
          gated={props.gated}
          onToggleStab={props.onToggleStab}
        />
      </div>
      <div className={cx(styles.group, styles.history)}>
        <button
          className={cx(styles.btn, styles.undo)}
          onClick={() => props.onUndo()}
          disabled={!props.canUndo}
          title="undo (ctrl+z): step back through the boards you have been through. It arrives however morph says changes arrive, so at a long one the way back is a transition too"
        >
          undo
        </button>
        <button
          className={cx(styles.btn, styles.redo)}
          onClick={() => props.onRedo()}
          disabled={!props.canRedo}
          title="redo (ctrl+shift+z)"
        >
          redo
        </button>
        <BoardMenu
          changes={props.changes}
          saved={props.saved}
          saveFlash={props.saveFlash}
          onReset={props.onReset}
          onShare={props.onShare}
          recording={props.recording}
          onStopRecording={props.onStopRecording}
          morphSeconds={props.morphSeconds}
          onSetMorph={props.onSetMorph}
          morphStore={props.morphStore}
          onStopMorph={props.onStopMorph}
        />
      </div>
    </div>
  )
}

// Held, not clicked: press and the picture goes to stock, release and it comes
// back. It keeps its word while it is held, so nothing moves under the pointer.
export function CompareButton(props: {
  comparing: boolean
  onStart: () => void
  onEnd: () => void
}) {
  return (
    <button
      className={cx(styles.btn, props.comparing && styles.btnShown)}
      aria-pressed={props.comparing}
      onPointerDown={() => props.onStart()}
      onPointerUp={() => props.onEnd()}
      onPointerLeave={() => props.onEnd()}
      onKeyDown={e => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          props.onStart()
        }
      }}
      onKeyUp={e => {
        if (e.key === ' ' || e.key === 'Enter') props.onEnd()
      }}
      onBlur={() => props.comparing && props.onEnd()}
      title="hold to preview the clean signal, release to return (or hold C)"
    >
      compare
    </button>
  )
}

// The board button's name, with how the last save went. The mark and the colour
// say it on screen.
const BOARD_SAYS = {
  idle: 'board',
  saved: 'board, saved',
  failed: 'board, not saved',
  'needs-auth': 'board, sign in to save',
}

// Everything about the board that a session reaches for once in a while. The
// button carries what cannot wait for the menu to open: how far a morph has
// got, whether a save landed, and the way to stop a recording.
function BoardMenu(props: {
  changes: (menu: string) => ReactNode
  saved: ReactNode
  saveFlash: ProfileFlash | null
  onReset: () => void
  onShare: () => void
  recording: boolean
  onStopRecording: () => void
  morphSeconds: MorphSeconds
  onSetMorph: (seconds: MorphSeconds) => void
  morphStore: MorphStore
  onStopMorph: () => void
}) {
  const flash = props.saveFlash?.kind
  return (
    <div className={styles.pair} style={{ anchorName: BOARD_ANCHOR }}>
      {props.recording ? (
        <button
          className={cx(styles.btn, styles.stopRec, styles.pairLeft)}
          onClick={props.onStopRecording}
          title="stop recording and save the video (r)"
        >
          stop
        </button>
      ) : null}
      <Popover
        trigger={attrs => (
          <button
            {...attrs}
            className={cx(
              styles.btn,
              styles.board,
              props.recording && cx(styles.pairRight, styles.caret),
              flash === 'saved' && styles.btnOn,
              flash === 'needs-auth' && styles.boardWarn,
              flash === 'failed' && styles.boardFailed,
            )}
            aria-label={BOARD_SAYS[flash ?? 'idle']}
            title="share, save or reset this board, choose how changes arrive, and see every control it moves"
          >
            <MorphFill store={props.morphStore} />
            {props.recording ? null : (
              <span className={styles.flightLabel}>board</span>
            )}
            <span className={styles.boardMark} aria-hidden>
              {flash === 'saved' ? '✓' : flash === 'failed' ? '✕' : '▾'}
            </span>
          </button>
        )}
      >
        {id => (
          <>
            <MenuItem
              icon="↗"
              label="share"
              hint=""
              title="copy a link to this board, save a still or record a video"
              closes={id}
              onClick={props.onShare}
            />
            {props.saved}
            <MenuItem
              icon="↺"
              label="reset"
              hint=""
              title="put the whole board back to stock: every control, the modulation bay and the stab gate — the same as the “clean” preset. Your sources and where you are looking stay as they are, and ctrl+z undoes it"
              closes={id}
              onClick={props.onReset}
            />
            <MorphControl
              morphSeconds={props.morphSeconds}
              onSetMorph={props.onSetMorph}
              store={props.morphStore}
              onStop={props.onStopMorph}
            />
            {props.changes(id)}
          </>
        )}
      </Popover>
    </div>
  )
}

// Every way this row has of handing you a look you did not ask for, behind one
// button.
//
// They were six: three words joined into a segmented set — `random look`,
// `random nudge`, `random motion` — and three more behind a `⋯` because the row
// had no width for a fourth. That spelled the word `random` three times across
// 190px of a 332px row, and it put the two that a session reaches for least in
// the place nothing is ever found. Worse than the width: six labels read as six
// things to understand before you are allowed to press one, when the honest
// summary is that every one of them hands you a look and they differ only in
// how much of yours they keep.
//
// So: press it and get a look. The caret is where that is chosen, and choosing
// rolls at once rather than arming something to press after — the menu is a way
// of rolling. What you chose stays on the face, so going again on one you like
// is the same single press it was when each had its own button.
//
// Ordered by how much of your look survives, which is the one axis they vary
// on: a fresh look, a preset drawn whole, this look crossed with a fresh one, a
// nudge to every control, two controls thrown hard, and the bay re-cabled with
// every slider left where it stands.
type RollName = 'look' | 'preset' | 'cross' | 'nudge' | 'fault' | 'motion'

const ROLL_ORDER: RollName[] = [
  'look',
  'preset',
  'cross',
  'nudge',
  'fault',
  'motion',
]

interface Roll {
  label: string
  icon: string
  title: string
  run: (amount: MutateAmount) => void
}

function Rolls(props: {
  onSurprise: () => void
  onMutate: (amount: MutateAmount) => void
  onRollMotion: (amount: MutateAmount) => void
  onSurpriseOne: () => void
  onSpike: (amount: MutateAmount) => void
  onCross: () => void
  drifting: boolean
  onToggleDrift: () => void
  driftMode: DriftMode
  onPickDriftMode: (mode: DriftMode) => void
  gated: boolean
  onToggleStab: () => void
}) {
  const [held, setHeld] = useState<RollName>('look')
  // A record rather than a list the face searches, so the held name always
  // names a roll and there is no missing one to fall back from.
  const rolls: Record<RollName, Roll> = {
    look: {
      label: 'random stack',
      icon: '✳',
      title:
        'a combination you have not seen: a few random presets from different groups, stacked over stock — the preset chips light up to show what went in. This replaces the board you have; random nudge keeps it',
      run: () => props.onSurprise(),
    },
    preset: {
      label: 'random preset',
      icon: '◆',
      title:
        'one of the authored presets, whole and at full strength — no stacking and no jitter, so what you get is what somebody tuned. The chip lights up to say which',
      run: () => props.onSurpriseOne(),
    },
    cross: {
      label: 'random cross',
      icon: '⤫',
      title:
        'keep some circuits of this board — the tape, the tube, whichever way it falls — and let a fresh roll answer for the rest',
      run: () => props.onCross(),
    },
    nudge: {
      label: 'random nudge',
      icon: '≈',
      title:
        'keep this board and nudge every control randomly around where it sits, for a related variation (also happy accidents) — shift for a wilder roll, alt for a gentler one, ctrl (or cmd) for turbo, which throws most controls past anything a real set would do. A stage heading\u2019s own randomize nudges that stage alone',
      run: amount => props.onMutate(amount),
    },
    fault: {
      label: 'random fault',
      icon: '↯',
      title:
        'throw a couple of controls a long way and touch nothing else: one fault you can see, name and take back, on a board otherwise exactly as you left it',
      run: amount => props.onSpike(amount),
    },
    motion: {
      label: 'random motion',
      icon: '∿',
      title:
        'keep every slider where it is and re-cable what is moving them: a fresh patch of LFOs, drift and sample-and-hold onto controls this board is actually using. It replaces what is in the modulation bay, and undo puts it back — shift for more and deeper, alt for a single slow one, ctrl (or cmd) for turbo',
      run: amount => props.onRollMotion(amount),
    },
  }
  const face = rolls[held]
  const roll = (name: RollName, amount: MutateAmount) => {
    setHeld(name)
    rolls[name].run(amount)
  }
  return (
    <div className={styles.pair}>
      <button
        className={cx(
          styles.btn,
          styles.pairLeft,
          props.drifting ? styles.btnOn : styles.btnMain,
        )}
        onClick={e =>
          props.drifting
            ? props.onToggleDrift()
            : roll(held, mutateAmountFor(e))
        }
        title={props.drifting ? DRIFT_STOP : face.title}
      >
        {props.drifting ? DRIFT_MODES[props.driftMode].stop : face.label}
      </button>
      <Popover
        align="start"
        trigger={attrs => (
          <button
            {...attrs}
            className={cx(
              styles.btn,
              styles.btnMain,
              styles.pairRight,
              styles.caret,
            )}
            aria-label="pick a kind of roll"
            title="the other kinds of roll, which stay on the button once picked, and the ways to let the board play by itself"
          >
            ▾
          </button>
        )}
      >
        {id => (
          <>
            {ROLL_ORDER.map(name => (
              <MenuItem
                key={name}
                icon={rolls[name].icon}
                label={rolls[name].label}
                hint=""
                title={rolls[name].title}
                closes={id}
                onClick={() => roll(name, 'normal')}
              />
            ))}
            <div className={styles.menuHead}>plays by itself</div>
            {DRIFT_ORDER.map(mode => (
              <MenuItem
                key={mode}
                icon={DRIFT_MODES[mode].icon}
                label={DRIFT_MODE_WORDS[mode].label}
                hint=""
                title={DRIFT_MODES[mode].title}
                closes={id}
                onClick={() => props.onPickDriftMode(mode)}
              />
            ))}
            {/* A switch rather than a shape, so it never takes the face. */}
            <MenuItem
              icon="▮"
              label={props.gated ? 'stop the stab gate' : 'stab gate'}
              hint={props.gated ? `${STAB_ON_HZ}/s` : ''}
              title={
                props.gated
                  ? 'let the board run continuously again. The rate, the length and any board held at the far end stay as they are'
                  : `cut the whole board out and back in ${STAB_ON_HZ} times a second, so a clean picture carries your board stabbed through it. The bay's own rows dial the rate, the length, the beat it locks to and the board at the far end`
              }
              closes={id}
              onClick={props.onToggleStab}
            />
          </>
        )}
      </Popover>
    </div>
  )
}

// The shapes the board plays itself in (ui/drift.ts), in the rolls' menu because
// a drift is the gentlest roll on a timer. Picking one sets it going, and the
// button beside the caret stops it for as long as it runs.
//
// The three are one axis: how far the board is allowed to get from the look you
// set going. A wander never comes back, a cycle comes back to it every other
// leg, and a tour does the same and is somewhere new in between.
// The label itself comes from `drift.ts`, where the stage headings read it too;
// what is here is the word the switch wears while it runs, the glyph the menu
// shows, and the sentence that explains the shape.
const DRIFT_MODES: Record<
  DriftMode,
  { stop: string; icon: string; title: string }
> = {
  wander: {
    stop: 'stop drifting',
    icon: '↝',
    title: `let the board wander with nobody at the keyboard: every ${DRIFT_SECONDS} seconds it nudges itself somewhere near where it stands and travels most of the way there, so the picture never cuts. It stays around the board you set drifting rather than wandering off`,
  },
  cycle: {
    stop: 'stop cycling',
    icon: '⇄',
    title: `travel out to one board and back, over and over: the board sets off every ${DRIFT_SECONDS} seconds and morphs most of the way there, so every other leg lands exactly on the board you set going. The far end is a nudge to that board, rolled once when you press this`,
  },
  tour: {
    stop: 'stop touring',
    icon: '↻',
    title: `the same round trip with a fresh far end every time: out to a board you have not seen, home to yours exactly, then out again somewhere else. Your board comes back every other leg however long it runs, so this is the one mode you can leave on all night and still find what you started with`,
  },
}

const DRIFT_ORDER: DriftMode[] = ['wander', 'cycle', 'tour']

// What all three say on the way out. One line for the set rather than one each:
// the promise is the same whichever was running — the board keeps the look it
// has got to, and the step behind it is the one you set going.
const DRIFT_STOP =
  'stop here and keep the board wherever it has got to. One ctrl+z then puts back the board you set going — none of the legs between is in the walk (d)'

// How far a morph has got, swept across the board button. A long morph is
// otherwise indistinguishable from an app that ignored you: at 30s the first
// second of an undo moves almost nothing.
//
// Progress moves every frame, so only the two components that draw it subscribe.
// Held in App it would re-render the whole panel at the frame rate.
function MorphFill(props: { store: MorphStore }) {
  const progress = useSyncExternalStore(props.store.subscribe, props.store.get)
  return progress === null ? null : (
    <span
      className={styles.flightFill}
      style={{ transform: `scaleX(${progress})` }}
    />
  )
}

const MORPH_OPTIONS = MORPH_SECONDS.map(s => MORPH_LABELS[s])

// How long a board takes to arrive, and while one travels, the way to stop it
// half way and keep what is there. The durations stay in the cell while the stop
// button covers them, so the menu keeps its size.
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
      title="how long presets, rolls and undo take to arrive. Rolling again on the way carries on from wherever the board has got to"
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
          <button
            className={cx(styles.btn, styles.flight)}
            onClick={() => props.onStop()}
            title="stop here and keep the half-way board. Grabbing any slider does the same"
          >
            stop here
          </button>
        ) : null}
      </span>
    </div>
  )
}
