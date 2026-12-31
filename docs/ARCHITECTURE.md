# videoskillet architecture

Orientation for a person or an agent about to change this codebase. It covers
the shape of the system and the invariants that are easy to violate. It is not
an inventory of every file.

## The premise

videoskillet simulates the NTSC signal path. A picture is encoded to a real
composite waveform on a fixed raster, damaged the way hardware damages a
waveform, then decoded by a model of a TV that has to find sync in whatever it
is handed. Dot crawl, rainbow fringing, tearing, rolling and hue drift are
**emergent** — nobody draws them.

That is the main design constraint: model the mechanism that causes an artifact
rather than drawing the artifact. Mechanisms modelled that way interact for
free, which is where the interesting output comes from.

## The layout

`src/core/` is the simulator; the rest of `src/` is the instrument built on it.
Core holds the pass graph and its WGSL (`core/gpu/`), the per-frame CPU state
that feeds them (`core/signal/`), the control schema every layer shares
(`core/controls.ts`), and the three utilities both halves use. Around it,
`src/ui/` is the panel and the React that drives one, `src/sources/` is where
pictures come from, and `src/cam/` is the phone camera page.

**Nothing under `core/` imports the app.** An engine runs against a canvas and a
`Controls` object, which is why `src/cam/` can stand up its own engines without
touching a line of the panel. Every page boots its engine through
`superviseEngine` (`core/gpu/engineSupervisor.ts`), which replaces the engine
when its device is lost or hangs and never destroys a presenting device, so a
new page inherits that behaviour instead of rewriting it. An oxlint override on
`src/core/**` fails the build on an import reaching back out — to `ui/`,
`sources/`, `cam/`, React or firebase, and type-only imports count. Where core
needs a shape the app owns, core declares the shape and the app satisfies it:
`core/gpu/videopump.ts` does that for `Relay`, `PullOpener` and `FramePull`, so
the pump names what it depends on instead of naming who builds it.

The boundary is a directory rather than a package: core has no build of its own,
the app imports its source, HMR crosses the line freely, and the doc tests read
core files by path. Making it a workspace package is a separate decision, worth
taking when somebody outside this repo wants to install it.

## The raster

Everything hangs off `src/core/signal/constants.ts`:

| quantity         | value                           |
| ---------------- | ------------------------------- |
| sample rate      | 4 × F_SC = 14.31818 MHz         |
| samples per line | 910 (= 227.5 subcarrier cycles) |
| lines per frame  | 525                             |
| active picture   | 754 × 480, starting at line 22  |
| line structure   | 67-sample sync tip, burst at 78 |

The composite signal lives in flat `array<f32>` buffers of 910 × 525 samples in
IRE units (sync −40, blank 0, black 7.5, white 100), indexed
`n = row * 910 + s`.

Parameters are authored in **physical units** (µs, Hz, IRE) and converted to
samples at the uniform-packing boundary. Keep it that way.

The model is 525 lines per frame at 60 fps, i.e. progressive. Real NTSC is
interlaced at _field_ rate with a half-line offset, which is why vertical roll
currently steps a whole frame at a time. That is the largest remaining
authenticity gap.

## Pass order

One frame, driven by `Engine.render()` in `src/core/gpu/pipeline.ts`:

```
prePasses    compose → encodeComposite → [deckA] → [feedA] → [composeB → encodeChromaB → encodeCompositeB → deckB → feedB → mixB] → [chyron] → [fbComposite]
loopPasses   chromaExtract → [underDown] → channel → timebase     (× dubGens, ≤ 4)
postPasses   [keepTrack] → [loosePull] → [looseOld] → [looseKeep] → [relock] → [misfire] → [lineLoopIn] → [lineLoop] → [lineLoopOut] → [osdSync] → [osd] → [deskSlow] → [desk] → [relockLate] → [misfireLate] → [trip] → [tripKeep] → [dish] → [enhancer] → [cable] → [buzzTap] → syncMeasure → sync → lineAnalyze → [vir] → [caption] → decode → crtFace → [storePrev]
present      render pass to the swap chain
```

`src/core/gpu/pipeline-graph.test.ts` parses the three arrays out of
`pipeline.ts` and fails if this order, or which names are bracketed, no longer
matches. `docs/graphviz/pipeline.dot` draws the same order with the buffers on
the arrows and is held to the same list:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="img/pipeline-dark.svg">
  <img alt="Signal path pass by pass. Source A and B feed the encoder (compose, encodeComposite, composeB, encodeChromaB, encodeCompositeB, mixB), then fbComposite, then the channel block (chromaExtract, underDown, channel, timebase) which repeats once per tape dub, then the outboard enhancer, then the receiver (syncMeasure, sync, lineAnalyze, vir, caption, decode), then crtFace and present. storePrev feeds the composite loop back into fbComposite one frame later; crtFace feeds the camera loop back into compose." src="img/pipeline-light.svg">
</picture>

Bracketed passes are gated by a `when()` predicate on the controls, so an idle
feature costs nothing. `loopPasses` runs once per tape-dub generation, with
per-generation params copied over the live buffers in between so each pass gets
its own noise and time-base walk.

Two dispatches sit deliberately outside those arrays, because they are not the
signal path. The grain bake (`grain_bake.wgsl`) runs once at engine
construction: the phosphor mottle is fixed to the glass, so `crtFace` reads it
as a texel instead of hashing it per frame. The other is the direct video blit
(`blit_ext.wgsl`), which is input staging — where `directVideoPath` in `env.ts`
picks `importExternalTexture`, a slot's fresh video frame is sampled straight
off the browser's decoder into the slot texture at the top of the frame,
replacing the bitmap path's per-frame CPU decode/resize/upload. The device has
to have the method, the session must not carry `#vidbitmap`, and the browser
must not be Firefox. Firefox stays on `VideoPump`'s bitmap path, which is the
path measured there, unless the session carries `#vidext`.

