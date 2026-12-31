# Optimizations

Why the render path looks the way it does. [`ARCHITECTURE.md`](ARCHITECTURE.md)
draws the path itself, and [the FAQ](FAQ.md#how-does-it-actually-work) is the
one-page version of what a pass is.

One frame is 477,750 f32 samples (910 × 525) through up to forty-five compute
dispatches, sixty times a second, and six of those passes are FIR filters 33 to
63 taps wide. That budget is the reason for everything below. Every built-in
preset lands **3.3–5.4 ms** against a 3.3 ms always-on floor, and the headroom
exists because the expensive things are gated, tiled, tiered, or not dispatched
at all.

How to take a measurement is [`DEVELOPMENT.md`](DEVELOPMENT.md) › Measuring
performance. This page is what the measurements decided. Every millisecond here
was taken on the dev box — a WX 3200 under Firefox Nightly / Linux — best-of
over interleaved runs, in August 2026, except where a section says otherwise.
One machine on one day: read them for their ratios and their signs rather than
their third digit, and re-derive before building on one.

## What a frame costs

In order of what actually moves the number:

- **Dub generations × colour-under** is the big multiplier: `channel` +
  `underDown` cost ~1.4 ms per generation, so worn tape runs 3.3 → 6.5 ms from
  one generation to four.
- **The CRT beam spot's wide tiers** cost ~1.8 ms on the presets that push
  `crtSpot` past a pixel; at the 0.6 px default the tap table is small and the
  pass costs ~0.2 ms.
- **`crt_face`'s bloom + halation gather** is ~0.30 ms of a 4.90 ms frame
  ([Tiering](#tiering-because-tap-count-is-the-only-lever)).
- **Per-source feed snow** ~0.9 ms per engaged feed.
- **The loose tape** costs ~3.0 ms while it is pulled and ~2.2 ms while the old
  recording is up, because each hears two FM carriers at twice the sample rate.
  At rest it only records, for ~0.1 ms. The tripped switch is ~1.2 ms on a hit
  and ~0.05 ms at rest. These four are GPU timestamps from December 2026. The
  lab's loops leave the tape little rest: counting the frames each pass runs on,
  the patch averages 3.5 to 4.5 ms.
- **The camera's beam pull and sticky picture** cost ~0.19 ms and ~0.09 ms in
  `compose` over a running camera loop, and nothing at zero (gpuprof, December
  2026). The pull reads the lens once per colour tube. The orthicon halo belongs
  to the luma tube alone, so with the pull on it is gathered once for all three,
  which took the living cells preset's `compose` from 0.87 to 0.55 ms.
- **The deck display** (`osdSync`, `osd`) ~0.03 ms with its word up (0.016 and
  0.012 ms in gpuprof, December 2026), and ~0.09 ms during the blue background,
  which rewrites the whole raster on house timing. `osdSync` finds the sync edge
  only on the lines the word covers: measuring all 525 cost 0.064 ms.
- **The program bus's cable** (`cable`) ~0.1 ms with a cable fault set, plus a
  1.9 MB copy of the line into `compB` for the termination's echo, and nothing
  without one. Inside `timebase` its faults had cost 0.015 ms (0.118 ms against
  0.103 ms in gpuprof, December 2026); the pass of its own costs 0.097 ms.
- **The true-waveform B chain** (`encodeChromaB → encodeCompositeB → mixB`)
  totals ~0.9 ms engaged, and dispatches nothing idle.

The keyer, the synth and the strobe sit behind uniform branches, and the
branches hold: the whole feature set against its parent revision lands 4.52 ms
both sides at stock, with no separable difference. Engaged, the chroma keyer
costs ~0.07 ms, `synthOver` ~0.01 ms for a full `videoSynth` per pixel, and the
strobe nothing at all — a uniform multiply in `decode`, ON and OFF both 4.55 ms.

## The rule: ablate before you optimize

Delete the thing and measure the frame without it. That number is the upper
bound on any optimization of it, and it is usually smaller than it looks.

The rule exists because three plausible optimizations were built here and
measured **exactly flat**: the filter bank moved from a storage buffer to a
uniform, a Chebyshev recurrence replacing the heterodyne phasor walk in
`under_down` and `channel`, and a one-shot bake of `crt_face`'s grain field. The
FIR passes are not ALU-bound on this hardware, so arithmetic saved inside them
rides in idle slots — which is not knowable from reading the shader, hence
[ADR 0007](adr/0007-the-fir-passes-are-not-alu-bound.md) rather than a comment.

The grain bake has since been re-measured and landed: per-pass timestamps put
the hashing at 0.115 ms of a 2.29 ms stock frame, a tenth of a millisecond
whole-frame wall clock could not separate from its own bimodal noise. The mottle
is fixed to the glass, so `grain_bake.wgsl` writes it once at engine
construction into an r32float texture and `crt_face` reads a texel. The verdict
stands where it was drawn, inside the FIR loops; `crt_face` is a per-pixel ALU
pass, and there the arithmetic was the cost.

The engine compiles the signal path's 25 compute pipelines with
`createComputePipelineAsync`, all at once in `Engine.create`, before the
constructor builds the pass graph. The two video blits and the present pipeline
are still created synchronously. An August measurement had ruled this out. It
timed the synchronous calls at 9 ms on the main thread, which cannot see
compilation in the browser's GPU process, and the async arm ran against a live
render loop, so it mostly measured promises settling a frame late. The gap from
`gpuSession` to `start` in the session trace covers the whole build, compile
included:

| browser (Linux dev box) | startup, sync compile | startup, async compile |
| ----------------------- | --------------------- | ---------------------- |
| Chrome, first load      | 8.6 s                 | 5.8 s                  |
| Chrome, reload          | 7.9 s                 | 5.3 s                  |
| Firefox Nightly         | 0.22 s                | 0.24 s                 |

A visitor on Chrome for Windows waited 17 s for the synchronous compile, and the
hang watchdog scored that wait as a GPU hang until the render loop moved to
start after the compile. Run a startup measurement from the session trace in
both browsers, because a main-thread timer cannot see what the GPU process is
doing.

A browser that loses its GPU during this compile makes the next one a shader at
a time (`src/core/gpu/compileorder.ts`), because an OPPO A18 (Mali-G52) lost its
GPU process on every load while all of them compiled together. In headless
Chrome on the Linux dev box that takes 2.5-2.6 s against 1.3-1.9 s.

## What per-pass timestamps found

`scripts/gpuprof` times each pass on the GPU's own counter, headless. Its first
pass over the stock frame, GPU ms:

| change                                            | pass            | before | after | frame       |
| ------------------------------------------------- | --------------- | ------ | ----- | ----------- |
| RGB→YUV folded into `encodeComposite` (source A)  | encodeYuv       | 0.23   | —     | 2.29 → 1.94 |
|                                                   | encodeComposite | 0.22   | 0.16  |             |
| phosphor grain baked once (`grain_bake.wgsl`)     | crtFace         | 0.57   | 0.45  | 1.94 → 1.82 |
| feedback camera gathered only while patched in    | compose         | 0.124  | 0.071 | 1.82 → 1.77 |
| halation tiered to 8 taps below `crtHalation` 0.2 | crtFace         | 0.45   | 0.33  | 1.77 → 1.66 |

Confirmed in the app with `perf.mjs`: stock went **4.17 → 2.88 ms/frame**
best-of. That is more than the profiler's 0.63 ms of GPU time, which says the
7.6 MB buffer round trip cost the browser's queue more than it cost the card.
The first three are bit-exact. The fourth changes a pixel by at most 3/255, as
[Tiering](#tiering-because-tap-count-is-the-only-lever) measures. Every one is
of the form _do less_ — a pass not dispatched, a buffer not written, a gather
not run, a fetch not made.

A second pass went after the looks rather than the floor, ranking the hot passes
over a sweep of every preset. Each fix is bit-exact except where it says
otherwise.

| change                                                                              | look                      | pass    | before | after |
| ----------------------------------------------------------------------------------- | ------------------------- | ------- | ------ | ----- |
| B's three encoders read its texel; `encode_yuv.wgsl` deleted                        | dirtyMix + PiP            | frame   | 2.80   | 2.32  |
| colour-under tile staged behind the Y/C delay (was 55 storage taps, a deviate each) | colourLate + chroma noise | channel | 2.99   | 0.62  |
| FM fold's decay tabled per workgroup                                                | fmFold                    | channel | 1.43   | 1.23  |
| FM fold staged ahead of the luma FIR, its overrun tabled per source sample          | fmOverdev 1               | channel | 0.99   | 0.82  |
|                                                                                     | overDeviatedWhite         | channel | 1.31   | 1.23  |
| flywheel and HV sag walked in two waves                                             | fullCollapse              | sync    | 0.31   | 0.14  |
| gun cutoff + gamma applied where decode writes the screen (not exact)               | lightThatStays            | crtFace | 1.75   | 0.74  |
|                                                                                     | misconverged              | crtFace | 1.43   | 0.67  |
|                                                                                     | nightMonitor              | crtFace | 1.39   | 0.59  |
| saturation applied to each gather's result, not each tap                            | stock                     | crtFace | 0.36   | 0.32  |

The gamma one is the trade. `crt_face` was running the beam transfer per tap —
three `pow` a tap across spot, bloom and halation, a millisecond a frame on a
look with all of them up. `decode` now applies cutoff and gamma as it writes
`outTex`, sRGB-encoded so the byte keeps fine steps where gamma pushes the light
(an `rgba16float` store was tried first and halved the sampler's rate, giving
back most of the win). Gamma looks change at hard edges, where a tap between two
pixels now interpolates light rather than drive — lightThatStays mean 0.13/255,
misconverged mean 0.43 concentrated in the SVM notch. Invisible at 1×, and a
millisecond. Confirmed in Firefox with `perf.mjs`: stock 2.88 → 2.50 ms/frame,
lightThatStays 4.18 → 2.57, colourLate 3.03 → 2.56, fullCollapse 4.18 → 2.82.
The sRGB byte has since become the screen's one format
([ADR 0014](adr/0014-the-screen-is-light-in-srgb-bytes.md)): `faceTex` holds
light the same way, and `present` and `compose` read it through the same kind of
view, so the whole screen stage works in light at 8-bit bandwidth.

Three arms were reverted.

- **Spreading the per-line serial passes one lane to a workgroup**, so the
  scheduler could interleave 525 of them across every SIMD, was **twice as
  slow** — the wave64 lockstep had been issuing those loads efficiently and
  workgroup launch dominated. `sync_measure` has since taken a workgroup per
  line with all 64 lanes sharing the line's scans, which is faster
  ([Splitting one line's scan](#workgroup-memory-does-six-different-jobs-here)).
- **Tabling the FM fold's per-source threshold noise** alongside its decay cost
  0.2 ms at stock, where none of it runs; a padding array of the same size cost
  nothing, so it is not shared memory. The compiler does something with that
  table the profiler can see and the source cannot. The fold has since moved
  ahead of the luma FIR, where it stages its own tile and tables how far each
  source sample overruns its threshold, hash included. That table measured 0.311
  → 0.305 ms at stock, so whatever cost 0.2 ms did not come back.
- **Staging `sync.wgsl` into workgroup memory** was 0.174 → 0.166 ms, bit exact
  and not worth the shared memory ([The one serial pass](#the-one-serial-pass)).

## Skipping dispatches is the largest optimization here

Every optional pass carries a `when()` predicate over the controls, and
`renderFrame` skips the whole compute pass — encoder, bind group and dispatch —
when it returns false. An idle feature costs nothing rather than costing a
uniform multiply by zero.

[What a frame costs](#what-a-frame-costs) has what the gates are worth.

Gating inside a shader gets the same treatment when a pass is already running.
`crt_face`'s bloom and halation each have a loop and a gate of their own, so a
look with bloom up and halation down skips the sixteen-tap gather over the
15-pixel disk; one shared gate cost 0.12 ms of a 4.87 ms frame. `compose` had
the same shape with the feedback camera: the seven-tap lens gather, the vignette
and the sensor curve ran for every pixel and were mixed in at `fbMix` 0 — gated,
0.124 → 0.071 ms at stock.

`compose` also wrote zeros to the pickup tube's target for every pixel of every
frame the tube controls sat at zero, 2.9 MB a frame, so that raising a control
later read no stale charge. By December 2026 the pass had grown to 0.217 ms at
stock, and 0.13 ms of that was the write. `renderFrame` now issues one
`clearBuffer` on the frame the tube goes idle, and the pass measures 0.088 ms.

That change and the two to the sync passes below
([Splitting one line's scan](#workgroup-memory-does-six-different-jobs-here),
[The one serial pass](#the-one-serial-pass)) took stock 2.18 → 1.79 ms in
gpuprof. Confirmed in Firefox with `perf.mjs`, two interleaved rounds: 2.517 →
2.292 and 2.517 → 2.283 ms/frame.

The largest single saving was deleting a pass that only handed a buffer on.
`encodeComposite` and B's three consumers read the source texel, a quarter the
bytes of the vec4-per-sample buffer `encode_yuv` wrote, and the first table in
[What per-pass timestamps found](#what-per-pass-timestamps-found) has what it
saved.

The cost of this design is that a gate can be forgotten. A per-source fault the
gate does not know about dispatches no pass and looks like a shader bug;
`feedgates.spec.ts` catches it ([`ARCHITECTURE.md`](ARCHITECTURE.md) › Pass
order).

## The raster is the data structure

The signal is one flat `array<f32>`, allocated once, never read back to the CPU.
Sample `s` of line `row` is index `row * 910 + s`, and that is the whole address
scheme: no textures, no strides, no per-row objects.

Sampling at exactly 4 × F_SC is what makes the rest cheap. The subcarrier lands
on a four-phase lattice — (0,1) (1,0) (0,−1) (−1,0) — so `carrier(n, frame)` is
`n & 3` and two selects, with no trig and no accumulated phase error. 910
samples per line is 227.5 cycles, which gives the 180° line alternation for
free, and 525 lines gives the frame alternation, both out of `n mod 4` rather
than out of bookkeeping.

The decoder's demodulator takes that further. At every tap, exactly one of the U
and V multiplies is against a zero, so `demodAt` throws half the arithmetic away
before doing it: taps sum into **four buckets by `k mod 4`**, and the lattice is
applied once at the end as a rotation of those buckets onto (U, V) instead of
per tap. The loop is unrolled by four into a `vec4f` accumulator; the odd tail
uses `select` rather than a dynamic vector index, which would spill the
accumulator to scratch for the sake of up to three iterations.

A comb set forms luma from the same staged tile: `takeoffAt` runs the comb's
line difference through the 21-tap takeoff bandpass. The band is centred on the
subcarrier, so at 4x fsc every odd tap is zero, and the loop reads eleven
samples against six coefficients. It adds 0.02 ms to `decode` in either comb
mode (0.39 to 0.41 ms on the WX 3200) and nothing on the trap.

## Workgroup memory does six different jobs here

Thirteen shaders stage something in `var<workgroup>` before they barrier, and it
is worth knowing which of six things each one is doing, because the reason
decides what may change.

**Halo tiling, so a FIR reads storage once per sample rather than once per
tap.** Seven passes filter the waveform (`encode_composite`, `encode_chroma_b`,
`feed_cable`, `chroma_extract`, `under_down`, `channel`, `decode`), and each
stages its own 64-sample span plus a **32-sample halo per side**, barriers once,
and filters out of shared memory. The kernels in the bank run 21 to 63 taps,
inside the 65 a 32-sample halo allows. `decode` sizes its own halo: the demod
slot's 31-sample half-width plus the eight samples `chromaCoarse` interpolates
across, so 39. `feed_cable` sizes its halo to the chroma bandpass alone, 27
samples, plus the termination's five-sample echo, and stages the halo only on
the frames a chroma pin or an open line needs it.

**The feed is two passes because some Adreno drivers refused it as one**
(`VK_ERROR_UNKNOWN`), and the driver gives no reason. Two guesses are acted on,
and no phone has confirmed either.

- **Size.** The single shader came to 410 KB of inlined SPIR-V, the largest in
  the engine, and the Adreno 7xx that refused it built `mix_b` at 322 KB. Most
  of it was the deck half, inlined three times to stage the halo the cable half
  reads. `feed_deck` writes the deck half to a buffer once per sample and comes
  to 133 KB, and `feed_cable` stages it from there and comes to 73 KB. An Adreno
  610 built a version of the single shader about twice that size, so this is not
  a limit every Adreno driver shares.
- **A barrier inside a branch.** The single shader was the only one with a
  `workgroupBarrier` inside an `if`. `feed_cable` now has it at the top level.

Both cases of this error that other projects have traced on Adreno 7xx came down
to one construct in a small shader
([vello 1957](https://github.com/linebender/vello/issues/1957),
[aerogauge-recomp 61](https://github.com/alondero/aerogauge-recomp/pull/61)). If
a report names `feed_deck` or `feed_cable`, look for a construct in that half
before making it smaller. The engine starts without the feeds when a driver
refuses either half, with the faults on A or B alone switched off.

`feed_deck` reads the tape through a four-step loop (`tapeBetween`) where the
other passes write their four reads out, because each read inlines the
scrambler. The loop costs about 0.08 ms a frame while a deck is paused or
searching.

The 64-thread width was measured rather than assumed. Staging costs
`(TILE_WG + 64) / TILE_WG` loads per output, so wider workgroups re-stage less —
but 64 and 128 land within noise of each other and **256 is ~8% slower**. The
halo traffic is not the bottleneck, so the width stays where scheduling
granularity likes it.

`decode`'s tile is where the row-uniform invariant comes from
([`ARCHITECTURE.md`](ARCHITECTURE.md) › Performance).

**Sharing a deviate that is expensive to draw.** Snow is one Gaussian deviate
per sample, and the 1-2-1 band-limit over it reads each neighbour's deviate —
every thread's neighbour is some other thread's centre, so generating per-thread
draws each deviate three times. `gauss()` is Box-Muller, two hashes plus a log
and a cos, which makes that the most expensive redundancy in the pass. `channel`
and `feed_cable` both stage `TILE_WG + 2` of them instead. The quadrature arm
for `channel`'s Rician envelope detector is staged only while `rfSnow` is on.

**Hoisting a per-workgroup constant out of a per-sample loop.** `fb_composite`'s
resonance is a network — one set of component values, not a different one per
sample — so its 33 taps and its normalizer are functions of two controls alone.
Building them inside the tap loop cost 33 `cos` and 33 `exp` at every one of the
raster's 477,750 samples to arrive at the same 34 numbers each time. One thread
designs the filter and everyone else reads plain coefficients: **66
transcendentals per workgroup rather than per sample**, worth 3.22 → 3.06
ms/frame. The summation order is untouched, so this is not an approximation —
`pixdiff` reads max 0 over 200 frames of a live sub-unity loop, which is the
strictest check available on that pass because a one-bit error would compound
every lap.

Hoisting into workgroup memory sets one trap, and it is a correctness trap
rather than a performance one: **the predicate sits ahead of the bounds
return**, since every invocation in the workgroup has to reach the barrier and
910 samples do not divide by 64.

`channel` tables the FM fold's 31-tap decay the same way.

`decode`'s vertical retrace tables its flyback lines per row. Each of up to 54
candidate lines needs a bend, an EHT and three or four timing loads that depend
on the row alone, and each pixel recomputed all of them. The workgroup now
stages them ahead of the barrier it already has, and marks the lines whose
height cannot come within a row of this one: the chord between a line's two ends
plus the most the swing can bow over that span, from the bound on its second
derivative. Pixels skip the swing's `exp`, `cos` and `sin` for every marked
line. With `retraceLines` up, `decode` went 1.73 → 0.90 ms in gpuprof,
pixel-exact across ringing, folded and bent scans.

`crt_face`'s disk taps are the same move made at compile time: golden-angle
direction × radius plus the beam gaussian weight, tabulated as constants.
Computing them in the tap loop cost a `cos`/`sin`/`sqrt`/`exp` apiece — about 64
transcendentals per pixel, and the single most expensive thing in that pass.

**Sharing an overlapping history window.** `line_analyze`'s chroma AGC lag walks
an RC window up to 97 lines deep, and consecutive rows walk almost the same one
— so measuring per consumer re-gated the same burst up to 97 times over. A
workgroup of 64 rows needs 64 + span measurements between them, which is two or
three gates per thread instead of ninety-seven, and the staged count follows the
span rather than the ceiling. The RC weights stage the same way for the same
reason: they are a function of `k` and the time constant, identical for every
row in the frame. The gate and the summation order are unchanged, so `pixdiff`
reads max 0 here too.

`line_analyze` is also the one place here where the win is **latency on an idle
GPU** rather than throughput: 525 threads in 9 workgroups is a narrow dispatch,
so the redundancy was never competing for occupancy.

**Walking the frame a line at a time.** Each line of `line_loop` needs the one
above it finished, so the pass is one workgroup with a barrier a line. It holds
two lines in shared memory, one to read and one to write. Reducing the line to a
U and V per subcarrier cycle first makes it 228 values, which fits one lane
each, and turns the delay's hue rotation into a rotation of that pair.

**Splitting one line's scan across the lanes.** `sync_measure` used to give each
line one lane, which walked 189 five-tap windows for the line's deepest
excursion and up to 870 more hunting the sync edge once the gate had opened. A
lane on this card takes about 300 ns a loop step whatever the step does, so the
pass cost what its longest lane cost. It now dispatches one workgroup per line.
Each of the 64 lanes takes every 64th window of the excursion scan and its own
stretch of the edge hunt, stages what it found, and lane 0 reduces the 64
results. Both reductions are a minimum, so the result is exact. At stock the
pass went 0.229 → 0.092 ms in gpuprof (December 2026), pixel-exact. On
`scrambledChannel`, whose gate opens to the whole line, the median went 0.72 →
0.21 ms.

The AC-coupled separator's first harmonic is a sum, and each lane now adds its
own taps before lane 0 adds the lanes, so the rounding differs from the serial
sum. With `syncSlicer` 2 the pass went 0.274 → 0.101 ms. A stock picture under
that separator came out pixel-exact, and `scrambledChannel`, which never locks,
differed by a mean of 0.12/255 after 120 frames. Staging every tap and summing
them on lane 0 in the old order was exact and measured 0.28 ms, because the
228-step sum is itself one lane's walk.

The random fields underneath all of this are hashed from the global sample index
rather than carried as state, which is what lets overlapping halos, Y/C-delayed
reads and the staged tile all agree on the same deviate for the same sample
without communicating.

## Filters are designed on the CPU, and rebuilt as rarely as possible

`signal/filters.ts` designs every kernel in the path from real frequency specs —
windowed-sinc, Blackman, unity DC gain — and uploads them as taps in one buffer
with a fixed 64-tap stride per section. Nothing in the signal path is an ad-hoc
blur, which is what makes the physical-units convention hold end to end.

Designing a bank costs a CPU pass over five kernels, so `filtersDirty` decides
when. Only five control keys touch it (`encChromaMHz`, `demodMHz`, `chromaTail`,
`lumaMHz`, `lumaPeak`), and each of the three systems that can move a control
per frame has a rule about them:

- **Modulation** may route to them, because a deliberate patch that rebuilds the
  bank every frame is a legitimate thing to ask for. Hanging it off an authored
  preset is not, and `presets.test.ts` forbids that — an authored look would
  otherwise ship sixty bank rebuilds a second to everyone who loaded it.
- **Morph** steps them in `COARSE_STEPS` (32) notches rather than sweeping them,
  since a morph moves all five at once and would otherwise be the cheapest way
  to buy those sixty rebuilds.
- **The stab gate** marks dirty on the two edges of a cycle and on **no frame in
  between**. Every frame inside one half holds the same values, so the bank
  designed on the way in is still right. Marking each frame instead is a FIR
  redesign at the frame rate; at 2 Hz the edges cost four rebuilds a second.

## Uniforms are generated, packed once, and copied on the GPU timeline

[`ARCHITECTURE.md`](ARCHITECTURE.md) › Params are generated covers `PARAM_DEFS`.
Packing writes into one reused `ArrayBuffer` scratch and issues one
`writeBuffer` per frame.

Dub generations are where that pays off. Each extra generation is an independent
playback pass needing its own gen seed and its own time-base walk, and the frame
stages all of them up front into `genParamsBuf`, then moves them into the live
buffer between generations with `copyBufferToBuffer` — on the GPU timeline,
inside the same command encoder, rather than re-encoding or waiting. Only one
`u32` differs between slots, patched at `GEN_OFFSET`. The frame's own params sit
in slot 0 and get copied back before the receiver runs, because the loop
otherwise leaves every pass below reading `gen = gens - 1`.

The per-source feeds reuse the same trick sideways: each source's faults are a
second `Params` buffer bound to the same shader, so the mechanism is written
once. Read the `packFeed` trap in [`ARCHITECTURE.md`](ARCHITECTURE.md) before
adding a fault.

## Tiering, because tap count is the only lever

`crt_face`'s bloom and halation gather is ~0.30 ms of a 4.90 ms frame, 6%,
measured by deleting both loops outright. Cost is **linear in tap count at
~0.0094 ms/tap and does not care about radius** — dropping eight taps saves
0.083 ms whether they sit on the 3.5-pixel bloom disk or the 15-pixel halo one,
measured as separate arms and indistinguishable.

So there is no locality win hiding in this gather and no superlinearity to
exploit. Both spreads tier the tap count instead of restructuring the sampling,
and each tiers on whatever decides visibility for it:

- **The beam spot tiers on radius.** A sub-pixel gaussian reaching the glass
  through the bilinear sampler is fully captured by a few taps, and the 0.6 px
  default was paying for sixteen. Wide settings cost ~1.8 ms; the default costs
  ~0.2 ms.
- **Bloom tiers on strength**, because its disk is a fixed 3.5 px and what
  decides whether sixteen taps are visible is how hard the result gets
  multiplied in. Against a pinned frame, 8 taps differ from 16 by at most 3/255
  at the 0.2 default and 8/255 at 0.6, with under 0.03% of pixels off by more
  than 4 — and by 18/255 at 1.0 and 65/255 at 3.0, where it does show. Nearly
  every preset sits at 0.6 or below; the two that lean on bloom keep the full
  disk. Worth 0.083 ms.

- **Halation tiers on strength too**, below `crtHalation` 0.2: eight taps on the
  15 px disk instead of sixteen. Against the full disk the face differs by at
  most 4/255 at the 0.15 default with 0.23% of pixels off by more than one
  level, 6/255 at the tier edge, and the amplified diff is a faint band along
  hard edges with no pattern in flat picture. Every authored preset sits at 0.3
  or above and keeps the full disk. Worth 0.12 ms — the single largest cost left
  in `crt_face` at stock.

- **The chroma demod tiers on its own length.** The kernel grows as `demodMHz`
  falls (`filters.ts`, `demodKernel`), so the bank slot holds 63 taps while the
  0.6 MHz stock kernel fills only 41 of them. `decode` runs a 41-tap loop and
  stages the matching halo whenever `demodReach` fits in it, and the full 63
  otherwise. Stock is bit-exact to the old fixed 41 taps and costs what it did,
  0.39 ms; a narrow band or any chroma trail costs 0.45 ms. A loop bounded by
  the uniform alone measured 0.46 ms at stock, worse than the full 63, because
  its trip count stops being a compile-time constant and the loop no longer
  unrolls.

All four thresholds are hard steps, so sweeping the control through one pops the
result by that difference. That is the trade, written down beside the step that
makes it.

## The one serial pass

`sync.wgsl` runs three 525-iteration loops, the PLL flywheel, the HV sag and the
frame's sums, each on a single lane. The first two have to be serial — each
line's value depends on the previous line's — and `sync_measure` already scanned
the waveform in parallel, so these lanes only run the recurrences over those
measurements. The loops are independent of each other, so a workgroup of 192
puts them in different waves and the scheduler runs them side by side. Splitting
the sag from the flywheel took a look with the sag up 0.31 → 0.14 ms.

The sums are the beam load, the sync depth, the deepest excursion and the
found-edge counts that the AGC, the DC restorer, the beam limiter and the iris
read once a frame. None of them reads the oscillator, but they had accumulated
inside the flywheel's loop, where seven running totals and a second load a line
doubled its cost. On a lane of their own, in the same order, they took stock
0.308 → 0.174 ms and the AC-coupled separator 0.373 → 0.202 ms in gpuprof
(December 2026), pixel-exact.

It measures fine at 60 fps, but it is the one pass in the app that cannot scale.
Staging the measurements into workgroup memory and prefetching the next line
both measured within 5% of the plain loop (0.17 ms at stock), so the cost is a
single lane issuing a dependent recurrence at roughly 300 ns a line. A loop that
only loads a measurement, clamps and stores still measured 0.162 ms, so 0.17 ms
is the floor for 525 steps on one lane. Shortening the serial path is the only
way to make it cheaper: a sum that does not read the recurrence belongs on
another lane, and a fourth per-line recurrence should be a parallel prefix scan.

## The one readback

`buzz_tap` leaves 525 line measurements on the GPU per frame and the sound
detector needs them on the CPU. That is the app's only steady-state GPU→CPU
readback. It never blocks, and it runs only while the buzz or the impulse
crackle is audible, which takes the Audio stage's switch as well as a level or
an impulse rate.

`mapAsync` resolves a frame or two after submit, so a buffer copied into cannot
be mapped, read and reused within one frame — hence a pool of three. **When
every staging buffer is still in flight the frame is skipped**, which is the
whole trick: the audio side is a ring with a rate servo and glides over a
missing frame, whereas a stall here would show up in the picture. The flush runs
after the submit that carries the copy and is never awaited, and the drive is
re-read on arrival rather than captured at copy time, so letting go of the
slider stops the sound next frame instead of playing out what was in flight.

A frame or two of latency is deliberate. Buzz is a rasp; nobody can hear 30 ms
of sync error on one, and paying for tighter would mean blocking.

## Getting pictures in

Input staging is the one place where the cost lands on the rAF loop rather than
on the GPU, and two playing clips cost more live frame rate than the heaviest
preset does.

**Off-thread decode and scale.** `createImageBitmap` takes the crop rectangle
and the target size together, so the decode, the resize and B's centred 4:3 crop
all leave the main thread in one call. Source pictures are capped at a 1536 px
long edge with aspect preserved. `resizeQuality` is deliberately `'low'` — it
matches what `drawImage` always did, and the chain resamples to a 754-wide
raster and then damages it thoroughly, so nothing downstream could tell a better
filter apart.

**Don't decode a frame that isn't there.** The pump dedups on `currentTime`, so
a 30 fps clip under a faster loop is decoded once per source frame rather than
once per render. Firefox advances `currentTime` about 23 times a second on a 30
fps clip, so about 23 of its pictures a second reach the engine.

**Zero copy where the browser allows it.** Where the device has
`importExternalTexture`, `blit_ext.wgsl` samples a slot's fresh video frame
straight off the browser's decoder into the slot texture, replacing the bitmap
path's per-frame CPU decode/resize/upload. The import happens inside the frame
that submits it, because an external texture expires with the task that imported
it — the pump only parks the elements. The 230-290 ms of script per second that
two clips cost on the bitmap path, and the 37 ms/s they cost here, were measured
in Chrome.

Firefox stays on the bitmap path, which `directVideoPath` in `env.ts` decides
from the user agent, and `#vidbitmap` forces it anywhere. Firefox 144 ships the
method on Windows and macOS, and Nightly has it on Linux behind
`dom.webgpu.external-texture.enabled`. With that pref on, Nightly 151 on Linux
exposes the method and then rejects `texture_external` in `blit_ext`
("Capability TEXTURE_EXTERNAL is required"), so the engine never paints.
`#vidext` puts a Firefox session on the direct path for measuring it. Firefox
should take the direct path by default on a platform only after a measurement
there shows a gain.

## Pacing is a separate problem from throughput

The batch number is the GPU saturated. What a user sees is the rAF loop, paced
by the display, and the display steps it in jumps rather than sliding — 48 → 24
on the dev panel.

`frameLock` trades rate the display was stepping anyway for a cadence that holds
still: it renders every Nth refresh and **submits nothing in between**. A held
re-present was tried and is worse — it made Firefox's scheduler slow rAF
delivery itself.

The `auto` position (`gpu/framelock.ts`) decides from the loop's own cadence,
and its constants encode platform lessons that deserve tests rather than
rediscovery. rAF delivers catch-up callbacks milliseconds apart after a stall,
so any floor trusting the fastest interval reads every normal frame after one as
a miss; a percentile floor fails the other way, reading a window where most
frames miss as steady-slow. What survived is judging each window on **the spread
of its own intervals**: p75 against p25 × 1.5. A loop keeping any rate shows p75
≈ p25, and a loop wavering between vsync steps shows p75 near double p25,
because a skipped vsync doubles the interval. The spread is the stutter the eye
objects to, and it needs no absolute refresh estimate, so 48, 60 and 144 Hz
panels all work. A window that is slow but **steady** deliberately does not
engage — the lock has nothing to trade there. Divisor changes get a grace
window, because Firefox re-paces rAF between vsync and a ~60 Hz software tick
depending on whether refreshes present, and the handover would otherwise score
phantom misses against the mode that just started. Failed probes back off to a
minute.

**Other programs on the machine spread the intervals too, and the lock cannot
steady those.** With the load average between 20 and 32 on 16 cores, the lab's
feedback page kept 45 to 48 fps on the 48 Hz panel between bursts of about a
second. One burst used to halve the rate for 4 seconds, and each probe that met
another burst doubled that, up to 64. In one stretch rAF delivered 36 refreshes
a second and the lock drew 23 frames. So the lock takes two uneven windows in a
row to engage, and once engaged it is judged on the intervals between the frames
it draws: if those are uneven as well it lets go and stays off for 20 seconds
(measured 2026-12-28).

**A discrete GPU presenting through the integrated one paces unevenly by
itself.** The dev laptop is PRIME: the UHD 630 drives the 47.89 Hz panel. With
Firefox presenting WebGPU from the WX 3200, a bare clear-screen page ran a p99
interval of 57 ms, where the same page on the UHD 630 held vsync, and `auto`
reads that spread as load and locks down even on static bars at 10% GPU. The
app's own stalls over 70 ms are a separate cost, still unlocated: the bare page
never ran an interval that long (measured 2026-09-17).

## The main thread

**Does React cost this app frame rate? No, and that is measured.** On the built
app with every stage unfolded — 230 sliders, 4,434 DOM nodes — a ten-second idle
profile attributes **0 ms** to React. Holding a slider down at 60 pointer moves
a second, which is the one thing in the app that asks React for work at anything
like frame rate, holds **59 fps at 82% idle** with React's share about **0.45 ms
of 16.6**. `scripts/cpuprof.mjs --scenario=drag` is that measurement; re-run it
rather than citing this paragraph. Two things will tell you otherwise, and both
have: a dev build measures React's development machinery (43% of the thread in
`jsxDEV` and friends), and frame rate is the last thing to move, because the
loop is vsync-capped.

Everything that has cost frame rate here has been other work on the same thread
— a render-loop probe spinning at 8 kHz, a per-frame object copy, and a
21,420-read preset scan inside a render body. The design that keeps React out of
the way is [`ARCHITECTURE.md`](ARCHITECTURE.md) › _The React layer_.

Anything else per-frame on this thread competes with the render loop too, so the
per-frame path avoids allocating and the drag paths coalesce their writes.
`glide` writes into `controls` in place rather than returning a fresh
two-hundred-key object every frame. `emit()` walks its listener set live rather
than over a defensive copy, which is safe regardless because `Set` iteration
skips an entry deleted before it is reached. And storage and history writes are
debounced out of the drag — a synchronous `localStorage` write per frame of a
drag is paid on the thread feeding the GPU.

### What a CPU profile found

Sampled under Chrome's CDP profiler on the production build, macOS, August 2026.
This one names its box and browser because the largest thing in it is a browser
difference that would have read as zero on Firefox.

| what                         | before  | after   |
| ---------------------------- | ------- | ------- |
| main thread per frame (task) | 4.26 ms | 0.83 ms |
| of which the drain probe     | 3.6 ms  | 0.02 ms |
| `LineState.update` at rest   | 86 µs   | 23 µs   |
| `renderFrame`'s own time     | 96 µs   | 19 µs   |
| idle, all 230 rows mounted   | 72%     | 94%     |

**Frame rate said none of this.** Every arm held 60 fps on both browsers before
and after. Read `TaskDuration` per frame.

- **The drain probe was re-arming at 8.3 kHz.** `renderloop.ts`'s backpressure
  gate kept one completion probe outstanding and re-armed it the moment it
  settled. On Firefox that reads as one probe a frame, by accident of its
  implementation: it resolves `onSubmittedWorkDone` off a main-thread timer with
  a ~17 ms floor, so the re-arm could not outrun the display. Chrome resolves in
  ~0.1 ms and the same code armed **135 probes per rendered frame** — 0.55
  ms/frame of JS and 3.1 ms/frame in the browser's own C++, which is where it
  hid, landing in the profiler's `(program)` bucket and attributable to no JS
  frame at all. The rate now comes from the caller, one arm per refresh. Worth
  **3.2 ms/frame** on Chrome and nothing on Firefox.
- **The per-frame uniform object was spread into dictionary mode.**
  `uniformValues` returns a literal of 222 fields, so it arrives with a hidden
  class; `renderFrame` then spread it and four state updates into a fresh
  object, which copies every field one at a time and lands in dictionary mode.
  That cost twice — 49 µs to build against 12 for `Object.assign` onto the
  object that already existed, then 8.9 µs rather than 4.0 for `packParams` to
  read 234 names back out. **51 µs a frame**, bit-exact.
- **`Wow.at` was drawing 2100 sines a frame to multiply them by zero.**
  `LineState.update` sampled the wow oscillator on all 525 lines, then scaled it
  by an amplitude that is zero in the default look and in 80 of the 85 authored
  presets. Gating on the amplitude plus hoisting eight other control-derived
  constants out of the loop takes an at-rest frame **86 µs → 23 µs**, and leaves
  a look with wow up paying the same as before.

The last two are bit-exact by construction and checked as such: `LineState`'s
two implementations were run side by side over 240 frames against a seeded
`rand` and compared float by float, and the built app was compared against the
parent build over 60 stepped frames, hashing the canvas per frame. The hoists
keep each expression's grouping (`a * b * c` hoisted as `a`, left as `x * a * c`
rather than folded into `a * c`), because float multiplication does not
associate.

The drag is comfortable **because** of the probe fix rather than beside it: the
same drag on the parent build ran 6.4 ms/frame and gave up frame rate as the box
got busier — 59.4, 54.1, 51.4 fps over three rounds, where the patched arm held
59.3, 58.1, 57.9. The drag was always affordable; there was 3.6 ms of probe in
front of it, and the first thing headroom buys is tolerance of a busy machine.

A second pass went after the scenarios rather than the resting frame. Both
things it found were the same shape, and it is the shape to look for here: **a
large multiple of 252**.

| what                            | when               | before | after |
| ------------------------------- | ------------------ | ------ | ----- |
| `matchPreset`, per call in situ | any panel render   | 612 µs | 24 µs |
| `packFeed`, per frame           | both feeds engaged | 200 µs | 10 µs |

**A `Controls` object cannot be fast.** V8 keeps a literal's hidden class, but
252 properties is far past the limit for either cloning one or building one a
key at a time, so every `{...controls}` in this codebase lands in dictionary
mode and reads about three times slower than `DEFAULT_CONTROLS` does — 9.9 µs
against 3.1 for one pass over the keys. Nothing changes that short of making the
board an array, which the other 250 sites that read it by name would not
survive. So **9.9 µs a pass is a settled floor**, and the lever is how many
passes a hot path makes rather than how fast one is. Both fixes are that lever.

`matchPreset` was 85 presets × 252 keys, and a board matching nothing — anyone
who has touched a knob — scanned all of them: 21,420 reads, in a render body, at
612 µs a call, ten times a second with a clip playing and 21 during a drag.
Asking instead which keys the board holds off stock answers all 85 in one pass,
because a preset matches exactly when it moves the same keys and agrees on them.
`packFeed` was a 222-field copy into dictionary mode and then 234 names read
back out, twice a frame; `patchParams` writes the seventeen overrides onto the
packed block instead.

The residue is measured and left alone: `stateUrl` is rebuilt in a render body
at about 48 µs a render, and the frame encodes ~20 compute passes one
`beginComputePass` at a time, an upper bound around 40 µs. Two things the pass
looked for and did not find: **it does not degrade** (four minutes on `vhs` held
60.0 fps at 831-864 µs/frame with no trend, heap flat), and the layered control
machinery is cheap — eight routings, the paperclip and the stab gate at once
cost 756 µs/frame, with `applyMod` not appearing in the profile at all.

## Devices are created freely and never destroyed

Creating a `GPUDevice` is cheap and destroying one that has presented ends the
tab's rendering step, so the app never calls `device.destroy()`.
[ADR 0004](adr/0004-never-destroy-a-presenting-device.md) has the runs.

## What is left

The backlog lives in [`IDEAS.md`](IDEAS.md) rather than here, and two of its
entries are shaped by this page. **Interlace** is the raster restructure, with
its own section there — including what field-rate timing would do to
`dropoutComp`'s 1H delay, which is not obvious from the timing alone.
**Intra-line geometry** — `hSize`, `hLin`, pincushion, and the stair-stepping of
a `round()`ed bend — sits under the deflection follow-ons, blocked on decode's
staging for the reason above.

What this page owns is the other direction: what has already been measured and
is **not** worth revisiting without new hardware or a new browser build — the
two FIR-side micro-optimizations at the top, 256-wide FIR workgroups,
asynchronous pipeline creation, and rearranging `sync.wgsl`'s memory.

One measured win is waiting on its plumbing: **specializing a pass on its zero
uniforms.** Baking every uniform that is exactly zero, a switched-off feature,
into the pipeline as a constant is bit-exact and cut the frame about 20% on the
UHD 630 (stock 7.94 → 6.37 ms) and 9-10% on the WX 3200, with `channel` and
`mixB` gaining most. ADR 0007's verdict therefore holds on the WX 3200 only; on
the integrated GPU the FIR passes are the cost, and `channel` is the top pass in
almost every preset over 12 ms there. Baking every constant value gains a little
more, but only to within 1/255, and it regresses `crtFace` at full halation. A
cold compile of a specialized variant costs 160-820 ms per shader, so shipping
it needs a pipeline cache keyed by each pass's zero mask, with the generic
pipeline drawing while a specialized one compiles. The `gpuprof` arm that
measured it (2026-09-17) was never landed.
