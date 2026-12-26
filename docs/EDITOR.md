# The editor: transitions, and an export an NLE can conform

videoskillet makes clips for an editor to cut, and it can render a cut sequence
itself. Two parts of the app carry that:

- **Transitions** are faults that resolve: the picture breaks, the source
  changes while it is broken, and it heals onto the new clip.
- **Fixed-framerate export** renders a take where frame N is a pure function of
  N, so an editor can conform the result. The app's **render video** renders one
  board. [`pnpm render --scenes`](CLI.md#scenes) renders a list of clips and
  boards as one take.

The app had a third part until December 2026: the strip, a tray of cued boards
that played in order. It was removed because it went unused, and a scenes file
does the same job in a form a script or an agent can write.

Related material in [`IDEAS.md`](IDEAS.md): **Clip cues**, **Patching into other
apps** (live routing to Max/TouchDesigner), and **Capture / deinterlace** (a
composite grabber on the way _in_).

## Why this is not an NLE plugin

The recurring version of this is "the shaders are the value, so put them in
something that has a timeline" — After Effects, Premiere, Resolve. Each route
was investigated and declined, in order of how fast the finding kills it.

**There is no "the shaders" to port.** The WGSL is about a third of the
simulator. Against twenty-six shaders sit `src/core/signal/`'s per-frame CPU
state (`LineState`, `MixState`, `RfState`, `SynthState`, `AudioState`, and the
FIR bank, redesigned CPU-side whenever one of the filter five moves) and
`src/core/gpu/`'s pass graph, uniform packing and buffer management.
`PARAM_DEFS` is 228 fields, `DEFAULT_CONTROLS` 234 keys, and several buffers are
_state_ rather than scratch — `timingBuf[525..532]`, `persistBufs`, `storePrev`.
Lifting the shaders alone lifts nothing that runs.

- **No plugin API speaks WebGPU.** OFX 1.5's GPU rendering suite is CUDA, OpenCL
  and Metal; there is no Vulkan and no WebGPU, and Adobe's SDK is the same
  family. wgpu/naga does mean the WGSL survives a _native_ port unchanged — one
  source over Vulkan, Metal and DX12, and the one genuinely reusable asset here
  — but inside a CUDA or Metal host it makes you a wgpu island paying a
  full-frame upload and readback every frame, in both directions.
- **The host's frame model fights the feedback loops.** OFX has
  `kOfxImageEffectPropSequentialRender` for temporal dependence and hosts do
  honour it for renders, but phosphor persistence, the mixer loop's frame store,
  the PLL's lock age, the AGC and the two servos all make frame N a function of
  every frame before it. Scrubbing is then wrong, playing from the middle is
  wrong, and a viewer means nothing until it has been rendered from the top. The
  loops [`COMPARISON.md`](COMPARISON.md) names as what distinguishes this
  project are exactly the parts that cannot survive being a plugin.
- **The slot is taken, by a tool built for it.** **ntsc-rs** holds the
  editing-suite corner [`COMPARISON.md`](COMPARISON.md) maps — same premise, in
  Rust, CPU-side and SIMD, already shipping After Effects, Premiere and OpenFX
  builds, and not locked to the NTSC raster. Going there means competing on
  raster independence, resolution and host integration, which are its three
  strengths and this architecture's three weakest points, while giving up the
  live instrument that is the whole reason for building it this way. Resolve's
  free tier does not load third-party OFX either, so the "more accessible" host
  is Studio or an Adobe subscription.

So the honest version of "put it in an editor" is a **deterministic render of
frame N handed over as a file**, which is the export half below. A native
standalone on wgpu stays on the table as a _shell_ decision (see _What a desktop
shell buys_) and never as an integration strategy.

## Seeding

**Everything that rolls takes a generator, and a take seeds it.**
`src/core/rng.ts` holds `Rand`, `rngFor`, `randomIndex` and `pickOne`, and both
pool rolls take a trailing `rand` through the one `rollPool` funnel. The signal
path rolls too: `MixState` draws from inside the frame through the `Wow` it
owns, so the engine hands one per-take generator to every modulator.

A seed reproduces this app's decisions and only a recorded `PoolRef` (origin,
title and kind) reproduces a file, because Commons and archive.org order their
results themselves. [adr/0006](adr/0006-a-take-is-a-seed-and-its-picks.md) has
the rule.