The frame ring (`framering.ts`, `blit_tex.wgsl`) is input staging too, and it is
made by the first `armRewind` or `rewind`. Thirty times a second it copies slot
A's texture into the next of sixty layers at 768 on the long edge, which is two
seconds of picture in about 80 MB. `rewind` makes compose read one of those
layers in place of the slot's for a while, so a beat jumps the picture back
without a seek on the `<video>`, whose cost is a decode from the previous
keyframe (`scripts/loopseek.mjs`). The ring keeps recording the live picture
under a rewind, and the clip and its sound run on.

The colour burst works on input A's picture before it is encoded (`boxesOnA` in
`pipeline.ts`), so the tape and the set damage what it adds. It is made the
first time its control is turned up, and compose goes back to the slot once it
has nothing left to show. `colourburst.ts` is a camera loop with a keyer and a
colorizer in it. `subjectkey.ts` reads the picture once a frame for the keyer:
its backdrop, and the level that cuts the subject out of it. `signal/burst.ts`
keeps where the loop's fader was on each lap, and `burst.wgsl` reads each
outline out of the frame ring at the moment it left. `boxkit.ts` holds the GPU
plumbing, and `boxlib.ts` the WGSL put ahead of both shaders.

The split matters: **encode** builds the waveform, **channel/timebase** damage
it, **enhancer/sync/decode** is the receiver trying to make sense of the damage.
An effect belongs in the stage that physically causes it. `enhancer` is an
outboard box between the deck and the set — it runs after the last dub
generation and before anything measures sync, so the pulses it stamps are the
pulses the receiver has to lock to.

`loosePull` is the deck's tape pulled past the heads. One sweep then crosses
many tracks, and each track holds another moment. The heads hear two tracks at a
time, both FM, and the limiter keeps the stronger, so the change from one moment
to the next tears and fringes. With `looseSkewUs` up, each track starts later
than the last, and `looseUnevenUs` gives each track a start of its own, which
the deck's servo swings onto over a few lines. A track slips to another start on
its own time, or on the kick under `looseSlip`, where `SlipClock` counts the
kicks. Starts move by whole subcarrier cycles, except on the tracks `looseTint`
picks, which start one to three samples past one and play in a turned hue. The
deck puts its own sync on in time, so the picture slides and the set keeps its
lock. `keepTrack` lays every other frame down for it, two seconds of them at a
byte a sample. That is 31 MB, so `holdTape` keeps a stub in its place until
`looseOn` is set. `looseOld` is the same deck with its erase head off. It plays
the new recording and its own output from a few frames ago as two carriers, and
`looseKeep` records what comes out.

`trip` is a switch meant to count sync pulses, set so that edges in the picture
throw it. Its second input is its own output from `tripLap` frames ago, so the
outlines of the subject nest. `tripKeep` records that output. Both recordings
are read in whole samples. A copy on the loose tape can land any number of
samples along, so its hue turns by quarters. A wire lands whole subcarrier
cycles along, so its spacing leaves the hue alone. A line and a frame are each
half a cycle over, so an odd count of `tripLap` and `tripLines` together turns
each wire to the opposite hue, and the lab's patch uses that.
`signal/loosetape.ts` keeps each box from playing frames recorded before it was
patched in.

`relock` and `misfire` are two boxes on the deck's output that take the picture
for a fault. `relock` is a timebase corrector that starts each line at an edge
in the picture, with a thread a line. `misfire` is a dropout compensator that
fires on bright or dark picture and holds the last good line. The tape's wander
against its delay line is the same along a whole line, so each thread follows
one column of the delay line down the frame. Both read a copy in `compB`, and
both run ahead of the frame store, so a mixer loop goes through them again on
every lap. With `deckAfterMixer` set, the deck records the audio mixer's output:
`relockLate` and `misfireLate` run after `desk` in their place.

`lineLoop` is a deck's one-line colour delay patched back into itself. Each line
needs the one before it, so one workgroup walks the frame with a lane to a
subcarrier cycle. `lineLoopIn` first reduces each line to a U and V per cycle,
and `lineLoopOut` puts the difference back on the subcarrier. It runs after the
last dub and ahead of the deck's display, so a mixer loop records its colour and
the letters stay white.

`desk` is an audio mixer the picture can be patched through. Its amplifiers
forget within a fraction of a line, so each row runs on its own thread from
`deskWarm` samples early. Its coupling capacitors remember for a frame or more,
so `deskSlow` walks the line averages down the frame first and leaves each row
the level to start from. Both read a copy in `compB`. The delay pedal on its
auxiliary send reads what it was sent last frame, so its shortest delay is about
one frame. `deskPedalSpeed` slides its read point along that frame, and
backwards over a chunk of two lines the repeat is a mirror image. The bass knob
and the bass feedback are slower than a line, so `deskSlow` walks them too. The
set's AC-coupled slicer clamps black on every line and takes their light back
out, so presets that use them leave `syncSlicer` at 0 or 1.

`dish` sends the composite over an FM satellite link, sync and burst included.
An FM receiver hears one level per frequency, so a receiver tuned to one side
loses the bright end of the picture or the dark end. Where its filter has cut
the carrier off, the discriminator follows the noise and puts out full-scale
clicks. Each row walks at twice the raster's sample rate on its own thread, from
48 samples early in a copy in `compB`.

