import { DECK_STAGE, MOD_STAGE } from './controls'
import { DRIFT_SECONDS } from './drift'
import { openGuide } from './links'
import { STAB_ON_HZ } from './modSlots'

import type { PaletteAction } from './CommandPalette'
import type { DriftMode } from './drift'
import type { MutateAmount } from './mutate'
import type { AnySlotView } from './slotView'

// Everything ⌘K can run that is not a preset or a control — those two the
// palette indexes for itself off the static tables, and this is the list of
// verbs nothing else can enumerate.
//
// Its own module because it is a list, not a component: a hundred and eighty
// lines of names and blurbs that App was carrying between its hooks and its
// markup, and every one of them is one call into something App already holds.
// What is left at the call site is which handler each row is wired to, which is
// the only part App is the authority on.
//
// Hold-to-compare is deliberately absent: it is a gesture, not a command.

// The cue verbs for one slot. Both are already on the row under that slot's seek
// bar and both have a key, and they are in the palette as well for the reason
// the Commons verbs in the same list are: that row lives inside a section which
// starts folded, and these are pressed while looking at the picture rather than
// at the panel.
//
// The name tracks the state, the way the star's does. A press means something
// different depending on what is marked, and a row that read "cue" while the
// next press would close a loop would be lying about what it does.
//
// One argument, and it is the slot: the tag, the duration, the cue and both
// verbs all come out of it together. Handed over as five loose values — which is
// what this took before ui/slotView.ts existed — it was possible to label B's
// row with A's tag, or to wire the tag and the cue to one slot and `run` to the
// other, and nothing but reading would have caught it.
const cueVerbs = (slot: AnySlotView): PaletteAction[] => {
  const { tag, cue } = slot
  const noClip = slot.duration === 0
  const cueArmed = cue?.out === null
  return [
    {
      name: cueArmed
        ? `close the loop on source ${tag}`
        : cue !== null
          ? `re-cue source ${tag}`
          : `cue source ${tag}`,
      blurb: noClip
        ? `nothing with a timeline on source ${tag} — a clip or a file first`
        : cueArmed
          ? 'the stretch since the cue starts repeating at once'
          : cue !== null
            ? 'drop this loop and mark a fresh cue at the playhead'
            : 'mark the playhead — press again to loop from there',
      run: slot.tapCue,
    },
    {
      name: `back to the cue on source ${tag}`,
      blurb:
        cue === null
          ? `nothing cued on source ${tag} yet`
          : 'jump back and keep playing — stab it in time for a stutter',
      run: slot.retrigger,
    },
  ]
}