## Transitions are faults that resolve

A look-morph is not a transition. It walks the resting board from one place to
another and the picture stays legible the whole way; nothing about it says a cut
happened. So **a transition is a fault that happens to resolve** — break
something, cut while it is broken, let it heal onto the new clip. An NLE cannot
ship that, because its transitions are composited over two finished pictures and
these are a receiver genuinely losing and regaining its grip.

`signal/fault.ts` is the envelope, `ui/transitions.ts` the shelf, and
`Engine.startFault` the one verb between them. Five entries — `track`, `roll`,
`collapse`, `shuttle`, `dub` — under the T-bar in the deck, each bindable to a
MIDI pad, and a scene's `arrive` picks from the same table. No new uniforms, no
new pass, no shader work at all.

**A transition is two curves and a cut point, where a morph is one walk.** The
fault ramps up on the outgoing clip and down on the incoming one, and the source
swap lands at the peak — the frame where the picture is least legible is the
frame that hides the edit.

```ts
startFault(plan: {
  peak: Partial<Controls>  // the fault at full depth
  frames: number           // its span
  cut: number              // where the source swap lands, 0..1
  onCut: () => void        // fired once, on the peak frame
  held?: boolean           // wait at the peak until released
}): () => void             // the release
```

A held plan is a pad under a finger: the fault climbs to its peak and stays
there until the release is called, then heals over the rest of its span. A
release before the peak runs the whole span, so a quick tap is the fixed-length
fault.

Evaluated where the bay is evaluated: additively over the resting controls,
inside the frame, never touching what React renders from. That makes it
frame-clocked and therefore already right under the virtual clock, composable
with `startGlide` rather than fighting it (the look walks while the fault cuts).
The cut is a callback rather than something the panel polls for because the swap
has to land on the peak frame and nothing in React runs that often — the same
argument `setVideoRegion` already carries.

Three things the shelf had to get right, and none was guessable from the design:

- **The domain you break decides what the transition reads as** — the same
  three-way split [`ARCHITECTURE.md`](ARCHITECTURE.md) draws. `track` sweeps a
  band down the frame in the signal domain, `roll` loses vertical hold in the
  sync domain, `collapse` folds the raster toward a line in the deflection
  domain. One per domain is a varied shelf rather than one effect at five
  intensities.
- **`hHold`/`vHold` need more than the control they're named after.** Past the
  capture range they roll a picture only if there is something to roll _to_ — an
  oscillator free-running at exactly 60 sits still however completely it wins,
  so `vFreqHz` is what makes the mechanism bite. And `dubGens` ramped 1→4→1
  compounds damage rather than inventing it: four passes over a clean board is
  four times nothing. Both measured at 0.4–0.6/255 from rest by
  `scripts/faultcheck.mjs` — transitions that transitioned nothing — and both
  were fixed by naming the rest of the mechanism rather than by turning anything
  up.
- **Duration is per entry, not a rate control.** A raster takes about a second
  to collapse and reopen, three generations of dub need two and a half to read
  as wear rather than as a glitch, and a rolling picture stops being a
  transition after one. A single thumbwheel over all five is a knob whose good
  setting changes with the button next to it.

One thing the design was right about without saying why: **the picture resolves
after the board does.** The fault is handed back inside the frame it ran, but
the phosphor is still holding the band and the PLL is still walking its lock
back. A transition ends as a receiver recovering rather than as an effect
switching off.

## Fixed-framerate export

Rendering a clip where frame N is a pure function of N, at a constant frame
rate, decoupled from whatever the GPU managed in real time.

