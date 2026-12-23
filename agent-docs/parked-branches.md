# Parked branches

Triaged 2026-12-23 against main at `fdb6977c`. Each branch below holds commits
that main does not have. Nothing has been deleted. Remove an entry when its
branch lands or goes, and this file with the last one.

## Worth landing

- **`pro-fixes`** (2026-11-15, 29 commits, 688 behind, about 16 files conflict).
  Fixes for live sets and recording: a steadier MIDI clock tempo, beat-locked
  rates on the wall clock, whole-look rundown rows, a take that survives an
  encoder failure, a blackout and tap tempo on keys and pads, saved looks
  offline and as a file. Port it in batches, since main has changed the recorder
  since. Its handoff lists what to check in a browser and what to build next:
  `git show pro-fixes:docs/handoffs/2026-11-15-a-set-and-an-edit-and-what-is-left.md`.
  - Take `2656806b` first. Main still divides by `vFreqHz - audioRoll * hit`
    (`src/core/gpu/uniforms.ts`). When that reaches zero, the infinite roll rate
    leaves NaN in the sync servo's phase until a reload.
- **`burst-clap`** (2026-12-21, one commit). Burst plays the feedback loops and
  changes scene every two bars, with no flashes. Main has reworked Burst since,
  so compare the two before porting.

## On hold

- **`newsletter`** (2026-11-11). A signup with double opt-in, built and not
  deployed. The owner said "no newsletter yet" on 2026-12-23, so keep the branch
  and leave it alone until they bring it up. Handoff:
  `git show newsletter:agent-docs/handoffs/newsletter.md`.

## Needs a check on a phone

- **`fix-take-align`** (2026-11-25, unfinished). Crops a phone's take to
  multiples of 16, because an Adreno phone's encoder failed at 408x544. Main
  steps down through lesser encoder settings instead. Drop the branch if a take
  on such a phone works on main.

## Ideas kept on a branch

- **`agent-eval`**: see `docs/IDEAS.md` › Agent interface.
- **`parked/dark-effects`**: cited by ADR 0016.

## Superseded

- **`resume-new-session`**: landed 2026-12-23, in bender as well.
- **`cam-design`** (2026-11-29, one commit): a restyle of the `/cam/` controls
  into five shared parts, with sliders drawn as bars that fill. The stylesheet
  has changed 28 times since and the owner does not remember it. Drop it.
- **`scramble-vslip`**: landed as `1f00d69a`.
- **`scramble-handoff`**: the frame slip it asks for is `1f00d69a`, and its
  other open item is in `docs/IDEAS.md` › Scrambler follow-ons.
- **`render-b`**: `scripts/render` has `--b`.
- **`spike-shell`** and **`desktop-rust-outputs`**: spikes for the shell now in
  `scripts/desktop`.