`cable` is the run into the set's terminator, and the program bus's cable
controls (the loose plug, the swapped pair and the termination) stand for it. It
comes after the deck's display and the enhancer, so a swapped pair inverts the
letters with the picture, a double-terminated line halves the enhancer's
restamped sync, and an open line's echo trails the letters too. The echo is the
cable's own output five samples back, which reaches across workgroups, so
`renderFrame` copies the line into `compB`, idle by then, and the pass reads
that copy.

`osd` keys the deck's on-screen display into the output after the last dub,
ahead of the enhancer. The deck's character chip restarts its dot clock on each
sync edge it separates out of the playback signal, so `osdSync` first finds
where every line's edge fell, and `osd` starts that line's letters there. The
letters therefore carry the tape's time-base error with the picture, and noise
on the edge leaves their strokes ragged. Drawn at fixed sample positions
instead, they would hold still against the house clock, and the set, which
follows the slow part of the error, would show them swimming over a steady
picture. The blue background is the one thing `osd` writes on house timing: a
deck mutes to it from its own sync generator, so the whole line is replaced,
sync and burst included.

A pass that writes chroma into the composite from here on has to write it at the
phase of the line's own burst. Time-base error and colour-under move the burst,
the set takes hue from it, and chroma written at the house phase decodes as a
different colour on every line. The deck's letters are white and the blue line
carries its own burst, so `osd` needs neither.

`mixB`'s A/B switch has a select line (`busSound`, `busKey`, `busSteps`) that
takes the sound and picture A. It switches whole samples, sync and burst
included, so with B off the house raster each throw hands the set the other
deck's timing.

**Each input also has its own feed** (`deckA` and `feedA`, `deckB` and `feedB`)
— the deck, cable and head-end between that one source and the mixer, so a fault
there (scramble, termination, snow, polarity, a ground loop, a loose plug, an
S-video lead with one pin out of the jack or its luma through an adapter's
capacitor, the pause button) damages one signal alone and everything downstream
reacts to the difference. `feed_deck.wgsl` holds the deck and the boxes on its
output, and `feed_cable.wgsl` the lead, the cable and the plug. A's passes and
B's are the same two shaders bound to different uniform buffers: `renderFrame`
packs each source's fault controls — and its paused deck's servo state — into
the standard damage fields of a second `Params` block, so each mechanism is
written once and reused fields cost no `PARAM_DEFS` growth.

**The trap to know before adding a per-source fault:** `packFeed` spreads the
program-bus pack and overrides only the fields `FEEDS` names, so every other
`Params` field reaches a feed still holding the bus's value. A block in either
shader that reads a field nobody overrode applies a program-bus knob to one
source and looks like it works. Declaring a fault is therefore one table entry
(`feedgates.ts`), one `packFeed` override, one shader block, and one line in
`feedFaults`. `feedgates.spec.ts` fails if the last is missed, because a fault
the gate does not know about dispatches no pass, and its slider does nothing
until some unrelated fault on the same input is up.

**A's transport is on the bus, and moves into A's feed for a dirty sum.** Each
deck has a `Capstan` (`signal/capstan.ts`) that turns its speed into the track
crossings of one frame: a steady count at play, pause and the search speeds, and
a pulse of two tracks at a time in slow motion. B's crossings always go to
`feedB`. A's deck is the program deck, so its crossings go to `channel` and
`LineState` on the bus, where the strips also take their colour-under phase.
While B is summed dirty onto the bus (`aShuttleFed` in `feedgates.ts`),
`feedShuttle` gives A's crossings to `feedA` and `busShuttle` zeroes the bus's
copy. A's noise bars and strip timing then damage A alone, and the sync fight is
between A's unsteady sync and B's.

An engaged feed makes its encoder detour through the `compB` scratch (a
bind-group pair swapped off the same predicate that gates the feed).
`encodeCompositeB` is what makes feedB possible: B exists as a real composite on
its own raster, which `mix_b`'s dirty path then resamples, so B's damage — its
pause stripe included — rides B's raster through the slip and roll instead of
parking on the output.

## The three domains

The most important distinction in this codebase, and the easiest to get wrong. A
horizontal displacement can come from three places, and what tells them apart is
what happens to hue:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="img/domains-dark.svg">
  <img alt="The picture moved sideways — which of the three domains is it? Signal domain (timebase, channel) resamples the waveform, so hue wobbles with it; cause is tape time-base error. Sync domain (sync to timing[]) mis-locates the line start, so hue follows and a large enough error throws colour; cause is hold/flagging. Deflection domain (bendAt, HV sag, audio bend inside decode) bends the tube's own scan after decoding, so hue must not move; cause is tube geometry, sag, speaker bend." src="img/domains-light.svg">
</picture>

- **Signal domain** (`timebase`, `channel`) — the waveform itself is resampled.
  The burst moves with the picture, so decoder hue wobbles too. This is tape
  time-base error.
- **Sync domain** (`sync` → `timing[]`) — the receiver mis-locates the line
  start. The burst gate is keyed off the same `timing[]`, so it follows, and a
  large enough error mistimes the gate and throws colour off. This is hold /
  flagging.
- **Deflection domain** (`bendAt`, HV sag, audio bend, all inside `decode`) —
  the tube's own scan is bent, downstream of decoding. Hue must **not** move,
  and these are indexed by _raster line_, not source row, so a rolling picture
  slides through a bend that stays put on the glass.

Before adding a displacement, decide which domain causes it. Routing a geometry
fault through `timing[]` will spin hue that should have stayed put.

## Buffer layouts worth knowing