Most of the precondition was already paid, for reasons that had nothing to do
with export. **The signal path is a fixed-timestep 60 Hz simulation:** artifacts
clock off the frame counter (`impulseStorm(this.frame / 60)`, `scPhase`,
`shuttlePhase`), the modulation bay is `const DT = 1 / 60` advanced once per
rendered frame, and `Engine.step()` already forced a full sim step past
`timeScale` and the frame lock. A file steps through `Engine.stepTake()`, which
keeps slow motion: it holds the picture between simulated frames as the live
loop does, and the virtual clock counts the frames it holds. Four things were
not pure functions of N.

### The video source

`VideoPump.due()` gated on `el.currentTime`, and a `<video>` advances at wall
rate, so an offline loop faster than real time rendered the same input frame
hundreds of times. Two routes; the measurement chose between them.

**The cheap route is dead.** `scripts/pullstep.mjs` asked the one question the
cost model did not answer: a render's seek is _forward, by one frame, from where
the decoder already is_, and if a decoder continued in place the keyframe
spacing would stop mattering. It does not. A one-frame forward seek costs what a
seek across the whole clip costs — 38 ms against a random seek's 35 ms on a 3s
GOP, 183–607 ms on a single-keyframe clip — against a 2–3 ms decode floor. One
second of 60 fps take costs 2.3 s of pull on a good clip and 6–11 s on
`public/test.mp4`'s structure. Stepping 1:1 through a sparse clip is _worse_
than seeking randomly through it, because each step is one frame further from
the single keyframe. And `seeked` is not a promise that the picture moved: on
the all-intra arm `createImageBitmap` handed back the pre-seek frame about half
the time.

