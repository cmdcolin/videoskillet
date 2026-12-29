# Handoff: port the `pro-fixes` branch onto main

Written 2026-12-23, updated 2026-12-29 after three reviews and the first batch.
Delete this file and the branch when the port is done.

## Why

The owner wants videoskillet to connect to production-grade workflows. The
branch holds 29 commits from 2026-11-15 that make live sets and recordings
steadier, and none of them reached main. It is about 690 commits behind, so port
it by cherry-pick in batches. The owner was offered this order and had not yet
answered when this was written.

The branch's own note says what each fix does, what nobody checked in a browser,
and what to build next:
`git show pro-fixes:docs/handoffs/2026-11-15-a-set-and-an-edit-and-what-is-left.md`.

## Landed on 2026-12-29

`2656806b` (with an 11 Hz floor), `4ae252b2`, `a59d8894`, `752aeffc`,
`14f6c77d`, `2798ff7a`, `0593fcb4` (over the picture only), `2b6cdb47` (with a
six-second limit), the cut-order part of `6fc682a0`, and the auto-take stop from
`6c209017`.

Not tried yet: a real HEVC or portrait phone clip, a resize during a recording,
an offline reload while signed in, and a MIDI knob during an auto-take.

## Left to port

1. **Small ones.** `0aff5bfa` Sigma swing, `de2a5692` panel updates while
   animation frames stall, `675de363` frame gate storage, `809759e8` CLI pixels
   and colour tags.
2. **MIDI clock.** `fc850f33` with `0a56f800` and the `midi.ts` and `useMidi.ts`
   parts of `6c209017`. Also clear the tempo window after a gap of about 250 ms,
   or a pause in the clock reads as a slower tempo.
3. **Strobe timing.** `a447bda9` only together with the grid part of `6fc682a0`:
   alone it restarts the strobe on every stab. Together they change _strobe
   bloom_ slightly.
4. **Tempo locks.** `79f78356` with the locks-in-links part of `76cdf1c6`.
5. **Wall-clock rates.** `d4bb4e0e` as written changes how fast moving presets
   run on any screen that is not 60 Hz. Limit it to tempo-locked slots.
6. **Recording.** `85d1d1fa` for live takes only, handling a failure in the last
   flush. `673feeac` can delete a take the camera page still holds unsaved: have
   the page that owns a take release it, and sweep only released ones.
7. **Undo steps.** `22960bb5` with the `commitHand` line of `76cdf1c6`. A slider
   grabbed during an auto-take must still record a step.
8. **Tap tempo, cut and blackout.** `932918a3` with the held-key and pad release
   fixes in `6c209017`.

Dropped: `50594a76` (the rundown is gone), `267850bf`, `ecc69285`, `dd413d36`,
`9c9e5fd3`, `5c7ed657`. `e5716b39` is probably not needed, since undo nearly
covers it.

## While porting

- Work in a worktree branch and fast-forward main after each batch. Other
  sessions share the checkout and land on main.
- Run typecheck, lint, `format:check` and the full tests for each batch. Run
  `pnpm sync:check` when a `CROSS_REPO_SYNC` region changes.
- User-facing copy now says "preset" where the branch says "look".
- Try the live and recording changes in Firefox Nightly. The branch's note has
  the list.

## The desktop app

It is the other half of the production goal: `scripts/desktop`, unreleased. Its
README covers what works and what a release needs. NDI output needs `NDI_LIB`
pointed at the owner's copy of the SDK, under `~/.local/share/ndi-sdk`. The
library loads from there, but the app has not been run against that path.