- **`timingBuf`** (`(LINES * 2 + 17)` floats) — `[0..524]` per-line horizontal
  offset; `[525]` vertical oscillator phase, signed and fractional; `[526]` PLL
  state; `[527]` AGC gain; `[528..531]` the two second-order gain servos (beam
  limiter and camera auto-iris, gain + velocity each — `sync` updates them,
  `decode` applies the ABL drive, `compose` applies the iris a frame late);
  `[532]` the sync separator's lock age, lines since the last real edge, which
  scales the free-running H-osc's phase noise so lock decays instead of
  coasting; `[SAG_BASE..]` normalized deflection sag per raster line, with
  `[SAG_HOLD]` and `[SAG_VEL]` past everything else carrying the tank's state
  through the flyback and `[SAG_MEAN]` its average over the frame, which sets
  the vertical scan's EHT; `[VIR_HUE]` and `[VIR_GAIN]`, past the sag region,
  the VIR corrector's two integrators — `vir` writes them, `decode` adds them to
  the demodulator's reference and to its chroma gain; `[TIP_LEVEL]`,
  `[BLACK_SHIFT]` and `[GATE_WIDE]` after them, the sync separator's
  peak-detector reference, the DC restorer's offset from nominal black, and
  whether the separator's gate is open to the whole line — `sync` updates them,
  `sync_measure` slices against the first and hunts as far as the third says,
  `decode` subtracts the second (see ADR 0009); `[AFC_VEL]` last, the line
  oscillator's frequency offset as the AC-coupled separator's phase comparator
  has charged its loop filter (ADR 0015). Indices 525–532, the two VIR slots and
  the four after them are persistent across frames; treat them as state. Every
  index past 524 is a named constant in the prelude, because a literal index
  would not move if `LINES` did. A zeroed `VIR_GAIN` means the servo has never
  run, which is what lets `resetSignal` clear the whole buffer and still hand
  the loop a sane start.
- **`lineParamsBuf`** — two `vec4f` per line from `LineState`. The first is
  `(tbOffsetSamples, underBasePhase, underJitterPhase, seed)`; the second holds
  the smooth part of the first and third, which `timebase` and `channel` ramp
  along the line toward the next line's value so that the burst and the right
  edge of a line see different time-base error. Two slots of the second are
  spare.
- **`syncMeasureBuf`** — two `vec4f` per line from `sync_measure`, interleaved:
  `(sync edge or −1000, sync depth, mean beam load, broad-pulse flag)` then
  `(the line's deepest excursion inside active video, the separated line's first harmonic as two floats, the separated width)`,
  all post-IF-gain. `sync` reads `.x` as what its peak detector charges to (ADR
  0009), and the other three as the input to the AC-coupled separator's phase
  comparator (ADR 0015). The edge and depth in the first are the hunt's and the
  AGC key's; with the AC-coupled separator the depth slot holds the level ahead
  of the IF gain under the set's flyback-keyed AGC gate.
- **`audioBuf`** — one float per line, the audio waveform at line rate.
- **`buzzBuf`** — one `vec4f` per line from `buzz_tap`: the line's mean
  composite level, the RMS of its within-line deviation, and the load the
  frame's impulse hits put on the line, all IRE, then padding. It runs GPU→CPU,
  and it is the app's **only steady-state readback in that direction**
  (`gpu/buzzread.ts`; [`OPTIMIZATIONS.md`](OPTIMIZATIONS.md) › The one readback
  has why it never blocks).
- **`persistBufs`** — phosphor state (the light still on the glass), two `u32`
  per pixel holding three `f16` of linear light, ping-ponged by frame parity:
  `decode` reads one and writes the other, because its lateral scatter reads
  neighbouring pixels and a single buffer would hand it values the same dispatch
  is part way through overwriting. The fourth `f16` is the burn-in dose, the
  beam current the pixel has taken; `decode` copies it across the ping-pong
  every frame whatever the controls say, so wear stays on the glass until both
  burn controls sit at zero.
- **`targetBuf`** — the feedback camera's pickup-tube target, same packing: the
  charge the reading beam left behind last field. `compose` reads and writes it
  at the same pixel, so one buffer serves. The fourth `f16` is the slow negative
  that the luma tube's glass holds (`fbStick`). `renderFrame` clears the buffer
  on the frame the tube controls go to zero, and the shader leaves it alone
  while they stay there.

- **`maskBuf`** — the shadow mask's magnetisation, a 64 by 48 grid of `vec2f`
  over the glass, in the units of the magnet's own field. `MaskField`
  (`signal/magnet.ts`) steps it on the CPU and uploads it only on frames that
  change it. `crt_face` adds it to the magnet's field and the degaussing coil's,
  and that one push moves where each beam lands, on the picture and on the
  phosphors. It is deflection, so hue in the signal stays put, and the camera
  loop films the result.

## Params are generated

`PARAM_DEFS` in `src/core/gpu/prelude.ts` is the single source of truth for the
uniform struct: **field order there is the GPU memory layout**. It generates
both the WGSL `Params` struct and a typed `Record` that `packParams` consumes.
Adding a param to `PARAM_DEFS` without supplying it in `Engine.uniformValues()`
is a TypeScript error, by design — that is the guard against a silently-zero
uniform.

Adding a control end to end touches five files, and only the last is optional:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="img/controls-dark.svg">
  <img alt="Adding a control end to end: PARAM_DEFS in src/core/gpu/prelude.ts declares the GPU-side field, and field order there is the GPU memory layout; DEFAULT_CONTROLS in src/core/controls.ts holds the user-facing value in physical units; uniformValues() in src/core/gpu/pipeline.ts converts units and folds in per-frame CPU state; GROUPS in src/ui/controls.ts adds the slider; optionally a preset in src/ui/presets.ts. A field in PARAM_DEFS that uniformValues() does not supply is a TypeScript error, which guards against a uniform that silently reads zero." src="img/controls-light.svg">
