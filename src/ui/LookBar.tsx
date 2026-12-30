import { useSyncExternalStore } from 'react'

import { cx } from './cx'
import { DRIFT_MODE_WORDS, DRIFT_SECONDS } from './drift'
import { ShuffleIcon } from './icons'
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

// What the randomize button's own list hangs off: the pair rather than the
// caret, so the list lines its left edge up with the button's and stays inside
// the panel.
const ROLL_ANCHOR = '--roll-menu'

// The verbs that act on the whole board, in the panel's top row: roll a new one,
// and walk back and forth. Anything
// done once in a while (share, save, reset, how changes arrive, the list of what
// moved) is in the board menu at the end of the row.
export function LookBar(props: {
  onSurprise: () => void
  // The rolls behind the randomize button's caret. The face rolls a whole
  // board, which is the one a session presses by reflex; each of these is a
  // different *shape* of random rather than a different amount of that one —
  // see the menu at the foot of this file for what each is for — and they are
  // one press away because the row has no width for six words.
  onMutate: (amount: MutateAmount) => void
  // The roll that leaves every resting value alone: it re-cables the modulation
  // bay. It is in this list rather than in the bay's own stage — a box on the
  // map, shut until you press it — because it is the same gesture as the rolls
  // beside it and gets pressed the same way, repeatedly, while looking at the
  // picture.
  onRollMotion: (amount: MutateAmount) => void
  onSurpriseOne: () => void
  onSpike: (amount: MutateAmount) => void
  onCross: () => void
  // The nudge with nobody pressing it (ui/drift.ts). In the same list as the
  // rolls, under a heading of its own, because it is not another roll: each
  // roll answers one press, and this is a mode the board stays in until you say
  // otherwise. The face of the button says which of its two states it is in in
  // words for the same reason — a switch whose only tell is a lit border is one
  // you have to press to find out about.
  drifting: boolean
  onToggleDrift: () => void
  // Which of the three shapes the switch sets going, and the rows that pick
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
    <div className={cx(styles.bar, styles.columns)}>
      <div className={styles.group}>
        <RandomizeButton
          onSurprise={props.onSurprise}
          drifting={props.drifting}
          onToggleDrift={props.onToggleDrift}
          driftMode={props.driftMode}
          rolls={
            <RollRows
              onMutate={props.onMutate}
              onRollMotion={props.onRollMotion}
              onSurpriseOne={props.onSurpriseOne}
              onSpike={props.onSpike}
              onCross={props.onCross}
              driftMode={props.driftMode}
              onPickDriftMode={props.onPickDriftMode}
              gated={props.gated}
              onToggleStab={props.onToggleStab}
            />
          }
        />
      </div>
      <div className={cx(styles.group, styles.walk)}>
        <button
          className={styles.btn}
          onClick={() => props.onUndo()}
          disabled={!props.canUndo}
          title="undo (ctrl+z): step back through the boards you have been through. It arrives however morph says changes arrive, so at a long one the way back is a transition too"
        >
          undo
        </button>
        <button
          className={styles.btn}
          onClick={() => props.onRedo()}
          disabled={!props.canRedo}
          title="redo (ctrl+shift+z)"
        >
          redo
        </button>
      </div>
      <div className={cx(styles.group, styles.history)}>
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

// The one-press randomizer, and beside it the caret that holds every other way
// of rolling. Press the face for a few presets from different groups stacked
// over stock; open the caret for the rolls that keep more of what you have, and
// for the ways to let the board go on rolling by itself.
//
// The face and the caret are one button split in two rather than two buttons:
// the caret is the same verb at a different strength, and the row has width for
// one word here. While the board plays itself the face is the button that stops
// it, and the caret still opens, so the mode can be changed without stopping
// first.
function RandomizeButton(props: {
  onSurprise: () => void
  drifting: boolean
  onToggleDrift: () => void
  driftMode: DriftMode
  rolls: ReactNode
}) {
  return (
    <div className={styles.pair} style={{ anchorName: ROLL_ANCHOR }}>
      {props.drifting ? (
        <button
          className={cx(styles.btn, styles.btnOn, styles.pairLeft)}
          onClick={() => props.onToggleDrift()}
          title={DRIFT_STOP}
        >
          {DRIFT_MODES[props.driftMode].stop}
        </button>
      ) : (
        <button
          className={cx(styles.btn, styles.pairLeft)}
          onClick={() => props.onSurprise()}
          title="a board you have not seen: a few random presets from different groups, mixed together. The preset buttons light up to show what went in, and undo brings back what you had. The caret beside it has gentler rolls, and the ways to let the board play by itself"
        >
          <ShuffleIcon />
          randomize
        </button>
      )}
      {props.rolls}
    </div>
  )
}

// The other ways of rolling, ordered by how much of your board survives: a
// preset drawn whole, this board crossed with a fresh one, a nudge to every
// control, two controls thrown hard, and the bay re-cabled with every slider left
// where it stands. Then the ways the board plays by itself.
//
// A roll leaves the list open, so the same one can be pressed again while the
// picture changes behind it. Picking a shape to play in closes the list, since
// what it does next is on the picture and on the button behind the list.
function RollRows(props: {
  onMutate: (amount: MutateAmount) => void
  onRollMotion: (amount: MutateAmount) => void
  onSurpriseOne: () => void
  onSpike: (amount: MutateAmount) => void
  onCross: () => void
  driftMode: DriftMode
  onPickDriftMode: (mode: DriftMode) => void
  gated: boolean
  onToggleStab: () => void
}) {
  return (
    <Popover
      anchor={ROLL_ANCHOR}
      align="start"
      trigger={attrs => (
        <button
          {...attrs}
          className={cx(styles.btn, styles.pairRight, styles.caret)}
          aria-label="more ways to randomize"
          title="more ways to randomize: gentler and stranger rolls, and the ways to let the board play by itself"
        >
          ▾
        </button>
      )}
    >
      {id => (
        <>
          <MenuItem
            icon="◆"
            label="random preset"
            hint=""
            title="one of the authored presets, whole and at full strength — no stacking and no jitter, so what you get is what somebody tuned"
            onClick={() => props.onSurpriseOne()}
          />
          <MenuItem
            icon="⤫"
            label="random cross"
            hint=""
            title="keep some circuits of this board — the tape, the tube, whichever way it falls — and let a fresh roll answer for the rest"
            onClick={() => props.onCross()}
          />
          <MenuItem
            icon="≈"
            label="random nudge"
            hint=""
            title="keep this board and nudge every control randomly around where it sits, for a related variation (also happy accidents) — shift for a wilder roll, alt for a gentler one, ctrl (or cmd) for turbo, which throws most controls past anything a real set would do. A stage heading’s own randomize nudges that stage alone"
            onClick={e => props.onMutate(mutateAmountFor(e))}
          />
          <MenuItem
            icon="↯"
            label="random fault"
            hint=""
            title="throw a couple of controls a long way and touch nothing else: one fault you can see, name and take back, on a board otherwise exactly as you left it"
            onClick={e => props.onSpike(mutateAmountFor(e))}
          />
          <MenuItem
            icon="∿"
            label="random motion"
            hint=""
            title="keep every slider where it is and re-cable what is moving them: a fresh patch of LFOs, drift and sample-and-hold onto controls this board is actually using. It replaces what is in the modulation bay, and undo puts it back — shift for more and deeper, alt for a single slow one, ctrl (or cmd) for turbo"
            onClick={e => props.onRollMotion(mutateAmountFor(e))}
          />
          <div className={styles.menuHead}>plays by itself</div>
          {DRIFT_ORDER.map(mode => (
            <MenuItem
              key={mode}
              icon={DRIFT_MODES[mode].icon}
              label={DRIFT_MODE_WORDS[mode].label}
              // The shape the keyboard's own `d` sets going, marked where it
              // tells you both which one that is and that the key exists.
              hint={mode === props.driftMode ? 'd' : ''}
              title={DRIFT_MODES[mode].title}
              closes={id}
              onClick={() => props.onPickDriftMode(mode)}
            />
          ))}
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
  )
}

// The shapes the board plays itself in (ui/drift.ts), listed with the rolls
// because a drift is the gentlest roll on a timer. Picking one sets it going, and
// the randomize button stops it for as long as it runs.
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
