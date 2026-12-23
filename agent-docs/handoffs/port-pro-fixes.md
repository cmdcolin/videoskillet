# Handoff: port the `pro-fixes` branch onto main

Written 2026-12-23. The port has not started. Delete this file and the branch
when it is done.

## Why

The owner wants videoskillet to connect to production-grade workflows. The
branch holds 29 commits from 2026-11-15 that make live sets and recordings
steadier, and none of them reached main. It is about 690 commits behind, so port
it by cherry-pick in batches. The owner was offered this order and had not yet
answered when this was written.

The branch's own note says what each fix does, what nobody checked in a browser,
and what to build next:
`git show pro-fixes:docs/handoffs/2026-11-15-a-set-and-an-edit-and-what-is-left.md`.

## Order

Each commit was test-merged alone onto main at `125e700e`. "Clean" means no text
conflict. No tests were run on any of them, and a clean commit may still depend
on an earlier one.

1. **The roll bug.** `2656806b` conflicts in `sync.wgsl`, where main has since
   gained `earlyTrigger` (`1f00d69a`). Main divides by
   `vFreqHz - audioRoll * hit` in `src/core/gpu/uniforms.ts`. At exactly zero
   the roll rate is infinite and the sync servo keeps NaN until a reload. This
   was found by reading and has not been reproduced on main.
2. **The clean ones.** `4ae252b2` undo in text boxes, `fc850f33` MIDI clock
   tempo, `a59d8894` auto-take faders, `a447bda9` strobe and stab across a tempo
   change, `2798ff7a` CLI rates, `752aeffc` letterboxed takes, `809759e8` CLI
   pixels and colour tags, `14f6c77d` phone clips, `0aff5bfa` Sigma swing,
   `675de363` frame gate storage, `2b6cdb47` saved looks offline.
3. **Tempo and clock.** `d4bb4e0e`, `79f78356`, `6fc682a0`, `0a56f800`. The
   conflicts are in `pipeline.ts`, `modstate.ts`, `pulsegate.ts` and `midi.ts`.
   `a447bda9` belongs with these if it does not stand alone.
4. **Recording.** `85d1d1fa` keeps the part of a take before an encoder failure,
   and `673feeac` clears old takes. Compare both with main first: it now falls
   back to a lesser encoder setting mid-take (`7fd4bdec`).
5. **Panel fixes.** `22960bb5`, `50594a76`, `0593fcb4`, `76cdf1c6`, `de2a5692`.
6. **New gestures.** `932918a3` tap tempo, cut and blackout, `e5716b39`,
   `267850bf`, `ecc69285`, `dd413d36`, then the review follow-ups in `6c209017`.
   These conflict most, chiefly in `app.tsx`.

Skip `9c9e5fd3` (its post is gone from main) and `5c7ed657` (the note above).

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