</picture>

`PARAM_DEFS` has to come first — the type error it raises is what points you at
the remaining steps.

CPU-side per-frame state (`LineState`, `MixState`, `AudioState`) lives in
`src/core/signal/` and is either uploaded as a buffer or folded into uniforms.

`AudioState.hit` is the envelope every kick-driven effect reads. The live
detector (`onset.ts`) fills it for a sound that arrives as it plays, and
`livebeat.ts` has `songear.ts` work out the last half minute of that sound in a
worker, every eight seconds. The next kick of that beat is struck as the room
hears it, for as long as the kicks keep coming, and the detector strikes the
others once it has heard them. It also knows from the beat which moments a kick
is due at and which have had none. An input from outside the page arrives late,
and `inputlag.ts` times how late. A sound whose notes are known fills it from a
score through `scorePlayer` (`songscore.ts`), and `songear.ts` works that score
out from a picked file. A score's `swing` says how late each of the beat's four
sixteenths plays, and its `stretches` hold the parts of a song that have a tempo
of their own, each with its own score. The detector stays out while a score
plays, so a break with no kick in it has no hits. The engine calls
`AudioState.hear` ahead of the modulation bay, so a kick moves what it is
patched to in the frame that hears it. The envelope fades by the clock, because
the sound keeps its pace when frames are slow. The bay's own sources step by the
frame and slow down with the picture.

A score is played from an `AudioState.onFrame` cue at the position
`AudioState.heardAt` gives, which is what the room hears as that frame is seen
([ADR 0017](adr/0017-the-picture-follows-what-the-room-hears.md)). A sound made
of audio nodes, which the lab's bender is, goes in through
`AudioState.playNode`. It stamps what it reports with the audio context's time,
and each report is played once `AudioState.nodeTime` has reached it.

## Direct-manipulation miniatures

A few controls describe a **position you can only judge on the output** — the
PiP inset window (`pipX/Y/W/H`), the wipe boundary (`wipePos`), and where the
magnifier is aimed (`crtZoomX/Y`). Those get a 4:3 miniature of the active
picture you drag on: `src/ui/PipFrame.tsx`, `WipeFrame.tsx` and
`MagnifierFrame.tsx`, over shared chrome in `MiniFrame.module.css` and the pure
geometry in `miniFrame.ts` (`lens.ts` for the magnifier).

The magnifier is also driven straight on the output: `Stage.tsx` turns a wheel
into `zoomAbout`, a drag into `panLens` or `zoomToBox`, and a double-click into
1x. All of it goes through `lens.ts`, which mirrors the transform in
`present.wgsl`, clamp included, so the miniature draws where the shader actually
looks. Keep that mirroring honest: change the transform in the shader and
`lens.ts` moves with it, or `lens.test.ts` starts lying.

**Every control keeps its slider.** The miniature only hides the ones it
duplicates, behind the group's `▸ N sliders` toggle, which is what keeps MIDI
binding, clock sync, presets, scenes and URL state working untouched. A
miniature is another writer of a normal control, never the only one.

The **generator gate** hides a whole group under that same contract. Two groups
in `src/ui/controls.ts` describe a generator instead of the stage they are filed
under — the noise source behind TV and VHS static, and the video synth — because
a group has to live somewhere and both are patched into whichever slot is
calling for them. Each carries `generator:` on its `Group`, `generatorsLive`
says which are actually running, and `panelChain.ts` leaves a group off the
Source A stage while nothing is running it, so a stage headed by a picker
reading `Webcam` no longer offers `Video synth (source)` under it. A live filter
lifts the gate, so search and ⌘K still reach every row, and the synth's liveness
includes `synthOver > 0` — patched _over_ slot A's picture it is a module in the
chain with no picker anywhere saying `synth`, and gating on the two source modes
alone would take the group off screen while it was drawing half the picture.

Two things to respect when adding a miniature:

- **The frame is the shader's UV space** — 0..1 across the active picture, y
  down, the same `u`/`v` the pass computes. Anything the miniature draws or maps
  a drag through has to use the shader's own geometry. `WIPE_SHAPES` duplicates
  the pattern generator's distance functions from `mix_b.wgsl`, so
  `miniFrame.test.ts` pins them to the same values; change the pattern set in
  the shader and both sides move together or the test fails.
- **Don't draw what the engine is driving.** `wipeRate` sweeps `wipePos` inside
  `MixState` every frame, and the UI cannot see the effective value without
  re-rendering React at 60 fps (which the section above forbids). The frame
  marks the lever as driven instead of drawing a stale boundary.

Drags write through `writeControls` (one `applyControls`), so a gesture that
moves four controls is one notify, not four.

The **minor-adjustment card** adds a track to a row. `vernier: true` on a
`SliderDef` gives the row a `minor` button opening a card with a second track
spanning one `step` of the control, in hundredths of it (`vernier.ts`, `Vernier`
in `Slider.tsx`). Nothing is stored for it: the card splits the value already
there into the nearest notch of the step grid plus a remainder, so a trimmed
control is one number like any other and a preset, a link or a MIDI knob writes
it without knowing the card exists. Two things it leans on — a control's `step`
sizes the row's shared readout column and its curve, so the extra two digits are
printed on the card (`formatFine`) and never in the column; and `snapToStep`
rounds a half up, which is why the remainder runs [-50, +49] and no value sits
on a tie the card's thumb would jump across mid-drag. Give the card to a control
whose step is a floor the mechanism can see past — the camera loop's geometry —
rather than wherever a finer number might be nice.

