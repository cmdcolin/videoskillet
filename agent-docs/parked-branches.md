# Parked branches

Triaged 2026-12-23 against main at `fdb6977c`. Each branch below holds commits
that main does not have. Remove an entry when its branch lands or goes, and this
file with the last one.

## Worth landing

- **`pro-fixes`** (2026-11-15, 29 commits). Fixes for live sets and recording.
  The first batch landed on 2026-12-29. See
  [`handoffs/port-pro-fixes.md`](handoffs/port-pro-fixes.md).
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