**Hence the demuxer route.** `ui/mp4demux.ts` is the demuxer — not mp4box.js,
for the argument `mp4.ts` already makes in the other direction — and
`ui/webmdemux.ts` reads WebM, which is what Commons transcodes arrive as. Both
are checked against ffprobe by `scripts/demuxcheck.mjs`, and the frames they
yield by `scripts/pullcheck.mjs`
([`DEVELOPMENT.md`](DEVELOPMENT.md#the-harnesses) describes both).
`ui/framePull.ts` walks a `VideoDecoder`: ask for a clip time, get the frame a
viewer would see there, at **0.85 ms a frame and flat in the keyframe spacing**,
because nothing seeks. `VideoPump` has a take mode that asks it instead of the
element, `startTake` switches it on, and `renderTake` awaits it before each
step.

- **Edit lists had to be honoured, not declined.** Both clips in `public/` have
  one — every byte offset and sync flag agreed with ffprobe and every timestamp
  was out by a constant — so declining would have declined this repo's own
  footage. The two shapes ffmpeg writes are applied; only the ones needing a
  piecewise time map are refused.
- **`ctts` is the thing that is invisible when wrong.** Decode order is not
  presentation order on any clip with B-frames, which is most real footage and
  none of what `mp4.ts` writes, so a puller indexing by `dts` is correct on
  every fixture this repo can generate for itself and scrambles the first clip
  anybody imports. `pullcheck` carries a B-frame arm for that reason.
- **A frame's identity has to be checkable**, which is why `pullcheck`'s fixture
  frames carry their own index in the picture. Three bugs came out of that which
  nothing else would have found: a cache evicting the frame being waited for, a
  cache emptied by handing a frame out, and a feed loop awaiting a microtask
  where a decoder's output is a task.
- **The playhead is computed from the frame, not accumulated.** A clip arriving
  mid-take starts at its own beginning — `(frame - whenThisClipArrived) / fps` —
  so asking twice gives the same answer. A looped region wraps by modulo and
  lands exactly on the in-point, where the live clamp overshoots by up to a
  frame because it can only fire once the playhead has crossed the out-point.
- **A source that cannot be pulled from stays on its element**: every webcam,
  every generated mode, a YouTube embed, and any file the demuxer declines. That
  deck is then exactly as reproducible as it was before, which is what makes the
  take mode safe to switch on unconditionally.
- **A puller holds the whole compressed file**, and for a `blob:` — which is
  what a pool pick is — that file is _already_ resident, with no way to reach
  the `Blob` behind the url. A take over two pool rows holds four copies of two
  files. Past 192 MB a clip is declined and its deck stays on the element.

### The clock and the take's starting state

**Five wall-clock reads move pixels**: `startGlide` stamping the walk's origin,
`advanceGlide` reading it, `stabGate`, `strobeGate` and `autoLock`.
`Engine.startTake({fps, seed})` points all of them at `frame * 1000 / fps` and
`endTake()` puts them back. One private `now()` rather than an argument each,
because five unrelated places in the frame is five chances to pass the wrong
one. `scripts/clockcheck.mjs` proves the inversion: sixty frames stepped in no
real time finish a one-second morph on the virtual clock and move it 0.03 on the
wall clock, with the wall-clock arm as the control.

**Live input is not in a render.** A knob turned or a MIDI message sent during a
render has no frame to belong to, so a render is a take of the board as it
stands. The recorder is the one to use for a performance.

**Take state** is the last piece, and it turns "the same take from the same
starting state" into "the same take". Frame N was a function of N _and of where
the engine happened to be_ at frame zero — the phosphor still on the glass, the
PLL's lock age, the two servos — so two renders with the live loop running
between them came out about 5% apart. `startTake` is one switch over all three
of the things a take needs held: the clock counts frames, everything that rolls
draws from the seed, and the signal path starts where a fresh engine's does. It
leaves the board alone, since the look, the bay and the sources are what a take
_is_.

**The reset zeroes every buffer and texture, not the four that carry state.** A
WebGPU resource is zero-initialized, so zeroing one _is_ the constructed state,
with nothing to be wrong about — where a hand-kept list of which buffers survive
a frame boundary is wrong exactly once, and the symptom is a take that does not
reproduce with no way to see why. It costs one command submission and no frames.

Three things it turned up:

- **A morph in flight was a bug.** Its origin is stamped on the wall clock and a
  take counts from zero, so a render started under one saw `now() - startMs` go
  hugely negative and parked the board on the morph's _origin_ look for the
  whole take.
- **The file had the wall clock in it.** `mp4.ts` stamped `Date.now()` into six
  `creation_time` / `modification_time` fields, so two takes came back the same
  length to the byte with different digests. Nothing reads them; they are zero
  now. Worth naming because it is the shape of fault that survives every check
  short of comparing the bytes.
- **The frame counter is the app's clock too**, so a take rewinding it to zero
  has to hand it back, the same "left as it was found" rule `pauseLoop` already
  follows.

### The encoder and the loop

`useCapture.ts` was `captureStream()` + `MediaRecorder`, which timestamps by
wall clock. It is now `VideoEncoder` with an explicit `timestamp: i * 1e6 / fps`
per frame (`ui/record.ts`) and an MP4 muxer written for the one shape this needs
(`ui/mp4.ts`) — CFR by construction, and indifferent to how long any frame took.
ffprobe reports `r_frame_rate == avg_frame_rate == 60/1`, which is what
constant-framerate _is_ to everything downstream.

A live take in the main app is placed by time instead, on the sound's clock or
the wall clock, with its frames copied off the GPU, so it keeps real time and
its sound. [`adr/0013`](adr/0013-a-live-take-runs-on-the-wall-clock.md) has why,
and what it costs a take's constant framerate.

**A take is written to a file as it encodes, and keeps 4 MB of itself in the
heap.** The payload is the file, and the file is large: 1398x1790 at 60fps
bitrate-caps at 60 Mbps, so four and a half minutes of it is 2 GB. Held as one
array per frame to the end of the take, that is 2 GB of heap — and `new Blob`
copies whatever it is handed, so handing the take over cost twice what it had
already reached, at the one moment it was at its largest. A Safari report of a
tab killed inside `finish` — 261s, 15,160 frames, no encoder error, the page
never hidden — is what that looked like from outside: the tab runs no more code,
so the note the take left in storage is the only trace.

`takeSink.ts` has the two sinks a take can go to.
[`fsacheck.mjs`](../scripts/fsacheck.mjs) measures what a browser offers: a file
sink needs the origin-private file system and `createWritable`, which Nightly
151 has and only the _picker_ is Chromium-only. The file is reserved
`STREAM_HEAD` bytes at the front, the picture is appended as it arrives, and
`close` seeks back to patch in the `mdat` header whose size was not known when
the take began — so `mp4.ts` splits into `mp4Layout`, which is the boxes either
side of the payload, and `mp4Parts`, which is that with the payload in the
middle. Where there is no file to write, the Blob sink rolls the picture into 64
MB pieces and the browser holds it, capped at 3.9 GB because it is holding all
of it. WebKit before 27 gets the Blob sink, because its file stream fails
partway through a take, and the app warns that the take stops after about two
and a half minutes. WebKit's Blob sink is capped at 1 GB because it keeps Blobs
in memory. A browser whose file take failed for a reason other than a full disk
gets the Blob sink for a week.

Two things measurement decided here. **A write per frame costs the engine a
quarter of its frames** — 32.8 renders/s against 44.8 on the Blob path — so the
sink gathers 4 MB and writes that, which is one write every half second at the
bitrate cap (`rectakecheck.mjs`, whose `--flags=takesink%3Dblob` is the other
arm). And **the file outlives the take**: nothing tells the page when a download
has finished reading it, so `sweepTakes` clears what an earlier page left rather
than deleting a file somebody may still be saving.

`ui/render.ts` and `Engine.pauseLoop`/`resumeLoop` own the loop: `renderTake`
stops it, steps the engine, and hands each frame straight to the encoder, so a
take renders as fast as the GPU will go and a slow frame costs the render wall
time and the file nothing. `RenderLoop.stop()` drops a flag rather than
cancelling, deliberately, so two already-scheduled chains each land one more
frame after `pauseLoop()` returns — the render waits two animation frames so
those land before it.

Three things measurement corrected, and three browser faults:

- **No offscreen target for the render.** `new VideoFrame(webgpuCanvas)` reads
  the canvas directly and comes back BGRA and full of picture, so the
  mirror-through-a-2D-canvas hack is gone from the recording path. The blank
  `toBlob` and the silent `captureStream()` are real and still true; the _still_
  grab still needs the mirror. That read is synchronous, though, and costs
  Firefox 16-22 ms per frame at a full-window canvas, which a render stepping on
  its own clock can afford and a live take cannot: a live take copies with
  `copyTextureToBuffer` into a mapped pool (`gpu/frameread.ts`).
- **This did not have to be Chrome-only.** Nightly has `VideoEncoder` and
  reports vp8, vp9, H.264 and AV1 all supported.
- **MP4 rather than WebM was forced.** Resolve does not import WebM at all and
  Premiere needs a plugin, so the container is what decides whether "an editor
  will conform it" is true.
- **H.264 needs even dimensions**, and an ordinary window gives an odd one
  (measured: 440x573). Firefox accepts the `configure` _and_ the `encode`, then
  fails the whole encoder asynchronously on its error callback with
  `NotSupportedError` and nothing naming the size. `record.ts` rounds down and
  crops.
- **Firefox's `decoderConfig.description` is a malformed avcC.** The reserved
  bits the spec fixes at 1 are left clear, and each parameter set carries a
  duplicate of its own NAL header byte. ffmpeg decoded the picture anyway but
  reported `sps_id out of range` on every frame; `normaliseAvcc` rebuilds the
  record.
- **Chrome enforces the AVC level's coded-area cap at `configure`**, so a pinned
  codec string is a bug waiting for a bigger display: level 4.2 allows 2228224
  samples and a 2560x1592 retina window codes as 4096000, so recording did not
  degrade there, it refused to start. `record.ts` computes profile and level per
  recording — see
  [`adr/0008`](adr/0008-record-h264-high-and-mind-the-chroma.md).

`scripts/rendercheck.mjs` is the guard over all of it: two renders of one take
must come back with the same SHA-256, within one browser build.
[`DEVELOPMENT.md`](DEVELOPMENT.md#the-harnesses) describes its arms.

### The Firefox constraint

Firefox stays on the bitmap video path (`directVideoPath` in `core/gpu/env.ts`;
[`DEVELOPMENT.md`](DEVELOPMENT.md) has the state of `importExternalTexture`
there), and `scripts/codeccheck.mjs` measured on Nightly 151 that
`copyExternalImageToTexture` refuses a WebCodecs `VideoFrame` outright,
accepting only `ImageBitmap`, `HTMLImageElement`, `HTMLCanvasElement` and
`OffscreenCanvas`. So the clean decoder path — pull a `VideoFrame`, hand it to
the GPU — routes through `createImageBitmap(frame)` at **1.0 ms a frame against
a decode of 0.53 ms**. Affordable offline, and it means the WebCodecs route buys
frame-exactness rather than zero-copy. (`videopump.ts`'s `direct` mode is the
capability-gated path for browsers where this does work.)

Two lessons from writing that harness, neither about WebCodecs. **It must run
over `http://localhost`, not `about:blank`** — WebCodecs is secure-context only,
so a probe that runs somewhere the app never does answers a question nobody
asked. And **`flush()` per chunk is not "wait for this frame"**: a completed
flush sets the key-chunk requirement again, so flushing after every decode turns
one sequential decode into sixty broken ones. Wait on the `output` callback, and
on `dequeue` as well, or a decoder holding frames for reordering deadlocks a
loop that only listens for output.

### What a desktop shell buys

**Nothing for any of the four items above** — every one is browser-API work that
runs identically in the web app, so an Electron decision is not on the critical
path. Where a shell earns its keep is the boundary either side:

- **Choosing where the file lands.** A take already streams to a file in the
  browser (above); `showSaveFilePicker` is the one part of File System Access
  that is Chromium-only (`scripts/fsacheck.mjs`).
- **Codecs.** A bundled ffmpeg gets ProRes / DNxHR and audio mux. The sharpest
  form of the cost is chroma: the H.264 WebCodecs offers is 4:2:0 only, which
  scores 15.54 dB against a one-pixel chroma source where AV1 4:4:4 scores 43.38
  for fewer bits, and dot crawl _is_ one-pixel chroma
  ([`adr/0008`](adr/0008-record-h264-high-and-mind-the-chroma.md)). That is
  reachable in the browser today; what is missing is `av01` sample entries in
  `ui/mp4.ts`, not an encoder.
- **A pinned Chromium.** Most of `gpu/renderloop.ts` is Firefox/Linux rAF-stall
  archaeology, and owning the runtime deletes that class of problem and restores
  `importExternalTexture`. Against it: per `CLAUDE.md`, Chrome's ANGLE/Vulkan
  backend on Linux reports spurious texture-allocation errors, so that has to be
  spiked first. Tauri is not the option — WebKitGTK has no WebGPU (tauri#6381,
  closed not-planned).

Whatever shell it runs in, an offline render must **adopt the live device, not
create or destroy one**
([adr/0004](adr/0004-never-destroy-a-presenting-device.md)).

## The offline renderer, outside the browser

[`CLI.md`](CLI.md) is the page for someone who wants to use it. This section is
how it is built and what it cost.

`scripts/render/` runs the signal path over a file with no browser in the room:

```
pnpm render in.mp4 out.mov --look='#p=mD.FbQB…'
pnpm render in.mp4 out.mov --preset=wornTape --codec=prores
pnpm render --pattern=bars out.mov --seconds=5 --set=noiseIre:9
```

**It exists because the browser's encoder is what caps picture quality**, and
that turned out to be a harder ceiling than the bitrate ADR 0008 was arguing
about. `scripts/enccheck.mjs` arm 4 measures the app's own input path — a canvas
handed to an encoder, one-pixel alternating chroma, which is what dot crawl is:

| codec through the app's path | RGB PSNR |
| ---------------------------- | -------- |
| H.264 High 4:2:0             | 9.03 dB  |
| VP9 profile 1 4:4:4          | 27.66 dB |
| AV1 4:4:4                    | 42.63 dB |

Measured on Chrome/Linux. On Firefox, which this project develops against, every
one of those arms scores ~10 dB: it declines AV1 4:4:4 and subsamples VP9
profile 1 on the way in whatever profile it was asked for. So the 4:4:4 route
does not exist in the browser this app is built in, and no amount of muxer work
creates one. Here the encoder is ffmpeg, and ProRes 4444 is the default.

Three things about how it is built.

**It runs the app's own `Engine`, not a copy of the pass graph.** A renderer
whose output disagrees with the tab is worse than no renderer, so
`vite.render.config.ts` bundles `core/gpu/pipeline.ts` itself — the one thing
between Deno and that file being that the pass graph reaches its shaders through
Vite's `?raw`, which only a Vite build resolves. `scripts/gpuprof/graph.ts` is
the second copy, and can live with mirroring because it times passes rather than
producing files anybody keeps.

**Deno's WebGPU needed two seams in core and no more.** `OffscreenCanvas` there
supports a real WebGPU context, so `RenderTarget` was already satisfied and
`initGpu` needed nothing. What was missing was a way in and a way out:
`copyExternalImageToTexture` does not exist in Deno, so every source path was
closed (`Sources.setImagePixels` is the same upload one step lower down, on the
`COPY_DST` the slot texture already carried); and a canvas texture comes back
`RENDER_ATTACHMENT` only and cannot be copied out of, so there was no way to see
what had been drawn (`Engine.readFrame`, off `faceTex`, which now carries
`COPY_SRC`). `scripts/render/runtime.ts` supplies the three browser globals the
engine expects — and a `requestAnimationFrame` that never fires is the _correct_
stub, not a placeholder, because an offline render owns the clock.

**Walking the file from the top is the shape the simulation wants.** Frame N is
a function of every frame before it, so there is no seeking, and the argument
that rules out an NLE plugin above makes a command line the natural shape.

Measured on this machine: ~49 fps at 754x480, so a render runs slightly faster
than real time and a minute of footage takes about seventy seconds.

**Audio is part of the correctness here.** `audioBendUs`, `audioLoad` and
`audioIre` drive vertical hold, HV sag and the demodulator's reference, so a
look built over a track and rendered in silence comes back with the artifacts
that should be pumping sitting still — a render of a different board. The proof
is a pair of renders of one look over one clip: with `--audio=none` twice the
files are bit-identical frame for frame, and against `--audio=auto` they differ
at 14.5 dB. The renderer is deterministic, so all of that difference is the
sound.

`--audio=auto` feeds the input's own track in and writes the intercarrier buzz
beside it when the look asks for one; `buzz`, `source` and `none` name the
halves. Two seams carry it, both in `signal/audiostate.ts`:

- **`setAnalysisSource`** supplies what `hear` asks the AnalyserNode for: a
  sample rate, a clock and the last window of samples. Everything after them
  (the peak tracker, the per-line resample, the onset detector in
  `signal/onset.ts`) is the code the live path runs, which is what makes an
  offline render the same instrument rather than a second one.
- **`setBuzzSink`** takes the tap as numbers instead of as sound, before
  `ensureGraph` — an offline render has no AudioContext to build. The buzz comes
  out at `LINES x fps` = 31500 Hz, which is the rate `signal/buzz.ts` produces
  natively rather than a resampling.

What it cannot promise is the same _numbers_ as a live session: a browser hands
the analyser whatever arrived on its own audio clock, where this cuts the window
at the frame the render is on. The offline answer is the more defensible one —
two renders of a take agree, and two live takes never did — but it is not
bit-identical to what the speakers did.

**Every tap has to arrive, or the sound drifts against the picture.** `BuzzRead`
skips a frame when all three staging buffers are still in flight, which is right
live (the audio ring glides over a gap) and wrong in a file, where a dropped
frame shortens the track and slides everything after it earlier. Measured: a
two-second render writes 63000 samples, exactly 31500 a second, so nothing is
dropped — and the renderer says so out loud if the counts ever disagree rather
than writing a track that drifts.

**`--look` takes the link whole and reads it with the app's own parser.**
`parseSessionParams` is what the app boots from, so the CLI gets the same
layering (preset, then `p=`, then `set=`), the same checksum on the packed form,
and the three things a regex was never going to reach: the modulation bay, the
source mode and the seed.

The bay is the one that was a bug rather than a gap. Every demo in the README
carries a `?mod=`, and a routing that never reached the engine rendered the look
at its **resting frame** — a still of a patch that was supposed to wander, which
is the same shape of failure silence was. `toEngineSlots` is the same conversion
`useModSlots` runs each render, so the master amount (`--motion`) and the tempo
lock (`--bpm`) behave as they do in the panel; a render has no tap and no MIDI
clock, so the tempo is whatever the flag says.

Source modes come across for everything that needs nothing fetched — `bars`,
`sweep`, `tv static`, `vhs static`, `synth`, and B switched off. A link naming
one of those renders with no input file at all, which is why one positional
argument is an output and two are a file and an output.

The patterns themselves now live once. `sources/pattern.ts` writes each as
pixels and wraps it in a canvas for the app, because the renderer has no canvas
and had grown its own copy of the bars — a renderer with its own idea of what
bars look like is a renderer whose output cannot be compared with the app's.
`pattern.spec.ts` pins the seven bars, the PLUGE steps and the sweep's rising
grating, since that copy is now shared by every screenshot, contact sheet and
render made against it.

**`--scenes` runs one engine over a list of clips and boards.**
`scripts/render/scenes.ts` checks the list and turns its lengths into frames,
and `render.ts` puts each scene up before the frame it starts on is stepped. The
engine is never rebuilt, so the phosphor, the loops and the PLL carry across a
cut the way they do live. A fault starts early enough that its cut lands on the
scene's first frame, which keeps a cut on the beat whatever hides it.

### The same binary hosts the app

`videoskillet serve` hosts the app from the same executable so that the **Video
URL…** source, which shells out to yt-dlp, works without a clone.
[`CLI.md`](CLI.md#serving-the-app) covers using it, and
[`DEVELOPMENT.md`](DEVELOPMENT.md#video-url-source-a-server-on-the-machine)
covers the bridge and the `videoskillet-bridge` meta tag. Two facts about the
build are recorded only here:

- `deno compile --include` carries `dist/app`, `dist/assets` and the files in
  `public/` the app fetches: about 3 MB against a 100 MB runtime. The landing
  page and the demo reel stay out, which is 12 of dist's 15 MB, so `/` redirects
  to `/app/`.
- The server answers with a tag in the document. A polled endpoint would come
  too late: a module script runs after the head is parsed, so the tag is already
  there when `modes.ts` evaluates and the source lists stay plain constants.

## Out of scope

- **Tracks and a scrubbable playhead.** Frame N depends on every frame before
  it, so there is no seeking to the middle of a piece to look at it.
- **ffmpeg.wasm anywhere in the live path.** It is a transcoder, not a player.
  Concatenating clips with it means re-encoding ahead of time (stream-copy needs
  every clip to match codec, resolution and timebase), losing live cut points,
  and stacking codec damage _upstream_ of the signal path. `scripts/clips.mjs`
  shells out to native ffmpeg offline, which is where it belongs.