`vernier: { span }` is the card's window mode, for the opposite case: a control
whose step is fine enough and whose track is too coarse to land on it. A pixel
of loop delay is about 0.2 µs, over half a turn of hue, and its step is a
nanosecond. The card spreads `span` of the control across its track at the
control's own step, centred on the value and pushed inside the range. It
recentres when it opens and when something else moves the value out of the
window, and never during its own drag. `vernier: { span, step }` walks the card
finer than the row, down to a hundredth of the row's step, which is the finest a
packed link carries. Ghost delay needs that: its 50 ns step is 64° of the
ghost's hue, and making the row's step finer would redecode every link that
carries it. Loop delay, ghost delay, both synth oscillators and the vertical
oscillator carry a window; choose `span` from the mechanism, such as a turn or
two of hue or a roll slow enough to follow.

Nothing in a miniature may run per frame — no `rAF`, no transitions or
animations that recalc style each tick. The panel shares a main thread with a 60
fps canvas, and a decorative pulse measured 7 ms of style recalc per 3 s for
information a static border carries. Measure with `page.metrics()` deltas
(`RecalcStyleDuration`, `ScriptDuration`) rather than fps: the loop is
vsync-capped, so fps stays at 60 until the budget is already gone.

## Performance

[`OPTIMIZATIONS.md`](OPTIMIZATIONS.md) has why the path is gated, tiled, tiered
and packed the way it is, the rule to ablate before optimizing, and how live
frame rate differs from batch GPU throughput. Almost every pass is parallel,
with two exceptions:

