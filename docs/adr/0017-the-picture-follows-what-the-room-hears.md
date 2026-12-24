# 0017 — The picture is timed by what the room hears when the frame is seen

**Status:** accepted, 2026-12-23.

**Amended 2026-12-24:** live sound is struck on the beat it has been keeping,
and the delay of an input is timed. See the amendment below.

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
- A kick the detector hears still strikes about 20 ms after the attack, which is
  how long the ear needs to tell a kick.
- `songear.ts` places a kick within about 10 ms. A kick it misses is not struck,
  because the live detector stays out for as long as a score plays.
- A take delays the speakers' bus by the output latency less the time to the
  glass, so it lines up with the frames as they were seen.
- Forbidden: striking from an animation frame outside `onFrame`, timing the
  picture off a raw `el.currentTime`, and reading latency from
  `getOutputTimestamp()`.

## Amendment, 2026-12-24 — live sound

A sound from outside the page reaches it after the room has heard it. Clicks
played by another program were timed at the output and again in the page, on
Linux with PipeWire.

| input                                 | after the speakers play it |
| ------------------------------------- | -------------------------- |
| Firefox Nightly, a loopback, settled  | 205 to 230 ms              |
| Firefox Nightly, its first 10 seconds | 80 to 220 ms, growing      |
| Chrome, a loopback                    | 37 ms                      |
| Chrome, another tab's sound           | 42 ms                      |

No browser reports this delay, and Firefox's is new each time an input is
picked. A picture that waits for the sound cannot make it up, so the next kick
of the beat `livebeat.ts` has learned is struck ahead of hearing it.
`inputlag.ts` finds how far ahead: the page plays a quarter second between 15
and 19 kHz at -50 dB and times it coming back in, every three seconds at first
and then every thirty. It agreed with clicks to a millisecond, under music too.

A song played by another program into Firefox Nightly through a loopback, over
its last 53 seconds, 113 kicks:

| strikes                    | waiting to hear each kick | on the beat |
| -------------------------- | ------------------------- | ----------- |
| kicks struck within 50 ms  | 19                        | 106         |
| strikes away from any kick | 139                       | 3           |

- A beat strikes ahead only while its last kick came, so a break costs one or
  two strikes on nothing.
- An input more than about 70 ms late has its beat struck alone once there is
  one, because what the detector hears by then shows on the wrong sixteenth.
- An input that does not hear the sweep is taken to be 40 ms late. A shared tab
  never hears it.
- The sweep goes to the speakers and is left out of the sound a take records
  from the page. A loopback records it along with everything else the machine
  plays.
- A take that starts once there is a beat moves a captured sound back by its
  delay, so a kick lands on the frame struck for it. The picture keeps to the
  delay the take began with. With no beat the sound is recorded as it comes in,
  which is when the picture reacts to it, and a voice stays with the camera's
  picture.
