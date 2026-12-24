# Architecture decision records

Short notes on decisions that are expensive to rediscover — where the reasoning
matters more than the diff, and where a later reader would otherwise be within
their rights to "fix" the thing on purpose.

This is not a process. Most changes need no record at all; `ARCHITECTURE.md`
covers how the system is built and the code comments carry the local why. An ADR
earns its place when **the obvious thing is wrong for a non-obvious reason** —
usually a measured constraint the code cannot state for itself.

One file per decision, `NNNN-kebab-title.md`, numbered in order and never
renumbered. Keep the shape:

- **Status** — accepted / superseded by NNNN. Records are not edited into a new
  opinion; a reversal is a new record that supersedes this one, because the
  wrong turn is usually the more useful half.
- **Context** — what was measured or observed. Numbers, not adjectives.
- **Decision** — what was done.
- **Consequences** — what this costs, and what it forbids. The forbidding is the
  point: it is what stops the decision being quietly undone.

An ADR should be readable on its own. Handoff notes from before 2026-12-23 are
in git history: `git show 09b6307d:docs/handoffs/`.

| #                                                       | decision                                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [0001](0001-hang-rebuilds-not-ends.md)                  | A GPU hang rebuilds the device instead of ending the session                        |
| [0002](0002-webgpu-sessions-are-scarce.md)              | Treat per-tab WebGPU sessions as a scarce budget _(superseded by 0004)_             |
| [0003](0003-delete-the-worker-engine.md)                | Delete the worker-hosted engine                                                     |
| [0004](0004-never-destroy-a-presenting-device.md)       | Never destroy a GPUDevice that has been presenting                                  |
| [0005](0005-saved-profiles-need-an-account.md)          | Saved profiles live in Firestore, and need an account                               |
| [0006](0006-a-take-is-a-seed-and-its-picks.md)          | A take is a seed plus its resolved picks, and never `Math.random`                   |
| [0007](0007-the-fir-passes-are-not-alu-bound.md)        | The FIR passes are not ALU-bound, so ablate before optimizing                       |
| [0008](0008-record-h264-high-and-mind-the-chroma.md)    | Record H.264 High, pick the level from the frame, and know where the chroma went    |
| [0009](0009-the-receiver-finds-its-own-black.md)        | The sync separator slices off the peak it finds and the restorer sets black from it |
| [0010](0010-the-account-holds-the-session.md)           | The account holds the session and a still per profile, not just the library         |
| [0011](0011-app-check-attests-the-client.md)            | App Check attests the client, and the rules do not rate limit                       |
| [0012](0012-the-account-keeps-recent-sessions.md)       | The account keeps one session per visit, up to a cap                                |
| [0013](0013-a-live-take-runs-on-the-wall-clock.md)      | A live take runs on the wall clock, and its frames come off the GPU                 |
| [0014](0014-the-screen-is-light-in-srgb-bytes.md)       | The screen is linear light, held as sRGB bytes                                      |
| [0015](0015-the-flywheel-compares-phase.md)             | The AC-coupled separator drives a phase comparator                                  |
| [0016](0016-no-rutt-etra-scan-processor.md)             | No Rutt/Etra scan processor, because it looks too digital                           |
| [0017](0017-the-picture-follows-what-the-room-hears.md) | The picture is timed by what the room hears when the frame is seen                  |
