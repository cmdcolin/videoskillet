# 0017 — The picture is timed by what the room hears when the frame is seen

**Status:** accepted, 2026-12-23.

## Context

The lab and the app played a sound's score by reading `el.currentTime` in an
animation frame of their own and striking the kick when it passed. Every kick of
the lab's Techno loop was timed in Firefox Nightly on Linux, against an
AudioWorklet that stamps each kick as the graph processes it.

| output                    | latency | picture against sound, median |
| ------------------------- | ------- | ----------------------------- |
| wired, a silent test sink | 31 ms   | 54 ms late                    |
| Bluetooth headphones      | 177 ms  | 80 ms early                   |

Five delays add up to that:

- **The element's clock is stale.** Firefox moves `currentTime` on every 40 ms
  or so, and a read is 13 to 48 ms behind the sound. Chrome's is 2 to 10 ms
  behind.
- **The strike missed its frame.** Animation frame callbacks run in the order
  they were asked for. The engine asks first, so a strike made in a later
  callback waited 16 ms for the next frame.
- **Sound takes time to leave.** `ctx.outputLatency` said 32 ms on a virtual
  sink where recording the sink measured 43 ms, of which up to 21 ms is the
  recorder's own buffer. Firefox's `getOutputTimestamp()` leaves the latency out
  and said 6 ms.
- **A frame takes time to be seen.** A WebGPU canvas reached Firefox's window 20
  ms after the frame that drew it, and the compositor and the scan down the
  panel come after that.
- **A busy GPU adds to it.** With the lab's own patches running in a window on a
  loaded laptop, a frame was drawn every 30 to 34 ms and reached the window 56
  to 84 ms after the top of it.

## Decision

`signal/roomclock.ts` works out which moment of a sound is heard as the frame
being drawn is seen. It runs the element's position on from the freshest read of
the last second, looks ahead to when the frame reaches the glass, and takes off
the output latency.

The glass is two refreshes ahead, or one refresh after the GPU usually finishes
a frame if that is later. The render loop's completion probe says when the GPU
finishes. The refresh is read from the shortest gaps between animation frame
time stamps, because a dropped frame makes the middle gap longer and the panel
no slower.

Scores are played from `AudioState.onFrame`, which the engine calls at the top
of the frame it draws. The analyser hears what the speakers play through a delay
that makes up whatever latency is left.

A strike goes to the frame that is up when the kick sounds. The table below is a
kick of the Techno loop flashing the lab's picture white, timed from the kick
leaving a wired output to the flash in a Firefox window. Each row is two runs of
19 kicks or so. The compositor and the panel add up to a refresh after that.

| machine                        | before, median           | after, median     | p10 to p90, before and after |
| ------------------------------ | ------------------------ | ----------------- | ---------------------------- |
| quiet, 60 frames a second      | 40 and 59 ms late        | 6 and 4 ms early  | 36 to 38 ms, 21 to 32 ms     |
| overloaded, 31 frames a second | 10 ms early, 101 ms late | 24 and 60 ms late | 235 to 265 ms, 71 to 76 ms   |

## Consequences

- The time to the glass is an estimate from one machine, and no browser reports
  the real one. On a quiet machine the engine looked 35 ms ahead and a frame
  took 34 ms to reach the window. On an overloaded one it looked 42 ms ahead and
  a frame took 56 to 84 ms, so the picture is late there. Chrome's window could
  not be timed the same way.
- A kick shows on the frame that is up when it sounds, so at 30 frames a second
  the picture can lead it by 33 ms. An eye forgives that sooner than lateness.
- A sound the detector follows still strikes about 20 ms after the attack, which
  is how long the ear needs to tell a kick. A microphone also hears the room
  with no time in hand.
- `songear.ts` can put a song's beat in the wrong place. Against kicks found
  separately in eleven songs, it was within 9 ms on nine and half a beat out on
  two, where it took the bassline for the kick.
- A take delays the speakers' bus by the output latency less the time to the
  glass, so it lines up with the frames as they were seen.
- Forbidden: striking from an animation frame outside `onFrame`, timing the
  picture off a raw `el.currentTime`, and reading latency from
  `getOutputTimestamp()`.