export function paletteActions(o: {
  // The three whole-board rolls, the way back to stock, and the walk back
  // through them.
  onSurprise: () => void
  onMutate: (amount: MutateAmount) => void
  onRollMotion: (amount: MutateAmount) => void
  // The three behind the row's `more…`, each a different shape of random rather
  // than a different amount of the three above. They belong in this list more
  // than most: a menu inside a segmented button is the least discoverable thing
  // in the panel, and these are verbs somebody will look for by typing what
  // they want to happen.
  onSurpriseOne: () => void
  onSpike: (amount: MutateAmount) => void
  onCross: () => void
  // The nudge on a timer, and which way pressing it goes. The state is here
  // rather than left to the row's own wording because a palette row is read
  // before it is run: "drift" on a board that is already drifting would be a
  // command whose effect is the opposite of its name.
  drifting: boolean
  onToggleDrift: () => void
  // The two round trips. They set the board going rather than toggling, since
  // the mode is what they choose: asked for while a wander is running, the walk
  // re-tethers it (`makeDrift.add`), and a second ask does nothing.
  onPickDriftMode: (mode: DriftMode) => void
  // The stab gate, which is a switch for the same reason the drift is: a row
  // read before it is run cannot be named for the state it is in.
  gated: boolean
  onToggleStab: () => void
  onReset: () => void
  onUndo: () => void
  onRedo: () => void
  // Both decks, for the cue verbs above — as a list, so the pair cannot be
  // written out twice and get one of the four names crossed over.
  slots: readonly AnySlotView[]
  // Three settings applied at once, which is a command and not a surface. Its
  // parts each went to the thing they belong to — the rate to each deck's own
  // transport, the tail to the audio picker — and a row that only sets all three
  // at their preset values is exactly what the palette is for. It arrives
  // assembled because it reaches across two hooks: the engine cannot move the
  // audio picker's state.
  onVaporwave: () => void
  // The random archives, which need two verbs from the keys rather than from the
  // sidebar: both are in the caption row already, and that row is inside a
  // section that starts folded and is 141px of the panel when it is not — which
  // is exactly the wrong place for the one control in this app you press
  // repeatedly while looking at the picture rather than at the panel.
  roll: {
    can: boolean
    // What is on screen out of a pool, already captioned — null when nothing
    // rolled is up. Neither row is gated on it: a row that vanishes is a row
    // nobody learns is there, and the blurb is what says what it would do.
    up: string | null
    kept: boolean
    again: () => void
    keep: () => void
  }
  // Keeping the board under a name. The one way in that needs no name typed: it
  // takes the same suggestion the save box offers as a placeholder. A palette row
  // cannot prompt for text, and refusing to save from here over that would be the
  // wrong half of the feature to withhold — the row is for hands already on the
  // keys, and a look saved as "vhs 3" is one × in the menu away from gone if that
  // was not the name you wanted.
  save: { can: boolean; as: string; run: () => void }
  onCopyLink: () => void
  onBoardText: () => void
  onAllSettings: () => void
  onRecord: () => void
  onStill: () => void
  // Where the picture and the panel are.
  // Absent where the browser has no element fullscreen.
  onFullscreen?: () => void
  onSidebar: () => void
  onBench: () => void
  onDiagrams: () => void
  onPopout: () => void
  // The doors. `onShowMoving` is the one entry that can see a routing: the
  // palette indexes controls by their static definition, so it can no more see
  // one than the text filter could, and it hands the question over.
  onFilter: (text: string) => void
  onShowMoving: () => void
  onOpenStage: (name: string) => void
  onAdvanced: () => void
  onMidi: () => void
  onAbout: () => void
}): PaletteAction[] {
  // A jump into a free box clears the filter first, or it can open a stage that
  // is not being drawn. The deck is off the map under every query (it declares
  // no keywords — see `freeMatches`), and the bay is off it under most: it
  // answers to its own words and not to the one you happen to have typed. Either
  // way the box has to be back on the map before a jump lands on it.
  const jump = (name: string) => () => {
    o.onFilter('')
    o.onOpenStage(name)
  }
  return [
    // Named as the look bar names them, with the words they used to carry kept
    // in the blurbs: the palette matches on both, so anyone who learnt
    // "surprise" or "mutate" still types it and still lands on the right row.
    {
      name: 'randomize',
      blurb: 'a surprise — stack a few random presets',
      run: o.onSurprise,
    },
    {
      name: 'random preset',
      blurb:
        'one of the authored presets whole, at full strength — nothing stacked on it and nothing jittered',
      run: o.onSurpriseOne,
    },
    {
      name: 'random nudge',
      blurb: 'mutate: jitter every control around the current patch',
      run: () => o.onMutate('normal'),
    },
    {
      name: 'random nudge, gentle',
      blurb:
        'a small mutation, for creeping around a patch that is nearly right',
      run: () => o.onMutate('gentle'),
    },
    {
      name: 'random nudge, wild',
      blurb: 'a big mutation, for getting out of a corner',
      run: () => o.onMutate('wild'),
    },
    // The heavy one. It has always been on the button under ctrl (or cmd), and
    // nothing said so anywhere you could read without hovering — a wreck you can
    // only reach by holding a key you were never told about may as well not
    // ship. Named for what it does rather than for its amount: nobody searches
    // the palette for "turbo".
    {
      name: 'randomize everything, hard',
      blurb:
        'turbo: throw most controls past anything a real set would do — the full wreck',
      run: () => o.onMutate('turbo'),
    },
    // The sparse roll, next to the dense one it is the opposite of. Its blurb
    // carries "accident" and "glitch" because that is what somebody types when
    // they want this rather than the nudge: a change big enough to see and
    // narrow enough to point at.
    {
      name: 'random fault',
      blurb:
        'throw a couple of controls a long way and leave everything else alone — one accident, one glitch, on the patch you have',
      run: () => o.onSpike('normal'),
    },
    {
      name: 'random fault, gentle',
      blurb: 'one control thrown, and nothing else moved at all',
      run: () => o.onSpike('gentle'),
    },
    {
      name: 'random fault, wild',
      blurb: 'four controls thrown at once — several faults meeting',
      run: () => o.onSpike('wild'),
    },
    {
      name: 'random cross',
      blurb:
        'keep some circuits of this patch — the tape, the tube, the sync, whichever way it falls — and let a fresh roll answer for the rest',
      run: o.onCross,
    },
    // The motion roll, and the one row in this trio whose blurb has to say what
    // it *doesn't* touch: "random" next to a look everybody has just spent ten
    // minutes dialing in reads as a threat, and this one takes nothing away.
    {
      name: 'random motion',
      blurb:
        'keep every slider and re-cable what moves them — a fresh set of LFOs and drift cabled onto controls this patch is using',
      run: () => o.onRollMotion('normal'),
    },
    {
      name: 'random motion, gentle',
      blurb: 'one slow wobble on one control, and nothing else moving',
      run: () => o.onRollMotion('gentle'),
    },
    {
      name: 'random motion, wild',
      blurb: 'three routings, faster and deeper — the patch visibly hunting',
      run: () => o.onRollMotion('wild'),
    },
    // The only row in this list that is a switch. It sits at the foot of the
    // rolls because that is what it is one of — the gentlest nudge, fired by
    // nobody — and the words a session types looking for it are about being
    // left alone rather than about randomness.
    {
      name: o.drifting ? 'stop drifting' : 'drift',
      blurb: o.drifting
        ? 'stop the wander and keep the patch wherever it has got to'
        : `let the patch wander on its own, unattended: a gentle nudge every ${DRIFT_SECONDS} seconds, travelling most of the way there so nothing cuts`,
      run: o.onToggleDrift,
    },
    // The two round trips, named the way this list names every other variant of
    // a verb — `random nudge, gentle` and its siblings — so typing "drift"
    // reaches all three shapes rather than only the one that wanders.
    {
      name: 'drift, cycle',
      blurb:
        'travel out to one patch and back, over and over: every other leg is exactly the patch you set going',
      run: () => o.onPickDriftMode('cycle'),
    },
    {
      name: 'drift, tour',
      blurb:
        'the same round trip, somewhere new every time: out, home, and out again to a patch you have not seen',
      run: () => o.onPickDriftMode('tour'),
    },
    // The gate, as a switch. It sits with the drifts because it is the same
    // gesture at a different timescale — the board leaving and coming back — and
    // because until this row it was the one thing in the app you could only
    // reach by opening the bay. Its rows are still where they were; this turns
    // it on so there is something to go and dial.
    {
      name: o.gated ? 'stop the stab gate' : 'stab gate',
      blurb: o.gated
        ? 'let the patch run continuously again. The rate, the length and any patch you held at the far end stay as they were'
        : `cut the whole patch out and back in ${STAB_ON_HZ} times a second: a clean picture with your patch stabbed into it, on the beat if you lock it. The bay's own rows dial the rate, the length and the patch at the far end`,
      run: o.onToggleStab,
    },
    {
      name: 'vaporwave',
      blurb: 'slow both clips, dial in the tail, and let their sound drive it',
      run: o.onVaporwave,
    },
    {
      name: 'roll another file',
      blurb: !o.roll.can
        ? 'put one of the random archives on a source first'
        : o.roll.up === null
          ? 'another out of the same archive'
          : `another out of the same archive — ${o.roll.up} is up now`,
      run: o.roll.again,
    },
    {
      name: o.roll.kept ? 'unkeep this file' : 'keep this file',
      blurb:
        o.roll.up === null
          ? 'keeps the rolled file that is on screen — nothing is up now'
          : o.roll.kept
            ? 'take it off your clip shelf'
            : 'keep it on your clip shelf: the next roll replaces the picture, the shelf keeps it',
      run: o.roll.keep,
    },
    ...o.slots.flatMap(cueVerbs),
    // The palette already indexes the "clean" preset, and that is the row this
    // one does not duplicate: nobody searches for the chip's name when the board
    // is a wreck, they type what they want to happen. Same verb, the words a
    // hand reaches for.
    {
      name: 'reset',
      blurb:
        'the whole patch back to stock — every control, the modulation bay and the stab gate, undoable',
      run: o.onReset,
    },
    {
      name: 'undo',
      blurb: 'step back through the patches you have been through',
      run: o.onUndo,
    },
    {
      name: 'redo',
      blurb: 'step forward again after an undo',
      run: o.onRedo,
    },
    {
      name: 'all settings',
      blurb:
        'every control in every stage on one page, in signal order, with nothing folded — or only the ones off stock',
      run: o.onAllSettings,
    },
    {
      name: 'show what is moving',
      blurb: 'narrow the panel down to the controls the bay is driving',
      run: o.onShowMoving,
    },
    {
      name: 'share this patch',
      blurb:
        'a short link to send, and the readable one the address bar carries',
      run: o.onCopyLink,
    },
    // The one row in this list written for a reader rather than for a hand. The
    // palette answers "what is this control set to" one query at a time and the
    // address bar answers it in wire keys with no units; this is the whole board
    // at once, in words, for whoever is driving the app from outside it and
    // cannot see the picture.
    {
      name: 'patch as text',
      blurb:
        'read the whole patch back: the preset, both decks, every control off stock with its reading, what the bay is driving, and the link. Paste a link or a patch into the box under it to apply one',
      run: o.onBoardText,
    },
    {
      name: 'save this patch',
      blurb: o.save.can
        ? `keep the patch as “${o.save.as}” under saved`
        : 'sign in first — saved presets live on your account',
      run: o.save.run,
    },
    {
      name: 'record clip',
      blurb: 'start or stop recording the stage',
      run: o.onRecord,
    },
    {
      name: 'save still',
      blurb: 'download the current frame as a png',
      run: o.onStill,
    },
    ...(o.onFullscreen
      ? [
          {
            name: 'fullscreen',
            blurb: 'give the picture the whole screen',
            run: o.onFullscreen,
          },
        ]
      : []),
    {
      name: 'toggle sidebar',
      blurb: 'hide or show the controls beside the picture',
      run: o.onSidebar,
    },
    {
      name: 'wide bench',
      blurb: 'spread the controls over two columns',
      run: o.onBench,
    },
    {
      name: 'toggle signal diagrams',
      blurb:
        'draw each group as a schematic above its sliders, or as sliders alone',
      run: o.onDiagrams,
    },
    {
      name: 'pop out controls',
      blurb: 'move this panel into its own window',
      run: o.onPopout,
    },
    // The one part of the app the palette cannot otherwise reach. It indexes
    // GROUPS, and nothing in the bay is in GROUPS: a routing describes a slot
    // rather than a knob on the rig, and the stab gate is deliberately not a
    // control (see modSlots.ts for why making it one would put a slider for the
    // whole board inside one stage of it). So the panel's most visible single
    // effect — the entire board cut against a second look on the beat — answered
    // to no search at all. This entry is where it is findable from.
    //
    // Which puts the whole burden on the blurb, since `score` has only the name
    // and this string to match against. So it carries the words somebody types
    // rather than the words the panel uses: **strobe** above all, because that is
    // what most people call this and the app spends the name on two other things
    // (the beam's blanking strobe, the mixer loop's strobe hold). The filter box
    // answers the same query through MOD_KEYWORDS, and the two lists are meant to
    // agree — a word worth adding to one is worth adding to the other.
    {
      name: 'modulation bay',
      blurb:
        'the stab gate that strobes the whole patch in and out on the beat — against stock, or against a patch you hold there, which flips between the two — plus the tempo every ♩ locks to, and every LFO, drift and envelope you have patched',
      run: jump(MOD_STAGE),
    },
    // The deck is reachable by search only in the same roundabout way: every row
    // it draws is a real control row, so a query finds each of them — in the
    // four separate stages that own them, which is the arrangement the deck
    // exists to offer an alternative to. Nothing answers to "deck" itself.
    {
      name: 'deck',
      blurb:
        'the transition lever and its wipe patterns, the inset, both tape transports, tracking and the hold — the controls a hand moves during a take, gathered under one',
      run: jump(DECK_STAGE),
    },
    {
      name: 'midi',
      blurb:
        'connect a controller, auto-map or learn its knobs, put gestures on pads, and see what is bound',
      run: o.onMidi,
    },
    {
      name: 'advanced settings',
      blurb:
        'render scale, frame lock, the signal tap and what a reload restores',
      run: o.onAdvanced,
    },
    {
      name: 'user guide',
      blurb:
        'the docs, in a new tab: help, sources, feedback, modulation, saving, scopes, and every control',
      run: () => openGuide(),
    },
    {
      name: 'about',
      blurb: 'what this is, the user guide, the source, and the version',
      run: o.onAbout,
    },
  ]
}