- **`sync.wgsl` is three serial 525-iteration loops**, the PLL flywheel, the HV
  sag and the frame's sums, each on one lane. It is the one pass that cannot
  scale, so another per-line recurrence should be a parallel prefix scan
  ([The one serial pass](OPTIMIZATIONS.md#the-one-serial-pass)).
- **`decode` stages a shared tile per row.** A workgroup covers 64 pixels of one
  raster row and stages a contiguous span with a halo as wide as the demod
  kernel needs (`DEMOD_HALO`), so the demod FIR reads workgroup memory.
  Consequence: horizontal offsets must be **row-uniform**. A row-uniform width
  fits too: the EHT breathing in `lineEht` widens a line about the centre by up
  to 15% and never narrows one, so the span a workgroup reads only ever shrinks.
  Per-pixel horizontal scaling (linearity, pincushion) would read outside the
  halo and needs the staging restructured first. Vertical geometry is free by
  the same token: which raster line a screen row shows is a function of the row
  alone, so `vSize`, `vLin` and `vFold` are an inversion of the yoke's sweep in
  `decode`, and the fold stages the second line the row shows in the other half
  of the tile.

## The React layer

React only ever configures the engine — it never renders a frame. The render
loop lives in `useEngine` and writes to the canvas directly, so live per-frame
state (fps stats, resolution) reaches the overlays as **mutable refs read during
render**, rather than re-rendering React at 60 fps.

Three things share one frame and run in a fixed order: `glide` (morph) walks the
resting values, then `applyMod` drives routings and restores, then `applyStab`
replaces the board and restores. Each subsection below says why that order.

### A lost device is rebuilt in place

Sleep/wake and driver resets fire `device.lost`, and a session should survive
them. `onDeviceLost` builds a replacement engine and hands it back the controls,
the debug tap, B's enable flag and both slots' sources, so the user sees a
banner for the length of a `requestDevice` (well under 100 ms on the dev box).
Three consequences bind anything that touches this:

- **The outgoing engine stays the store until the swap.** React reads controls
  from the engine via `useSyncExternalStore`, so nulling `engineRef` during the
  gap would flash every slider to its default and lose any write made in the
  meantime. The dead engine keeps taking writes — they are plain JS — and the
  snapshot is copied across at the moment the replacement goes live.
- **The audio graph moves over rather than being rebuilt** (`Engine.create`'s
  `audio` option, `destroy({keepAudio: true})`). A media element binds to one
  `AudioContext` for life, so a fresh graph could never re-adopt the clips still
  playing — `createMediaElementSource` throws on the second call for an element.
- **Every source reaches a slot through `VideoSlot`'s three setters**, which is
  what makes the restore possible: `useEngine` records what each slot was last
  handed (`SlotSource`) and replays it. A live `<video>` belongs to the browser
  rather than to the device, so a clip, a webcam or a screen share only needs
  re-attaching; only stills and noise fields are re-issued. A fourth way to set
  a source, bypassing a slot, would silently lose it across a loss.

VRAM does not come back — phosphor state and the mixer loop's frame store both
restart empty. `onHang` is deliberately **not** rebuilt: a wedged GPU process is
shared across tabs and outlives the page, so a fresh device would land on the
same one. That one still goes to `FatalScreen`.

### What is stored where

Two stores sit behind the panel, and which one a piece of state belongs in
follows from whether it describes a look or a machine.

- **The account** (Firestore, `users/{uid}`) holds the saved-profile library,
  the session last open as `current`, and one still per profile in a `stills`
  subcollection. `cloud.ts` does every write, for `useSavedProfiles.ts` and
  `useCurrentSession.ts`, and both merge into the user document from paths of
  their own, so every field is optional. An edit to the library reads the list
  inside the same transaction that writes it, because a tab can stay open for
  hours while another machine saves.
- **The browser** (`localStorage`) holds the clip library, the pinned sliders,
  the 1-9 scenes and the panel's own layout. These describe how one machine is
  set up, and syncing them would mean reconciling two machines' hardware.

[ADR 0005](adr/0005-saved-profiles-need-an-account.md) has why the library needs
an account at all, and [0010](adr/0010-the-account-holds-the-session.md) why the
session and the stills joined it.

### React Compiler is on

`react({ compiler })` in `vite.config.ts` runs `oxc-transform-react`, Oxc's Rust
port of the compiler, in dev and in the build. Don't add `useMemo`/`useCallback`
— memoization is the compiler's job. Three settings in that block:

- **`eslintSuppressionRules: []`.** By default the port skips any function under
  an `oxlint-disable … react-hooks/exhaustive-deps` comment, and this repo has
  several. The Babel compiler ignored `oxlint-` comments and compiled those
  hooks, so the empty list keeps them compiled.
- **`reportDiagnostics` and `logDiagnostics`.** The port reports a skipped
  function only with both on, and then as a Vite warning in the dev server.
- **`wgsl()` sits before `react()` in `plugins`.** The compiler regenerates the
  file and drops the `/* wgsl */` tag the wgsl plugin looks for.

The port ignores `enableResetCacheOnSourceFileChanges`, so a dev edit to a
custom hook that an unedited component calls can log "Expected a constant size
argument for each invocation of useMemoCache" until a reload. Edited components
reset their cache through React's own hot-reload path.

`pnpm compiler` runs the Oxc port over every file in `src/` and fails on any
diagnostic, since vite only warns about them. Two consequences worth knowing:

- **The ref-during-render pattern above is exactly what the compiler refuses.**
  A bail-out leaves that code as written and costs the component its
  memoization, so the check tolerates none. `useEngine` itself compiles — it
  only returns the refs, never reads one for render output in its own body — so
  a bail-out lands on a caller that reads one. Destructuring a ref out of props
  is what stops it spreading: read as `props.someRef`, the compiler marks the
  whole props object ref-ish and refuses every other `props.x` read in the
  component. oxlint's `react` plugin (`.oxlintrc.json`) has no equivalent of
  eslint-plugin-react-hooks' `refs` rule, so there is nothing to suppress;
  `react/rules-of-hooks` and `react/exhaustive-deps` still report real
  bail-outs.
- **A callback held in a dep array must keep its identity.** `useClockSync`
  holds `writeControl` from `useMidi` in an effect dep array; a fresh identity
  per render would re-fire that effect constantly and `midi.setExternal` would
  reset soft takeover every render, so a physical knob could never hold its
  catch. `useMidi` therefore keeps hand-written `useCallback`s
  (`useMidi.ts:57`), so the invariant is stated at the definition rather than
  inferred from build output. The consumer's own status is irrelevant: a
  compiled consumer still re-fires on a changed identity.

Four shapes cost a component its memoization without a bail-out, so neither
`pnpm compiler` nor the build reports them. `src/ui/rerender.dom.test.tsx` fails
on the re-renders they cause.

- **A hook called between building a value and using it.** The compiler cannot
  memoize a value whose life spans a hook call, and drops everything built from
  it too. Call every hook first. A reading that depends on a derived list goes
  into a child component that takes the list as a prop (`FineToggle` in
  `ControlGroup.tsx`).
- **A value handed to a function the compiler cannot see into.** The compiler
  assumes `panelChain(o)` or `sameList(xs)` may change what it is handed, so the
  value stays open until that call, and everything built in between joins one
  memo block with it. Keep such a block short and end it in primitives, as App's
  panel structure does, or take the value off a hook, whose result the compiler
  treats as frozen (`usePanelFilter`).
- **A call written `obj.fn()`.** The call passes `obj` as `this`, so the closure
  around it is keyed on `obj`. A closure that calls `props.onOpen(x)` changes on
  every render, and one that calls `mix.rollMotion()` on every change to `mix`.
  Take the function off by name first.
- **JSX in a conditional inside other JSX.** The compiler memoizes it with its
  parent. Build it as its own `const` first, as `StageRow` does with its groups.

### Two panel contexts

`ControlsContext` carries the controls and the verbs a row needs;
`ModSlotsContext` carries the modulation bay. They are separate because they
change on completely different clocks — a slider drag rewrites controls on every
pointer move, while the bay changes only when someone patches it — and one
shared context would rebuild every consumer of both on each drag frame.

### The modulation bay

The bay lives in React (`useModSlots`), never in the engine. `setModSlots` is
write-only by design: the engine applies routings by mutating `controls` for one
frame and restoring after (`pipeline.ts`, `applyMod`), so a modulated value
never comes back out of `getControls`, and presets, scenes, links and the
sliders all keep showing the resting look. Two consequences before touching it:

- **Slot position is identity.** `ModState` keys each wave's phase and its noise
  seed by the slot's index, so a stale routing must be blanked in place rather
  than filtered out; compacting hands one slot's running phase to another and
  restarts everything below it.
- **Modulating one of the five filter controls** rebuilds the FIR bank every
  frame. The UI allows it and `presets.test.ts` forbids it in an authored preset
  ([Filters](OPTIMIZATIONS.md#filters-are-designed-on-the-cpu-and-rebuilt-as-rarely-as-possible)).

### Morphing walks the resting values

`signal/glide.ts` walks the _resting_ values to a destination over a span of
seconds — a preset, a roll or a scene arriving slowly instead of cutting. Unlike
`applyMod` it does not restore afterwards: a morph lands, stays landed, and
comes back out of `getControls`, because the board really is there now. It runs
immediately before `applyMod` in `render()`, so an LFO wobbles around wherever
the morph has reached rather than around a resting value the board has left.
Three things it has to get right, and together they are why it is not a
`setInterval` writing controls:

- **React hears about it ten times a second.** `GLIDE_NOTIFY_MS` gates the
  notify on a 100 ms deadline that carries its own remainder; notifying per
  frame is a full panel render per frame (19 ms with every row mounted), the
  morph paying for its own stutter. The landing frame always notifies
  regardless, because the destination is a look scenes, links and the recipe
  chips all have to agree on.

  The gate is a duration because `advanceGlide` runs _after_ the frame lock's
  early return: `scripts/morphcheck.mjs` measured a six-frame gate updating the
  panel at 4.75 Hz under a 1/2 lock and 8.5 Hz under none. It carries its
  remainder because a `>=` test against a 16.7 ms frame alternates between six
  frames and seven, and that beat makes a morph look chunky.

  App reads the settled board, so the sidebar's structure, the walk over every
  slider and the state URL all sit out a flight the rows are travelling through.
  It reads that board only through readings, one primitive per question (which
  controls are off stock, which preset it matches), so a hand write that changes
  no answer does not re-render App either. The rows read the live store key by
  key.

- **The landing frame assigns the destination** rather than evaluating the path
  at `t=1`: `from + (to - from) * 1` is not bit-identical to `to`, and
  `controlsEqual`/`matchPreset` compare exactly.
- **The filter five are stepped** (`COARSE_STEPS`), so a morph does not rebuild
  the FIR bank every frame.

Which controls may travel is decided in the UI layer (`ui/morph.ts`) and passed
in, because it needs the slider schema: modes (`choices`) cut at the half-way
point since there is no value between two phosphors, and `VIEW_KEYS` never
morphs at all.

### The stab gate

`signal/stab.ts`, `applyStab`. It replaces the _whole board_ with
`DEFAULT_CONTROLS` for a few tens of milliseconds several times a second, so the
look cuts into a clean picture instead of running continuously. Like `applyMod`
it restores at the end of the frame, so the sliders never move; unlike it, there
is no target and no depth, because it drives everything at once. It runs
immediately **after** `applyMod` and restores immediately before it, so a clean
frame is clean including whatever the LFOs were doing to it. Three things it has
to get right:

- **`STOCK_HOLD` (`src/core/controls.ts`) is held back.** The engine cannot read
  the panel's `VIEW_KEYS`, so it carries its own copy of the same five keys, and
  `ui/controls.test.ts` asserts the two match. Without it the gate yanks the
  magnifier and rechooses the frame lock several times a second — which
  hold-to-compare gets away with because it happens once, under your finger.
- **`filtersDirty` is set on the two edges of a cycle and on no frame in
  between**, so a 2Hz gate costs four FIR bank rebuilds a second
  ([Filters](OPTIMIZATIONS.md#filters-are-designed-on-the-cpu-and-rebuilt-as-rarely-as-possible)).
- **The rate is read off the wall clock**, not off a frame count. `ModState`
  advances on a fixed `1/60`, so a 2Hz LFO is 1Hz on a 30fps machine; a train
  you count along with — and lock to a beat — cannot afford that. The length is
  milliseconds rather than a duty cycle for the same reason: doubling the rate
  must not halve the hit.

The gate lives in the modulation bay (`useModSlots`) rather than in
`DEFAULT_CONTROLS`. It is a clock over the whole board, which is the family the
routings beside it belong to, and it wants the tempo row already at the top of
that section. As a control it would need a slider in some `GROUP` — the panel
gives every control exactly one row and `controls.test.ts` holds that — which
means a stage on the chain map for a thing that gates every stage; it would also
have to be exempted from mutate and from its own sweep to stock, since a control
that cleans itself twice a second stops being one.

To check what compiled, build unminified and look for the memo-cache preamble:

```sh
# set vite.build.minify to false in astro.config.mjs, then:
pnpm exec astro build
grep -n "import_compiler_runtime.c)(" dist/assets/*.js   # one per compiled fn
```

## Testing

Two things here are architecture rather than procedure. The harnesses, the traps
they have hit and the performance protocol are in
[`DEVELOPMENT.md`](DEVELOPMENT.md).

- **WGSL is validated statically.** `src/core/gpu/shaders.test.ts` prepends the
  real prelude to every `.wgsl` and runs it through naga, because WGSL is
  otherwise only compiled inside the browser and a typo would survive until
  runtime. Optional locally, enforced under CI.
- **A session is configurable entirely from the URL.** The engine is exposed as
  `window.vf`, and `?iurl=`, `?iurlb=`, `?preset=`, `?set=` and `?dbg=` mean a
  harness never has to click the UI. That is why the harnesses are as short as
  they are, and it is worth preserving when adding UI.

## Conventions

`CLAUDE.md` is the source; the one that shapes this codebase most is that
comments explain _why_ — the physical mechanism being modelled — not _what_.

**Comment the shaders as freely as the TypeScript.** A `.wgsl` file arrives in
the bundle as a string, so without the plugin its comments ship: 62.5 kB
gzipped, a quarter of the chunk every page loads. `vite-plugin-wgsl.ts` blanks
those comments on the way in, leaving the line in place so
`createShaderModule`'s error rows still name the line you would count to in the
file. It runs in dev too, so the browser compiles the same text either way.

The one thing that has to survive is the `/* wgsl */` tag on `PRELUDE` — the
prelude is WGSL living in a `.ts` file, so the tag is how the plugin finds it,
and a literal that loses the tag quietly keeps its comments. The plugin throws
if `prelude.ts` has no tagged literal in it, and `vite-plugin-wgsl.test.ts`
asserts the same.
