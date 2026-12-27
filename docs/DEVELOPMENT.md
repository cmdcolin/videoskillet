# Development

```
pnpm install
pnpm dev        # astro on :5199: site, guide and the app pages (/app/, /cam/)
pnpm build      # tsrs -b + docgen check + astro build
pnpm lint --fix # oxlint
pnpm test       # vitest
```

`pnpm test` runs the FIR design unit tests, statically validates every WGSL
shader through naga, and holds both hand-drawn views of the pass list to the
arrays in `pipeline.ts` — `docs/graphviz/pipeline.dot` for which passes exist
and which are gated, and the "Pass order" block in `ARCHITECTURE.md` for the
order and the brackets too. CI gates deploy on `pnpm lint` + `pnpm test`.

**`pnpm test` excludes `.claude/`, and the exclude is load-bearing.** Work here
happens in `git worktree` copies under `.claude/worktrees/`, which are full
checkouts with their own `src/`, and vitest's default `include` is a glob over
the whole tree — a run from the primary checkout used to collect 374 test files
against this checkout's 71. The cost that matters is not the time: a
half-finished branch somebody else is working on could fail _your_ run, in files
you have never opened, at paths that look like yours. The exclude spreads
`configDefaults.exclude` in `vite.config.ts`; replacing that array rather than
extending it silently un-excludes `node_modules`.

**A slider drag re-renders the row it moves and no other row, and
`src/ui/rerender.dom.test.tsx` fails when that stops being true.**
`pnpm compiler` reports a component the compiler could not memoize, and this
test reports a memoized row that re-renders anyway because a prop or context
value changed identity on the write.

- The test mounts the real App in jsdom on a fake GPU engine, drags rows on the
  All settings sheet (303 rows) and in an open stage of the panel, and reads
  each commit off React's DevTools hook.
- A key other than the dragged one under `rows` means a verb on `ControlsApi` or
  `ModSlotsApi`, or a prop into `ControlRows`, changed identity on the write.
  Commit a7f26018 fixed one such bug. With that commit reverted, every mounted
  row re-renders, and on the sheet the `rows` diff ends in "and 295 more".
- A change under `others` means a different set of components outside the rows
  re-renders, counted per component. A write that crosses no stock re-renders
  nothing in the app but its row and `CurrentSession` (`MID_DRAG`), so App, the
  stage, the map, the look bar and the menus all skip it. A write that takes a
  control off stock re-renders the headings that count it (`SHEET_CROSSING`,
  `GROUP_CROSSING`). Each list gives the reason for every name on it. Add a name
  with its reason, or remove one that stopped re-rendering.
- A press on a track banks an undo step, so App re-renders for the undo button.
  The test asserts that nothing in the sheet or the open group re-renders with
  it. Outside those, the stage, the map and the look bar re-render on the press
  too, because several verbs from `useEngine`, `useAudio`, `useClipLibrary` and
  `useSavedProfiles` are new on every render of App.
- A failure in "the React Compiler has compiled every component under test"
  means plugin-react did not compile the app under vitest, so the other tests in
  the file measured components without the compiler's memoization. plugin-react
  compiles a module for a client environment and skips a server one. Vitest
  gives the jsdom project a client environment and the node project, which runs
  every other test, a server one, so a test that mounts components has to be
  named `*.dom.test.tsx`.

`pnpm run docs` regenerates every diagram in `docs/graphviz/*.dot` into light
and dark SVGs under `docs/img/` (needs Graphviz `dot` on PATH). The `.dot`
sources hold `@TOKEN@` colour placeholders rather than hex, so one definition
produces both themes — edit the palette in `scripts/diagrams.mjs`, never the
SVGs. `docs:check` compares bytes, so it is a local check rather than a CI gate:
a different Graphviz build emits different SVG.

If you are about to drive a browser at this app, read
[the browser harness traps](#browser-harness-traps) first. If you are about to
measure a performance change, read
[Measuring performance](#measuring-performance) before believing a number.

## Render check

```
pnpm render:golden                  # compare, exit 1 on a mismatch
pnpm render:golden --update         # rewrite the references
pnpm render:golden --only=vhs       # one case
```

CI runs this on every push to main, and it is the one check that executes the
shaders.

- **What it does:** `scripts/render/golden.ts` renders fifteen cases for 30
  frames each, two of them with a caption on the app's own engine bundle. It
  compares each final frame, box-filtered to 125x80, with a reference in
  `scripts/render/golden/`.
- **Where it renders:** on lavapipe, Mesa's software Vulkan driver
  (`apt install mesa-vulkan-drivers`). A laptop and the runner therefore use the
  same rasteriser. `GOLDEN_GPU=1` renders on the real GPU instead; that run
  differs from the references by about 0.1 levels on average.
- **What fails it:** a mean change over 0.4 levels, or more than 0.5% of pixels
  moving by over 16. A 3.5% error in one YUV→RGB coefficient fails eight of the
  first twelve looks.
- **What it also checks:** it renders the first look again and requires an
  identical frame, so a `startTake` that stops resetting some state fails here.
- **When it fails:** `<case>.actual.ppm` and `<case>.diff.ppm` land beside the
  reference, and CI uploads them as the `golden-diff` artifact. A change that
  meant to alter the picture reruns with `--update` and commits the new
  references.
- **What it cannot see:** the present pass (the view's zoom) and source B.

## Determinism check

```
pnpm render:determinism                   # stock and the 73 loop presets, ~4 min
pnpm render:determinism --all             # stock and every preset, ~13 min
pnpm render:determinism --only=railSlam   # named cases, comma-separated
pnpm render:determinism --runs=3          # a third run at a third pool size
```

The golden check compares one take of each case with a reference, within a
tolerance. A data race inside a pass makes the same take render differently from
one run to the next, and the golden check misses it whenever the case is not in
its list or the difference stays under the tolerance. The trail keyer's race in
`store_prev.wgsl` (fixed in 9fa43843) went unnoticed this way.

- **What it does:** `scripts/render/determinism.ts` renders every case in two
  Deno processes at once, through the same take as the golden check, with each
  preset's modulation routings applied. It hashes frames 10, 20 and 30 with
  SHA-256 and fails on any case whose hashes differ between the processes.
- **How it finds a race:** lavapipe runs a dispatch's workgroups on a pool of
  `LP_NUM_THREADS` threads, and the order they run in depends on the pool size.
  The first process gets every core and the second gets half of them. With the
  store_prev race put back, railSlam came out different between 16 and 8 threads
  on every attempt, and between two takes at 16 threads on about one in three. A
  race-free pass renders bit-identically at every pool size, so the check needs
  no references.
- **What the default covers:** stock, and the presets that switch on `fbMix`,
  `cfbMix` or `strobeHz`. Those run the passes that carry a picture from one
  frame to the next. Run `--all` after changing a pass that only other presets
  reach.
- **When it fails:** each failing case prints the frames that differ and the
  hashes from each pool size. `--only=<case>` reruns that case alone.
- **Where it runs:** it runs locally, and CI does not run it.

## Caption font

`src/core/gpu/captionfont.ts` holds the font ROM both caption boxes read: 11px
DejaVu Sans Mono, thresholded to 8x12 dots. `node scripts/captionfont.mjs` draws
it in Firefox and rewrites the file. The engine never draws the font itself, so
every platform and the headless renderer get the same glyphs.

## Verification harness

```
pnpm harnesses 5199                    # every browser check, one line each
pnpm harnesses 5199 --skip poolcheck   # …without the live one
```

Fourteen harnesses, eight to eleven minutes — the spread is other work on the
box, and the GPU-heavy arms are what stretch. Start here, because **none of the
harnesses below runs in CI**: the workflow does lint, format, the compiler gate,
typecheck, the unit suite, the build and the render check, and every browser
check needs Firefox Nightly with WebGPU, which the runner has not got. A harness
can therefore stop working with no report; the last trap under
[Browser harness traps](#browser-harness-traps) is how two of them did.

It reports three outcomes rather than two — `ok`, `FAIL`, and `STALL` for a run
whose window stopped being drawn. A stall measured nothing, so put the window in
front and run it again. It leaves out the device-torture harnesses (they break a
GPU device on purpose), the generators, the two checks that already run in CI,
and the measurements, which report numbers rather than a verdict. `poolcheck`
runs last and is marked, because it is the one entry that can fail for a reason
that is nobody's bug.

### The harnesses

```
node scripts/shot.mjs <url> out.png [waitMs]
```

Drives a headed Firefox Nightly, steps frames deterministically, probes pixels,
saves a screenshot. Headless Chrome can't present WebGPU swap chains here, which
is why it's Firefox.

```
node scripts/colourcheck.mjs [url] [outDir] [--arms=k:v,…] [--arms-file=sheet.json]
```

It answers whether a patch makes colour, how much, and in what shape: one sheet
of arms through one page load, with a screenshot each. The default source is
what makes that readable — on the bundled 1929 film a clean arm reads sat 0.018,
so any hue on screen was manufactured by the chain. **Run a colour claim against
a saturated source and the mechanism that makes colour out of nothing reads as
one that slightly reduces it** — a mistake this repo has made once already
([`CURATION.md`](CURATION.md) carries the numbers).

Read the columns against each other: `hues` beside `sat`, because one hue
everywhere and a whole wheel score the same on saturation alone; `edge%` beside
`fringe`, because the first counts pixels on a colour boundary and the second
says how hard those boundaries are, so a posterizer holding four enormous flat
fields scores like speckle on `fringe` and nothing like it on `edge%`; and
`motion`, because every other column is one frame, and one frame calls an
evolving look and a frozen one the same thing.

Keep your own sheets in a scratch directory and pass `--arms-file=`. Editing the
arm list in the script is what that option exists to avoid: this repo is worked
in by more than one agent at a time, and an uncommitted edit to a tracked file
does not reliably survive somebody else's commit.

```
node scripts/sourcecheck.mjs [url]
```

It drives the two source pickers and the teletype dialog, which is the half of
the app no other harness can reach: everything else goes in through the query
string, and a link lands in `restoreSession` rather than on the route a hand
takes. Nine load paths, and no unit test can touch them. "The canvas is not
black" would pass all of them, so each step takes a coarse tile signature and
the run fails if the picture did not move.

```
node scripts/fatfinger.mjs [url] [minPx]
```

It measures what a fingertip gets, on every control the panel shows at 390px
with the pointer reported coarse. It walks `elementFromPoint` outward from each
control's centre, because `getBoundingClientRect` is wrong in both directions:
it misses the `::after` expanders that grow a target without moving its
neighbours (an 11px ⋮ whose press gets 23), and it counts area a neighbour is
painted over. **The one harness here that drives Chrome**, and it has to — what
it measures only exists under `pointer: coarse`, and CDP's
`Emulation.setEmulatedMedia` is the only way to turn that on from a driver
(Firefox's pref does not reach the content process through puppeteer's BiDi).
The floor is WCAG 2.2's 24px rather than Apple's 44: this panel is 245 rows in a
332px column, and at 44 every one fails. It reports rather than passes, so
`pnpm harnesses` leaves it out.

```
node scripts/buttonheights.mjs [url]
```

It measures every outlined, filled and chip button on the panel, the unfolded
preset catalog and the MIDI dialog, and fails when one differs from the median
by more than half a pixel. `--btn-pad-y` and `--btn-lh` in `theme.css` set the
shared box, and a button that builds its own padding is the one this catches.

```
node scripts/labcontrols.mjs [origin]
```

It opens every lab story and fails when a bordered button or select outside the
drawings is not `--fs` type in a `--ctl-h` box. A story sets the header's menus,
its segments, its throws and Code side by side, so one control with its own size
stands out. The set picker under the picture keeps the small size and is left
out.

```
node scripts/labtouch.mjs [origin] [story,story] [shots folder] [390x664]
```

It opens lab stories as a phone does, in Chrome, and sends them real touches. It
counts how many quick swipes scroll the page from a grid of points, then drags
every pad after a rest, sideways at once, and from its puck, and fails when a
drag leaves the pad where it was or scrolls the page. Run it after a change to
`src/lab/usePress.ts` or to the lab's phone layout. Two or three stories take
about a minute, so split a full run over a few processes.

```
node scripts/hovercheck.mjs [url] [dwellMs]
```

It hovers each gallery card on the landing page in a fresh Firefox profile and
reports how long each clip took to start, and which cards were still showing
their still when the pointer moved on. The clips come from CloudFront, so the
numbers depend on the connection: compare two arms on the same machine, one
after the other. A gallery change that looked harmless once missed 13 cards of
20 here, against none for the code it replaced. It reports rather than passes,
so `pnpm harnesses` leaves it out.

```
node scripts/bandcheck.mjs [port]
```

It checks whether the beam profile is beating with the output raster. Colour
bars are constant down each column, so every row-to-row change is the profile
and nothing else, and the check reports the strongest ripple slower than the
line pitch. It walks seven viewports at both device pixel ratios, which is the
whole point: **a scanline fault lives in the window size, and a retina screen
carries twice the pixels per line and hides it** — 8.22% at 7px on a 740x733
canvas, 0.88% on the same window at 2x. Grain and shading leave about 1.5% at
every size, so the threshold is 3%.

```
node scripts/midicheck.mjs [url]
```

Installs a fake Web MIDI device and drives every kind of binding from it: a knob
on the motion amount, on a preset weight, and on an ordinary control (which must
still take over softly and show its pickup mark). The fake device is installed
with `page.evaluate` after load, never `evaluateOnNewDocument`: under Firefox
BiDi a preload script runs in a sandbox realm, and the app then trips over Xray
vision reading `.length` off a message built on the other side of it.

```
node scripts/faultcheck.mjs [port]     # every transition on the shelf
```

`faultcheck` asserts the four things the engine claims about a transition: it
breaks the picture, it cuts once inside its own span, it hands the resting board
back untouched, and it resolves. **A fault has exactly one observable, and it is
the picture** — the board is applied and undone inside each frame, so "did it
run" cannot be read off `getControls()`. Two traps come with sampling the canvas
instead: every reading is stated over a measured floor, not against zero (it
read 15-17 when `rest` was captured thirty frames into a signal path whose
phosphor was still filling, so every entry reported the same number whatever its
fault had done); and `getImageData` blocks on the GPU, so it samples a 64x48
downscale every third frame.

```
node scripts/reccheck.mjs [port]     # the encoder and the muxer
node scripts/sinkcheck.mjs [port]    # where a take's bytes go while it records
node scripts/rectakecheck.mjs [port] # a live take: its time, its sound, its cost
node scripts/clockcheck.mjs [port]   # time counted in frames
node scripts/rendercheck.mjs [port]  # a whole take, twice
node scripts/enccheck.mjs            # what the encoder costs — a measurement
node scripts/pullstep.mjs            # what a stepped <video> costs — a measurement
node scripts/codeccheck.mjs          # what the decoder path costs — a measurement
node scripts/fsacheck.mjs [port]     # whether a take can stream to disk — a measurement
node scripts/demuxcheck.mjs [file…]  # the sample table, against ffprobe
node scripts/pullcheck.mjs           # the right frames, off the real puller
```

The export half of [`EDITOR.md`](EDITOR.md). The checks want `ffprobe` and
`ffmpeg` on the path, because a claim about a file is worth what a decoder says
about it and nothing more.

**`rendercheck.mjs` is the one to run after touching anything in the signal
path.** Two renders of one take come back with the same SHA-256, with 25ms of
real time injected at every yield of the second and the live loop running in
between to dirty the frame store, the phosphor and the PLL. One unseeded
`Math.random` in a per-frame modulator, or one buffer left out of the reset, and
it fails. It is the guard
[`adr/0006`](adr/0006-a-take-is-a-seed-and-its-picks.md) names. Its clip arm
asks the pump whether the deck actually had a decoder on it, because two renders
of a _frozen_ deck are also identical, and it runs last, so a failure in an
earlier arm is the render and a failure only in that one is the video path.
Byte-identity is within one browser build: the H.264 encoder is Firefox's.

`pullcheck` matters because the failure mode of a puller is returning _some_
frame, promptly, forever, and no timing column shows it — so each fixture frame
carries its own index as ten binary cells in the picture. It has a
two-thirds-B-frame arm as the control on presentation order, and asserts the
fixture really has them. `demuxcheck` is the outside check on `ui/mp4demux.ts`
and `ui/webmdemux.ts`, because hand-built fixtures can be self-consistently
wrong where ffprobe cannot be wrong in the same direction; it is what found that
both clips in `public/` carry edit lists, turning a "decline these" design into
an "apply these" one.

`enccheck` is the working-out behind
[`adr/0008`](adr/0008-record-h264-high-and-mind-the-chroma.md) and prints
numbers rather than passing. It never touches the app — every frame it encodes
is synthetic planar YUV — so run it before believing that record against a new
browser. Its source is deliberately harder to compress than the app's picture,
so the Mbps figures are an upper bound and the dB a lower one: **the ordering
between arms is what transfers.**

**A backgrounded window makes a render slow rather than wrong**, and slow enough
to look broken: `renderTake` yields with `setTimeout(0)`, which a browser clamps
to about a second once the window is not in front, so a 120-frame render takes
ten seconds instead of two and puppeteer's default 30s protocol timeout fires as
a bare `ProtocolError` naming nothing. Hence the 240s `protocolTimeout` there.

```
node scripts/deviceloss.mjs <url> [restore|giveup|retry] [outDir]
```

Sleep/wake and driver resets fire `device.lost`, and the session is meant to
rebuild rather than land on `FatalScreen` (**The React layer** in
`ARCHITECTURE.md`). That path needs a real `GPUDevice` to lose, so this injects
the loss through the engine's own `onDeviceLost`. `restore` checks the controls,
the debug tap, B's enable flag and **A's texture dimensions** come back — that
last catches a still silently reverting to bars. `giveup` requires four losses
in a row to stop rebuilding. `retry` stubs `requestAdapter` to fail twice and
then work, plus the case where it never returns. The rebuild lands in about 100
ms, faster than a puppeteer round trip, so the banner check fires the loss and
watches for it inside a single `page.evaluate`.

```
pnpm build
pnpm preview --port 5382
node scripts/soak.mjs http://localhost:5382/ [minutes] [out.json]
```

The freeze this project chased is slow and quiet — a queue growing a few ms a
frame — so it needs a soak rather than a look, on a production build with a clip
playing. Its readings are chosen so different failures cannot look alike:
`droppedToGate` (rAF callbacks the backpressure gate declined; **0** on a device
keeping up), `videoSeconds` (accumulated _positive_ `currentTime` deltas, never
end-minus-start — a looping clip measured over one loop period reads as frozen,
and three A/B runs were once discarded believing that), `lateness`, and the
loop's own verdicts. **Read `onscreenFraction` first**: below ~0.9 the run lost
the foreground and says nothing about rAF.

```
node scripts/contact.mjs candidates.mjs [outDir] [url] [--missing|--only=a,b]
```

Renders a batch of `#set=` patches, scores each, and writes a contact sheet with
a link per tile back to the live patch. Authoring a preset is a search rather
than a derivation, and this makes a round of twenty guesses one command. Results
accumulate in `results.json`, so `--only=` re-renders one retuned candidate and
the sheet keeps everyone else. `mod` takes the same `target:source:rateHz:depth`
string `#mod=` reads — a shipped preset may name routings, and screening it
without them judges a different look.

**It cannot screen an effect that runs on the wall clock.** The harness steps
frames, and `signal/strobe.ts` and `signal/stab.ts` read `performance.now()`, so
which point of the cycle a grab lands on is down to how long the stepping took.
`strobedTube` read `flat, dark` while working perfectly; the tell that it _was_
working is `motion`, 58 against a typical 0.4. To judge one, let the rAF loop
run and sample over a few seconds of real time, taking the screenshot in the
same rAF callback that detects the lit frame — one issued after the check
resolves lands well into the decay.

Budget real time: a candidate is a thousand stepped frames of a patch built to
be expensive, so a full round is an hour or more.

### Browser harness traps

Every bullet cost a real afternoon.

- **Never `page.setViewport` after load under Firefox BiDi.** It swaps the
  realm, and every later `evaluate` sees `window.vf` as undefined — which reads
  exactly like the app failing to boot. Set the viewport before `goto`, and know
  that even that is not guaranteed: `pixdiff.mjs` lost `vf` to a _pre-`goto`_
  `setViewport`, and puppeteer's `defaultViewport` is the same call under
  another name. **`waitForFunction` does not protect you** — it polls in its own
  realm, so it sees `vf`, passes, and hands you a page whose `evaluate` still
  cannot. A harness that does not need a specific size should ask for none.
- **One Firefox does not survive a long WebGPU batch.** After a dozen or so
  sessions it detaches the frame and every later page dies with "Target closed",
  so a batch recycles browsers. The limit is a count of _sessions_; two runs
  have held one session past twenty minutes. Pages wedge sooner: the fourth to
  sixth page opened in one browser has hung on `evaluate` for the whole protocol
  timeout, so a comparison opens a fresh browser per arm.
- **"Target closed" is three different failures wearing one error.** The frame
  detached, the browser crashed, or something outside killed it, and from Node
  they are indistinguishable. A crash leaves `<profile>/minidumps/*.extra`
  naming the reason and a non-zero exit; an outside kill shows up as
  `signal: 'SIGKILL'`, which no process can send itself. Salvage the minidump
  _before_ `browser.close()`, which deletes the profile it lives in.
- **This box is shared, and neighbours reap browsers.** Any harness that cleans
  up with `pkill firefox` takes yours with it. Before believing a long run's
  death, check the signal and check `journalctl` for launches you did not make.
- **An occluded window throttles rAF to about 1Hz.** Frames are stepped
  (`window.vf.step()`) rather than waited for; a clip, which samples the canvas
  as it paints, has to own the only window on screen. The harnesses that cannot
  step carry `watchFrames` from `scripts/frames.mjs`, and **a visibility event
  is not the signal** — a window merely covered goes on reporting
  `visibilityState: 'visible'`, so counting rAF delivery is what catches the
  common case. `pagehide` is deliberately not listened for: it fires on a
  navigation the harness asked for. A stall exits `STALL_EXIT` (75), which
  `sweep.mjs` reports as its own outcome, because **a window that was clicked
  away measured nothing** and calling it a failure sends the next person hunting
  a bug in a feature that never ran.
- **`setTimeout` is clamped in a backgrounded tab too**, so stepping from an
  in-page loop hits the same wall by the other door — an in-page sampler returns
  three frames for two seconds of wall clock. Drive the loop from **Node**
  whenever a measurement is against the wall clock. `bringToFront()` alone is
  not enough.
- **Serve from a `git worktree add --detach` copy** (or a production build) when
  anything else might be editing the tree. An HMR reload mid-run resets the
  engine under the frame counter. The primary checkout is no baseline for the
  same reason: serve each arm of a before/after pair from its own copy at the
  commit it stands for, and compare numbers on a still, since a clip plays
  during load and lands on a different frame in each arm.
- **Give each worktree its own `pnpm install --offline --frozen-lockfile`.**
  Under a symlinked `node_modules`, `astro dev` serves pages whose modules are
  blocked by MIME type under `/@fs/`, so a harness finds no canvas. Every `pnpm`
  script also sees the symlink as a modules dir to purge, the pre-commit hook's
  `pnpm exec lint-staged` included, which fails with
  `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`;
  `pnpm_config_verify_deps_before_run=false` keeps the hook running.
- **Run by an agent, `astro dev` starts in the background** and the command
  returns at once. Poll `/app/` until it answers before driving it, and end it
  with `astro dev stop`. `scripts/devserver.mjs` passes `--ignore-lock`, which
  keeps a harness's own server in the foreground.
- **Any `evaluateOnNewDocument` puts
  `Permission denied to access property "length"` on `pageerror`.** It comes
  from puppeteer's preload script under BiDi. A one-line script with no
  arguments raises it on the home page, and the script still runs. So the
  `seedStorage` harnesses log it on every load. A harness that fails on page
  errors installs its hooks after load, as `rectakecheck.mjs` does.
- **A `file://` image taints the canvas it is drawn on**, so frames are passed
  into the page as `data:` URIs.
- **`load` and `document.fonts.ready` both resolve before Chrome composites a
  frame**, so a `screenshot()` behind them comes back a blank rectangle perhaps
  one time in three. Two frames of `requestAnimationFrame` is what waits for the
  paint. `heroplate.mjs` also reads the capture back and re-takes it, because a
  blank plate fails nowhere downstream: it goes through the signal path as a
  dark picture and lands as a finished file with nothing in it.
- **Puppeteer writes its throwaway Firefox profile into `$TMPDIR`**, ~85 MB a
  run, and never cleans up after a killed one. On a tmpfs that has filled, the
  launch dies in `createProfile` with `Unknown system error -122` — that is
  `EDQUOT`, it names no path, and it reads as a puppeteer bug rather than a full
  disk. Nearby writes go quiet first: redirected output lands as an empty file
  and the command still reports success. Point `TMPDIR=` somewhere on disk.
- **`#set=` silently drops any key the schema doesn't know**, so a typo costs a
  full render and comes back looking merely uninteresting rather than wrong.
- **Don't forward every page console message.** React's dev build logs a line
  per component per render, and shipping all of them back over BiDi stalls a
  harness mid-run — it hangs on an `evaluate` that never returns, which reads as
  the app deadlocking rather than the transport drowning.
- **A fixed `wait()` is right for what has already happened by the next line,
  and wrong for anything on the browser's own clock.** Clicks and React renders
  are the first kind. The second is anything waiting on a decoder, a `play()`
  promise, a live archive, or a rendered frame — and **rAF-clocked app state is
  in that set**, because an occluded window throttles frames, so a morph can
  simply not have moved yet.

  `scripts/until.mjs` is the answer, covered by `until.test.mjs` without a
  browser. Two properties are load-bearing: it **hands the last reading back
  rather than throwing**, so a genuine failure is one failed check with the
  value in it rather than a `TimeoutError` abandoning the twenty assertions
  after it; and **`appUp(page, ms)` polls through `page.evaluate`**, which is
  the realm the harness will actually use. The exceptions keep their sleeps —
  `deviceloss`, `devicetear`, `gpusleep`, `rafceiling` and `soak`, where the
  waiting _is_ the measurement.

- **`element.click()` reaches a button a hand cannot.** It does no hit-testing,
  so a control scrolled or clipped out of its container goes on passing every
  check that presses it. If a layout can put a control out of reach, one
  assertion has to _measure_ rather than click.
- **A click that finds nothing must fail where it happened.** These scripts find
  buttons by their text, so a chip that is missing makes the click a silent
  no-op and the _next_ few assertions fail instead, in features nothing has
  touched.
- **The panel mounts one stage at a time, and none is open on arrival.** A
  deck's picker, its ★, and every control row exist only while their stage is
  open — so a harness that goes straight to `querySelector` after boot finds
  nothing, or worse finds something else. It cost two harnesses silently:
  `poolcheck` read `null` for the picker and failed all twenty-six checks at
  once, and `composecheck` fell through to the chain map's own zoom slider and
  reported a CSS layer as having lost when it had never been consulted. Open it
  first, the way `sourcecheck.ensureDeck` does — the boxes are
  `<g role=button>`, so dispatch the click on the element rather than aiming at
  a coordinate. They **toggle**, so ask whether what you want is already there.
  And prefer opening by _what a stage contains_ over opening by name, because a
  harness that fails on a rename fails somewhere unrelated to the rename.

## Measuring performance

```
pnpm gpuprof                                   # stock: GPU time per pass, headless
pnpm gpuprof --preset=<name> --set=k=v,k=v     # a look
pnpm gpuprof --ablate=<pass>                   # the ablation upper bound
pnpm gpuprof --dump=<path> ; pnpm gpuprof:cmp <a> <b>   # is an arm pixel-exact?
node scripts/perf.mjs <url> <label> [batches] [framesPerBatch]
node scripts/pixdiff.mjs <urlA> <urlB> [frames]
node scripts/cpuprof.mjs <url> <label> [s] --scenario=idle|allrows|drag
```

[`OPTIMIZATIONS.md`](OPTIMIZATIONS.md) is what these measurements decided. This
is how to take one.

**Per-pass GPU time first, headless.** `scripts/gpuprof` stands the compute
graph up under Deno, whose WebGPU is wgpu — the implementation under Firefox
Nightly — on the same card, and times every pass with timestamp queries. No
window, nothing to steal the screen, and the number is the GPU's own counter
around each pass rather than wall time around a frame, so it resolves a tenth of
a millisecond the batch harness cannot. wgpu hands the counters back as raw
ticks (40 ns on the WX 3200), so the run calibrates the tick from the GPU
clock's own frame period and prints it; `--tick=` pins it.

**It is a model of the engine's graph rather than the engine**, so the mirror
drifts. `pipeline.ts` stays the authority and `gpuprof/graph.ts` mirrors it by
the binding names each shader declares. It had drifted five ways by the time
anyone next ran it, in three classes:

- **A binding a pass never supplied** — throws at construction, which is what
  the binding reflection is for, and costs a minute each.
- **A buffer sized short of what a shader indexes.** The timing buffer stopped
  two floats below the VIR corrector's integrators, so `vir` wrote out of bounds
  — and a storage buffer discards that silently, so the corrector did nothing
  with no error anywhere. Nothing catches this class: **when a pass grows a
  buffer, check the size against the index constants in the prelude yourself.**
- **A uniform the graph never filled in.** A missing field reads `undefined`,
  packs as NaN, and a NaN in the composite covers the whole raster within a pass
  or two. The symptom is a black frame, indistinguishable from a look that
  renders black on purpose — four presets sat in a survey at `mean 0.0, sd 0.0`.
  `packParams` now names a non-finite field on the console once, which found two
  more the same afternoon. Type checking does not help: `deno check` reports
  nothing, because the modules it imports fail to resolve first and the call
  degrades to `any`.

Run one profiler at a time. Two at once contend on the card, and a change that
was 0.15 ms faster read 0.07 ms slower. Compare dumps taken at the same frame
count, since the noise seeds are keyed on the frame, and give each arm its own
file names.

So run it after any pass-graph change, not only when you want a number, and read
the console. Then confirm a win in Firefox with `perf.mjs` once — and only once,
it takes the screen.

**`perf.mjs` is best-of wall clock over batched `vf.step()` runs.** Interleave
base and patched in one sitting and compare the best, not the median: contention
and thermals only ever add time, so the noise is one-sided.

**The ~0.8 ms bimodality is another GPU client.** Cost here reads as two stable
modes that land on whole batches, which looks like something in the app and is
not. The clocks are innocent — the WX 3200 pins at its top DPM level from the
first batch and holds it. What reproduces the modes is a neighbour: a second
stepped session costs **+3.6 ms**, one idle app tab left presenting costs
**+0.17 ms**. Contention flips whole batches while leaving `best` alone, which
is why the median lies and why `perf.mjs` prints every batch. Two spellings of
the same shader will "differ" by 0.8 ms all day if you let them.

**`--ablate` ranks passes. It does not size them, and its deltas read like the
most precise number on screen.** `crt_face`'s scatter gather was recorded from
one at 0.9 ms and is 0.30. A delta is a subtraction against a baseline that
drifts within the session, so `min(full) - min(ablated)` loaded all of the
baseline's noise into every row. It now subtracts per round and takes the
median, which fixes the drift term and not the rest; small passes still range
and get marked SHAKY, and a pass cheaper than the noise can come out negative.
**To size a change, A/B two builds** — one dev server per arm off its own
worktree, whole frames, best-of, interleaved. That held to 0.001 ms over three
rounds on a change the ablate delta could not resolve at all.

**Batch throughput is not live frame rate**
([`OPTIMIZATIONS.md`](OPTIMIZATIONS.md#pacing-is-a-separate-problem-from-throughput)).
The live loop carries video decode and upload, and on the dev box every present
crosses PCIe. Measure live rate via `vf.frameNo()` deltas over multi-second
windows with video sources attached. The app's own fps readout reports loop
cadence, which vsync steps down in jumps.

**The main thread is the third measurement, and the two above cannot see it.**
`scripts/cpuprof.mjs` samples it under Chrome — deliberately not Firefox,
because the largest thing it has found was a browser difference that would have
read as zero on Firefox. Two rules: **point it at a built app**, because a
dev-build profile of this app is mostly React's development machinery (the same
drag falls to 24 fps with 43% of the thread in `jsxDEV` and friends); and **read
`TaskDuration` per frame, never fps**, because the loop is vsync-capped, so a
fifth of the budget goes before a frame is missed. `--scenario=drag` names its
control (`--control=`) so two arms drag the same one.

**`pixdiff.mjs` is what makes an approximation honest.** It reports the tail of
the error distribution as well as the peak, because a thinned kernel fails as
banding — a few units of error over a wide area, which a peak-error number waves
straight through. **Establish the floor first**: point both URLs at the same
server and confirm `max 0`. It does reach exactly 0, so a nonzero floor means
the protocol drifted. Three things drift it, and all produce a stable,
convincing, wrong number:

- **Feedback state.** Each session accumulates a different frame count before
  `loop.stop()`, and a look with memory never forgets the difference — on
  `lightThatStays` the floor is mean 0.7/255 with peaks of 212. Add
  `#set=phosphor:0,phosphorBleed:0`.
- **Field parity.** The engine is bistable on it, decided by the same coin-flip
  frame count. The tell is a floor that is either exactly 0 or exactly mean
  ~0.6/255 with `max 108` at one fixed pixel, never anything between. The script
  cancels it by grabbing two consecutive frames per arm.
- **A flipped polarity, which no protocol fixes.** `aPolarity` or `bPolarity` up
  makes the picture differ between two sessions of the **same build** on a
  seeded `startTake`: an inverted composite denies the sync separator its lock,
  and the free-running flywheel amplifies whatever the two sessions did not
  share. Pick a board without one. This is a real gap in what a take promises,
  not only a harness problem — two renders of a look with a polarity flip in it
  are not the same file.

Measure an ablation upper bound before building any optimization here
([`OPTIMIZATIONS.md`](OPTIMIZATIONS.md#the-rule-ablate-before-you-optimize) has
the arms it settled).

### Chrome

WebGPU in Chrome on Linux needs flags:

```
google-chrome --enable-unsafe-webgpu --enable-features=Vulkan,DefaultANGLEVulkan,VulkanFromANGLE
```

On the dev box the engine runs clean under those flags — zero validation errors,
full-speed loop — but the WebGPU canvas never composites: the page shows a black
picture while `frameNo()` advances. Validate functionally instead, by reading a
texture back over `copyTextureToBuffer` (the app's textures don't carry
`COPY_SRC`, so patch `GPUDevice.prototype.createTexture` at page init), and
treat ANGLE's texture-allocation reports as the driver artifact `CLAUDE.md`
describes. Chrome is also the only browser on this box that takes the zero-copy
video path by default. `#vidbitmap` forces the bitmap path when the two need
comparing in one browser.

Firefox stays on the bitmap path for the reason
[`OPTIMIZATIONS.md`](OPTIMIZATIONS.md#getting-pictures-in) gives. Re-run its
`#vidext` arm with `dom.webgpu.external-texture.enabled` when a Nightly lands
the Linux import (bug 2008705); `launchFirefox({ prefs })` in
`scripts/browser.mjs` sets the pref.

## Documentation screenshots

Every figure in [`GETTING-STARTED.md`](GETTING-STARTED.md), plus the two shots
behind the README's signal-path figure, is captured from the running app:

```
pnpm docshots                    # all of them, into docs/img/
pnpm docshots chain look-loop    # just these
pnpm docshots --force            # rewrite even unchanged shots
pnpm docshots:check              # which ones are behind the app
pnpm docshots --freeze look-loop # capture, then record the look it landed on
pnpm docshots --upload clip-feedback
pnpm callout                     # recompose docs/img/signal-path-callout.jpg
```

It runs against `localhost:5199/app/` and starts a dev server itself if nothing
is serving there. Needs Firefox Nightly, ImageMagick, ffmpeg (clips) and
pngquant (optional).

Shots are declared in
[`../scripts/docshot-specs.mjs`](../scripts/docshot-specs.mjs) — a URL, the
actions that put the app in the state being documented, and the red callouts
drawn over the result. Callouts and crops resolve against live elements at
capture time, so nothing is a hand-measured pixel offset. Captures run at 2x as
JPEG, or PNG when a shot is UI rather than picture. The runner refuses to save a
dead-black frame or one with the stage's error banner up. `--freeze` writes what
the address bar said into `scripts/docshot-frozen.json`, and that entry then
wins over the spec's own params.

**Staleness is stamped.** `docs:check` and `docgen:check` regenerate and
compare; a screenshot cannot, because comparing means recapturing, which needs
Firefox Nightly, a GPU and a minute — which is how `chain.jpg` spent two
releases showing a stage that had been renamed. So every capture stamps the app
version and commit into `docs/img/shots.json` and `pnpm docshots:check` reads it
back, headless and in CI. It fires **once per release**, whether or not the
panel moved. Only shots with the app's chrome in them are checked, read off the
spec (`crop: 'canvas'`, or a `video`), because flagging all eleven canvas tiles
every release is how a check stops being read.

`shots.json` also holds the app's own address bar at the moment of each capture,
which is what puts the "open this in the app" link under every figure on the
docs site — read back from the live session rather than rebuilt from the spec,
so it holds even for a shot whose look the app rolled itself.

**The bar for adding a figure is high.** A full window with a red box round a
300px strip says what the prose already says. Each figure that remains shows
something a sentence cannot: `overview` labels the four regions at once, `chain`
shows a map you would not guess the shape of, and `slider-help` is the guide's
own argument for why there is no per-control reference in it. Reach for a tight
crop of the region rather than another boxed window.

The `look-*` gallery shots are one named mechanism each, pushed well past where
its preset stops. What a tile has to have is structure the chain made rather
than a subject that came through. The three failure modes are full white, full
black and undifferentiated hash, and every patch sits one control away from all
three, so a change wants looking at.

## Recording an agent driving the app

[`AI-USAGE.md`](AI-USAGE.md) claims this app is built to be played by an agent,
and prose is the one thing a reader cannot check. `pnpm agentreel` records a
real Claude Code session driving the real app in a real Chrome, with both
windows in one frame:

```
pnpm agentreel                        # the default palette task, into clips/
pnpm agentreel --upload               # and send it where the docs point
pnpm agentreel --model=opus           # a different model at the keys
pnpm agentreel --task=/tmp/ask.txt    # a different sentence to carry out
pnpm agentreel --keep                 # keep the terminal log and the raw grab
```

Needs Xvfb, xterm, xdotool, ffmpeg, Chrome, and a logged-in `claude`. It costs
real tokens — a run is a minute or two of session and a dollar or so. **Nothing
in the timeline is scripted**, which is what the recording is evidence of; the
script sets the stage, opens the shutter, and stops when the session lands. Five
things it had to get right, each of which cost a wrong answer:

- **A nested X display.** This box is GNOME on Wayland, where `x11grab` against
  `:0` grabs nothing — mutter composites outside X, so the root window a screen
  grab reads is empty.
- **Chrome loses WebGPU on an Xvfb unless told otherwise.** Its default path
  opens the DRM _card_ node, which a desktop session's ACLs do not grant, and
  the app's "this page keeps rebuilding its GPU engine" banner is what that
  looks like from outside. `GPU_ARGS` routes it through Vulkan on the render
  node.
- **The prompt goes before any variadic flag.** `--disallowedTools` and
  `--mcp-config` both keep eating arguments until the next flag, so a prompt
  written after one is read as a tool name — the first take is four minutes of
  Claude Code sitting at an empty prompt.
- **The end is the terminal going quiet, not the last click.** The sheet the
  task ends on opens while the model is still writing what it says, which is the
  sentence worth recording.
- **The stop condition asks by accessible name**,
  `[aria-label="board as text"]`. Asked for as a `<dialog>` it broke silently
  the week those sheets moved into the sidebar, and a broken stop condition
  looks exactly like a model that never finished.

**The rows in the default task are the ones the reel already screened.** The
first take typed `head switch 9` and `noise 12`, which are real edits and read
on camera as almost nothing. Off thirty-six rows tried one at a time on the same
photograph: most of the panel reads as nothing alone; sync suppression,
subcarrier detune and chroma gain read on their own and better stacked; HV sag
and supply ring shear the result once it is already coming apart. Write a new
task against that list rather than against the schema.

The clip lands in gitignored `clips/`, and with `--upload` at
`https://myloveydove.com/videoskillet/agent-drive.mp4`. The poster is committed,
taken three seconds before the board sheet opens — the last frame is the wrong
one, because the sheet takes the sidebar and the thumbnail a reader decides on
is half a column of text. No GIF: this recording as one is 45MB against an mp4
at five, since 1920 pixels of live analog grain is the worst case a
palette-indexed format has.

### The blog post's take

The post on driving the app with an agent shows Claude building the Purplady
gallery look on its plain photo, one stage at a time. The task is a request a
person would type, so the take ends when the terminal goes quiet:

```
pnpm agentreel --model=sonnet --until=quiet --chrome-width=1100 --font=18 \
  --base="$(cat scripts/agenttasks/build-purplady.base)" \
  --task=scripts/agenttasks/build-purplady.txt
node scripts/agenttrim.mjs clips/agent-drive.mp4 clips/agent-build.mp4 \
  --split=1100 --layout=split
```

The post's column is 45rem wide, so the take gives the terminal more of the
frame and an 18-point font, and the split layout keeps only the picture and the
terminal beside it. At the default 11 points the text came out about 6 pixels
tall in the column.

`agenttrim.mjs` cuts the thinking out of the recording. It keeps a window around
each new paragraph in the terminal and each step in the picture, and plays them
at 1.25×. It starts at the prompt, which is the last text before the model's
first long pause, so Claude Code starting up is cut. The trimmed clip goes to
`https://myloveydove.com/videoskillet/agent-build.mp4`.

A look built on static or a feedback loop grabs at several MB a second, so the
grab is Matroska, which stays readable if ffmpeg is stopped before it finishes
writing. Point `TMPDIR` at a disk with room: a five-minute grab of Rainbow
snakes was 2 GB.

The post's card is
`node scripts/heroplate.mjs '--text=videoskillet<br>+ AI' --no-brand --out=public/blog/agent-ai-card.webp`.

## The landing page

[`../site/pages/index.astro`](../site/pages/index.astro), built by Astro with
the guide. Nothing on it is written by hand: the hero, the carousel and the
gallery map over two lists, so adding a demo or a slide means adding it to a
list and recording it.

```
pnpm demoreel                    # the gallery's clips (the canvas alone)
pnpm demoreel --stills --out=DIR # sixteen full-size shots of each, to pick a still from
pnpm reel                        # the carousel's clips (the whole window, both frames)
pnpm reel orb                    # just this slide
pnpm reel:check                  # which slides show an older app
```

[`../demos.json`](../demos.json) is the looks — the gallery of cards, each
opening the exact board its clip is a recording of. Entries carry flags:
`showcase` is the ones the carousel may play; `gallery` is whether it gets a
card; `says` is the clause under the name. The header and the link preview no
longer use a demo's still:
[`../scripts/heroplate.mjs`](../scripts/heroplate.mjs) sets the headline in the
h1's own typeface, photographs it, runs the plate through the app and reads the
canvas back, so the words on the page are a picture of what the program does to
words. The mark and the wordmark go onto every plate under the headline, which
is why they carry the same fringe. What changes between the three is the size,
and the wide header sets its own: the crop it has to survive is a 5:1 slice of
the plate, so the type there gives up six per cent to make room for the name.
[`../scripts/reel.mjs`](../scripts/reel.mjs) is the carousel, which records the
**app's own window** instead — the panel, the map and a pointer moving over
them. That split is the point of the page: the picture is what the program
makes, and the window is the program itself.

**Every card says which mechanism it is** — "a composite loop 2.9µs long,
ringing at 0.8 MHz" rather than a name. Those lines are read off the look
itself, by `unpackControls` against `DEFAULT_CONTROLS`, which is the same list
the app's own "N off stock" shows.

Four things about recording them:

- **Both harnesses capture by stepping, not by streaming.** Each takes a
  screenshot per output frame after stepping the engine a fixed number of
  frames, so a clip is exactly its `FPS` whatever the box was doing. JPEG
  intermediates, at 96 ms a frame against PNG's 314 ms. `demoreel.mjs` used
  `captureStream` until the clips were measured: it samples on paint, so **42 to
  79 per cent of every shipped clip was a frozen frame**. Stepped, the same look
  runs 0 per cent frozen at ten times the mean motion. That also means **a low
  motion reading is evidence about the recorder before it is evidence about the
  look** — `Camera feedback + static` runs at 10.1 stepped against the 0.033
  that shipped.
- **Screening a canvas needs the frame grabbed in the task that rendered it.** A
  `drawImage` off the WebGPU canvas after a wall-clock wait reads black, so a
  sheet with black tiles on it is the probe rather than the look.
- **Every slide is recorded twice.** A 1112px window is what the page's wide
  measure gives a slide; that same window scaled into a phone's 356px column is
  a picture of an interface rather than an interface, with the panel's labels at
  4px. So there is a second take at 390x620, where the app lays itself out in
  portrait and Firefox is told to report a coarse primary pointer. The hand in
  those is a fingertip rather than an arrow, because an OS cursor in a phone
  screenshot is a picture of something that does not happen. The breakpoint is
  written down **once**, in `NARROW.at`: `Carousel.astro` puts it in the
  `<source media>` of the stage's first still, the browser picks the still
  through it, the stage takes its shape from that still, and the page reads the
  same string back to choose which clips to play.
- **The pointer is drawn into the page and the clicks under it are real**, since
  a screenshot never contains the OS cursor. A timeline has to **end where it
  began**, because these loop. And the sidebar scrolls as one column, so a
  control row below the fold is reached with a `scrollTo` beat rather than
  `scrollIntoView`, whose jump between two stepped frames is the one cut a
  recording cannot hide.

**What a timeline should show** is a taste question the reel was rewritten
around after every slide was judged weak. Things have to combo: each pull lands
on a picture the last one already changed, because most of the panel reads as
nothing alone. The hand moves fast — a glide onto a control is 0.2-0.35 s, a
press dwells 0.4 s, a drag takes 0.5-0.7 s. And a preset chip is a fader, so two
chips part way in are a look neither is alone, where the same pair at full
strength is an op-art spiral with no subject left in it.
`scripts/reelscreen.mjs` screens candidates for a timeline.

Both harnesses want the dev server, ffmpeg and cwebp, and a browser — Chrome on
macOS, Firefox Nightly elsewhere. Both take `--keep` to leave the JPEG frames on
disk, so an encode setting can be retried without driving the browser again. The
mp4s go to the bucket (`CLAUDE.md` › _Recorded clips_) and only the stills land
in `public/reel`. Staleness works the way the docshots' does — each run stamps
the version and commit into `scripts/reel-taken.json`. Element resolution,
seeding and the actions are shared with the documentation screenshots
([`../scripts/drive.mjs`](../scripts/drive.mjs)).

### The picture in "why sign in?"

Both of the site's "why sign in?" cards — the landing page's dialog and the
app's ([`../src/ui/WhySignInDialog.tsx`](../src/ui/WhySignInDialog.tsx)) — show
`public/home-signed-in.webp`, a shot of the home an account gets.
[`../scripts/homeshot.mjs`](../scripts/homeshot.mjs) draws it: the harness loads
`/` signed out, calls `showHome` in `site/scripts/home.ts` with a fixture built
out of the gallery's own looks and their stills, and photographs what the page
paints. No account and no Firebase are involved, so `pnpm homeshot` needs
nothing but this repo, Firefox Nightly and ImageMagick. It runs its own astro
dev server on a private port, and the shot comes out byte-identical run to run
while the page is unchanged.

The picture costs a visit nothing until somebody asks the question. The landing
page's copy is `loading="lazy"` inside a closed `<dialog>`, which never comes
into view, and the app mounts its card only while the card is open. Opening
either one fetches 46K.

Nothing checks that the picture still matches the page, so regenerate it when
the home's layout moves. `whysignin.test.ts` does check its shape: the size in
`SHOT_W`/`SHOT_H` is read back out of the webp's own header, since a re-shot
home is a picture of a different height and both cards reserve its space.

bender's card carries the same picture of its own home
([`../docs/CROSS_REPO_SYNC.md`](CROSS_REPO_SYNC.md)). The strings and the sizes
live in each repo's `whySignIn.ts`, and the rules that lay the shot out sit in
each repo's private stylesheet — `site.css` is shared, and the two homes look
nothing like each other.

### What the page costs

Above the fold a first visit fetches **8K of media**, the header's still, which
is a gallery card's own frame. The stage is under the fold and costs nothing
until scrolled to; reaching it fetches `roll`'s still (242K) and its clip
(1.9M), and walking the other two adds 5.6M on a desktop, 1.5M on a phone.
`build` is 2.4M of that and it is not an oversight: sixteen seconds of
full-frame moving rainbow is what building a look from a clean board looks like.

- **crf 36, not 30.** The panel half of the frame is static, so h264 codes it
  once and raising the quantizer spends its losses almost entirely on the
  picture: the 11px labels at 36 are the same pixels as at 30, and the heaviest
  slide went 645K to 268K. What 38 and 40 take is the fine dropout speckle,
  which is the thing the app is for. Per-slide crf was tried and removed —
  36/38/40/42 is 871/782/695/618K, so running to the edge buys 29%, and smooth
  gradient is precisely where a raised quantizer bands.
- **One file per slide, no `<source>` fallbacks.** Neither AV1 (crf 50: 290K)
  nor VP9 (crf 42: 1.6M) beat x264 at crf 38's 213K — a field of analog noise is
  where AV1's tools have least to work with. Dropping the frame rate saves
  nothing: CRF is normalized against time.
- **Nothing is fetched for a slide nobody is looking at**, stills included.
  `loading="lazy"` does not defer those, so they arrive on a `data-src` the page
  sets when their slide comes up, which keeps 195K off the first load.

**Both the stage and the gallery open the clip before it is wanted.** Opening a
clip is not the same as being able to show one, and that gap made the page feel
unresponsive twice: a gallery card opening its clip on hover took 233-488 ms to
a first frame, and a carousel tab pressed before its clip was open was 770 ms of
a still. Opened ahead, both are **1-2 ms**. Three things make it work. `preload`
has to come off the markup's `none` as well as the source being set, or the clip
sits at readyState 0. `metadata` for a card and `auto` for the next slide —
`metadata` is Chrome's cue to stop as soon as it has frames, the whole gallery
for 279K (Firefox takes the whole file on either word, which is why a screenful
of cards is 1.8M there). And one slide ahead, not all of them, since these are
2-3M each. The gallery's look-ahead waits for `load` and an idle callback for a
reason of its own: the stage sits 541px down a 950px window, so a `rootMargin`
wide enough to be a look-ahead reaches the gallery from up there, and three
cards were opening alongside the picture in front of the reader.

## Docs site

`pnpm guide` (also run by `pnpm build`) renders the reader-facing markdown into
`dist/guide/`, which Pages serves at `/guide/`. Markdown stays the source of
truth and stays readable on GitHub; the site adds the nav, the live links and
the styling. It is an Astro project rooted at [`../site`](../site), with `docs/`
as a content collection. To add a page, add it to `GUIDE` or `NOTES` in
[`../site/lib/pages.mjs`](../site/lib/pages.mjs) — the decision records are read
off their own directory, so one is a page as soon as it is a file.

Astro builds everything in `dist/`: the site, the guide and the two app pages
(`site/pages/{app,cam}/`). Each app page is an `.astro` shell around a
`client:only="react"` island (`src/main.tsx`, `src/cam/main.tsx`), the same
shape bender uses. `vite.config.ts` stays for vitest and `scripts/docgen.mjs`;
Astro's own config carries the same plugins for the dev server and the build.

**One dev server.** `pnpm dev` runs Astro on 5199, so the harnesses that drive
`/app/` need no change. `build.assets` is `assets`, which is the directory
`scripts/render/compile.mjs` bundles into the `serve` binary.

Everything the site chrome shows is **derived from the markdown, never authored
twice**: the "on this page" nav from the h2/h3 outline
([`../site/lib/rehype-guide.mjs`](../site/lib/rehype-guide.mjs) collects it
while setting the heading ids; pages with fewer than five sections don't get
one), the previous/next pager from the order of the page's own group, the meta
description and `og:` tags from each page's first paragraph, and the "open this
in the app" link under a figure, joined to `docs/img/shots.json` on the image's
filename. The figures are copied flat into `dist/guide/img/` rather than handed
to Astro's asset pipeline, because `shots.json` joins on the bare filename.

**Some sections offer the reader a set of routes, and those get tabs.** The
install section of the CLI page is one of them: a reader takes the release
binary or takes a clone. The markdown wraps that run of `###` sections in
`<!-- tabs: How to install -->` and `<!-- /tabs -->`. GitHub drops the comments
and renders the subsections as they stand, and the site turns each heading into
a tab over its own panel
([`../site/lib/rehype-guide.mjs`](../site/lib/rehype-guide.mjs) builds the
markup, [`../site/scripts/tabs.js`](../site/scripts/tabs.js) switches it). The
panel takes the heading's id, so `#from-a-clone` still lands on that section and
opens its tab, and the heading stays in the markup so the noscript fallback can
put it back. Write each route so that it stands on its own, since the reader
sees one of them.

The build fails when a marker is misspelled. GitHub and the site both render an
HTML comment as nothing at all, so a typo would otherwise leave the subsections
flat, with nothing on the page to say that anything was meant to happen there.
[`../site/tests/guide-tabs.test.ts`](../site/tests/guide-tabs.test.ts) covers
the transform. `guide:check` opens every tab at both widths, because a browser
never lays out a folded panel, and those clicks also confirm that the script
still switches them.

Every address is site-absolute and ends in a slash: a page is a directory with
an index in it, and `pages.mjs` is the one place that turns a slug into that
address. The slugs stay flat — an ADR is `adr-0004-…`, not a page inside `adr/`
— so every page is one level deep and reaches the figures at `/guide/img/` from
the same distance. A relative href would have to know that depth.

The site has one theme and it is dark, so the renderer collapses each diagram's
`<picture>` down to the dark SVG; left alone, `prefers-color-scheme` would hand
a light-mode visitor pale pastel diagrams on a near-black page. Two things the
CSS can't reach are done by a small inline script — opening the section nav only
at the width where it is a sidebar, and marking the section being read — and
both are enhancements. The stylesheet and that script are inlined into every
page deliberately: it is a handful of static pages, and inlining leaves each one
renderable straight off the filesystem.

`.astro` files are formatted by prettier (wired into `pnpm format`); oxfmt has
no astro parser, so its options are repeated in `.prettierrc.mjs`. They are
**not typechecked**: that wants `astro check`, which needs a TypeScript API that
TypeScript 7 does not expose yet (withastro/roadmap#1321). The same blocker
leaves the tests under `site/` unchecked.

```
pnpm distcheck      # serve dist/ and load every page — 404s, console errors, broken images
pnpm guide:check    # build, then load every page and tab at 1352px and at 390px
```

`distcheck` exists because everything else about a build is checked by looking
at files, which is how the fatal screen came to poster its clip with a file that
had never existed — the only evidence was a 404 in a log nobody read. It serves
the directory the deploy uploads rather than running `pnpm preview`, because a
page that works only because a dev server rewrote something for it is broken on
Pages.

`guide:check` fails on anything wider than the viewport that isn't a deliberate
scroll container, and leaves screenshots in `/tmp/guidecheck`. The phone arm is
the one that earns its keep: the desktop layout has slack in it, 390px does not,
and both faults the redesign fixed were invisible on a laptop — a nav row that
wrapped three deep and stuck there, and a two-column table crushed to two words
a line.

## Video URL source (a server on the machine)

The **Video URL…** source fetches `/yt?url=…`, an endpoint that shells out to
`yt-dlp`. Any site `yt-dlp` has an extractor for works; the guard on the
endpoint is the scheme, which keeps it from being pointed at a local path or
handed something that reads as a flag. The reply is served under the type of the
file `yt-dlp` actually wrote, since a generic extractor can hand back webm as
easily as mp4.

Two servers mount it and neither owns it. The download, the cache and the
progress readings are [`scripts/serve/ytdlp.ts`](../scripts/serve/ytdlp.ts),
which uses node builtins Deno implements as well, so one file runs under both:
[`vite-plugin-ytdlp.ts`](../vite-plugin-ytdlp.ts) is the connect glue for
`pnpm dev`, and [`scripts/serve/main.ts`](../scripts/serve/main.ts) is the
`videoskillet serve` command in the released binary
([CLI](CLI.md#serving-the-app)). Each host writes its own transport and nothing
else.

The server decides which pages offer the source. One that has `yt-dlp` on PATH
writes `<meta name="videoskillet-bridge" content="ytdlp">` into the document,
`src/sources/bridge.ts` reads it while `modes.ts` evaluates, and the option is
in the picker or it is not. So the same production bundle offers the source
under `serve` and withholds it on videoskillet.com, where nothing behind the
page could run `yt-dlp` anyway.

Setup is the binaries on `PATH`: `yt-dlp --version`, and `ffmpeg -version` for
sites that publish video and audio apart. Clips are capped at 480 lines, which
is what the chain downscales to anyway. The dialog's size select lowers that cap
to 75% (360 lines) or 50% (240) through the `scale` query value, for a faster
download and decode; a source that reports no height ignores it. The selector
asks for h264 before av1 (the picture is decoded every frame, and h264 is
hardware everywhere) and for a single file carrying its own audio before a
merge. Downloads are cached in `$TMPDIR/videoskillet-yt`, keyed by URL, format
selector _and_ range, so each size is its own entry.

`/yt/progress?url=…` is a server-sent event stream carrying
`{loaded, total, stage}` off yt-dlp's own `--progress-template` lines, which the
app opens beside the fetch and closes when that settles, so the caption counts
bytes in the same words the archive.org download uses. A merge has no bytes to
report and says `merging…` instead.

**Ranges are slower per second and offered anyway.** A range makes yt-dlp cut
with ffmpeg over the site's streaming ladder rather than pull the format
straight: **39s for the first minute against 18.7s for the whole 38 MB file**.
So nothing asks for a range by default; it pays off on a two-hour film.

A URL that loads is added to the clip library as a third kind of entry beside
disk clips and kept rolls (`at: 'ytdlp'`). It keeps the address rather than the
bytes, so clicking the row fetches it again, which is instant while the bridge
still has the download. The range is part of the entry's identity, so the same
film trimmed and whole are two rows, exactly as they are two files in the cache.

## bender's engine in the lab

The lab's **Bender and the TV** and the pages under **Picture as sound** play
bender's own audio engine, bundled into `src/lab/bender/` and committed.

```
node scripts/benderpack.mjs           # from the bender checkout beside this one
node scripts/benderpack.mjs <path>    # from another checkout, such as a worktree
```

- **What it bundles:** bender's `src/embed/index.ts`, which is the instrument
  without its panel, and its AudioWorklet. The two files come to about 300 kB
  gzipped, and the page fetches them when a reader first plays it.
- **Why it is committed:** bender is not published as a package, and CI has no
  checkout of it to build from. The first line of each file names the bender
  commit it was built from.
- **When to run it:** after a change in bender that the lab should have. Edit
  `player.d.ts` by hand when the exports of `src/embed/index.ts` change.
  `benderTunes.test.ts` fails when a tune the lab plays was renamed or given
  another pad.
- **How the picture follows it:** the worklet reports about sixty times a second
  which drums sounded, the bass note, the voltage of its cells and each jump of
  its glitch buffer, stamped with the audio context's time. `src/lab/bender.ts`
  holds each report until `AudioState.nodeTime` says the room has heard it.
- **How a picture goes through the pedals:** `soundPicture.ts` writes a frame as
  stereo sound, one scan line after another, with brightness on the left, colour
  on the right and a sync dip at the start of each line. bender plays it as a
  loop and hands back its output. The receiver in the same file has to find the
  sync again, so a pedal that bends the sound rolls and tears the picture.
  `picturePlayer.ts` joins the two to the set, and `picturePedals.ts` holds the
  pedals and what each pad turns.
- **How a portrait rots:** **Portrait on a tape loop** sends one frame, finer
  and slower, and bender records its output back over it on every lap.
  `loopPedals.ts` turns the pedals down for that, since a lap multiplies what
  each one does. `PictureBoard.tsx` is the panel these pages share.
- **How a picture grows from nothing:** **No-input television** points a camera
  (`tubeCamera.ts`) at the set. As each lap ends, what the camera sees becomes
  the next frame of sound. The camera writes fresh sync on every lap, so the
  picture holds however hard a pedal pulls. A lap takes 0.225 seconds, which
  keeps a picture that turns over on every lap under three flashes a second.
- **How a picture is scratched:** **Picture on a record** (`recordPlayer.ts`)
  cuts the clip to a loop of a few seconds, a little ahead of the needle. bender
  turns the loop and hands back how far it has gone with each piece of sound,
  and `beltedSet.ts` draws the picture there. The beam follows the needle
  through a spring, which is what bends the picture on a scratch. A loop is the
  last few frames cut over and over all the way round, so the needle never
  jumps. The kit's tempo on that page puts three frames in a beat.

## The public archives (the one live dependency)

**Random Commons** searches `commons.wikimedia.org/w/api.php` and **Random
archive.org** searches `archive.org/advancedsearch.php`, both anonymously — no
proxy and no dev middleware, so unlike the yt-dlp bridge these work in the
deployed build. **Browse…** is the same two APIs asked a different question:
ranked rather than random.

The layering:

- `src/sources/pool.ts` — what the two have in common. `PoolPick` is the one
  type both roll, and the two real differences ride on it as fields. It also
  holds what has been downloaded, in two tiers — 96 MB in memory,
  least-recently-played out, over 256 MB in a Cache API store,
  least-recently-downloaded out. Measured per read: memory 0ms, disk 1ms to
  match then ~2.8ms/MB to materialise, network 3-20s. Keyed by the file url
  rather than the identifier, since a roll and a shelf entry read one item under
  different byte caps. Nothing there is load-bearing: no `caches`, a private
  window, a full quota or a corrupt entry all fall through to a download. The
  disk budget is a slice rather than the lot, because the origin quota was
  measured at 1.6 GB here and is shared with the file stash, which copies the
  user's own clip into OPFS — their footage outranks a re-downloadable advert.
- `src/sources/commons.ts`, `archive.ts` — one flat list of tested query pools
  each, plus the readers that vet a response. Neither knows the other exists.
- `src/sources/pools.ts` — the front door. Everything above imports from here
  and never from the two modules under it, which keeps the engine to one roll,
  one resolve and one state slot per deck.
- `src/ui/clipLibrary.ts` — the shelf. There is no separate favourites store; a
  kept roll is the easy case of a clip, with no handle, no grant and no re-link.

```
node scripts/poolcheck.mjs http://localhost:5199/app
```

`poolcheck` runs its checks over one browser session and a handful of live
requests. Run it when touching either source module, or when a pick starts
coming back empty. Four things it watches are outside this project and invisible
to the test suite: Commons changing its mind about `descriptionurl` or
`gsrsort=random`, its transcode ladder being rebuilt, archive.org's
`sort[]=random` ceasing to be stably seeded (which is what `PAGE_SPAN` exists
for), and `archive.org/services/img/` going away — that last is what lets the
browser show a clip without downloading it, and its loss would turn the grid
into a page of empty boxes with nothing else complaining.

**Why archive.org picks are downloaded whole rather than streamed.**
`/metadata/` and `advancedsearch.php` both send
`access-control-allow-origin: *`, but `/download/` and `/serve/` 302 to a
storage node that sends no `access-control-*` header at all — so with
`crossOrigin='anonymous'`, which `ui/videoSlot.ts` sets unconditionally, the
element does not merely taint, it **refuses to load**. `/cors/<id>/<file>` is
the route that works. The catch is that **`/cors/` ignores `Range`** — it
answers `bytes=0-1000` with 200 and the whole file — so `video.seekable` only
covers what has downloaded and a far seek is **silently clamped**: no error, no
`seeking` event, playback carries on. On a 628 s clip, `seekable [[0, 4.3]]` and
`currentTime = 502.4` read back as `4.3`. That breaks cue loops and scrub, not
playback, which is why it is easy to miss. Fetching to a Blob and handing over
an object URL fixes it — same-origin, so fully seekable _and_ untainted — at the
cost of the whole file up front at ~5 MB/s, which is what the size cap is for.

Two more archive.org failures that look like nothing. **Theora is gone from
browsers and is usually the smallest file in the ladder**, so any "prefer small"
rule reaches straight for it — `canPlayType('video/ogg')` is now `''` and the
element does not error, it fires `loadeddata` and reports `videoWidth` of **0**.
And **`archive.org/metadata/<id>` intermittently takes 33 s** and then returns
no `files` at all; without a per-request deadline these stack and a roll looks
like a hang.

**Picking a rendition:** `h.264 IA` (the newer `.ia.mp4`) is the derivative most
items carry and is usually the small one — 3 MB against an 89 MB master of the
same commercial. Filtering on `h.264` alone, the obvious guess, matched 1 item
in 5; adding `h.264 IA` took the same pools to 3–4 in 5. Every numeric field
arrives as a _string_ and `length` is sometimes a timestamp, so `Number()` gives
NaN.

**Pool yields, measured by rolling the live APIs.** archive.org, usable items
per random sample at a 24 MB cap: `vhsopenings` 7/11, `vhscommercials` 7/11,
`classic_tv_commercials` 9/13 — all 15–30 s idents, logos and ads. `prelinger`
needs a 64 MB cap and still lands only ~3/11. Empty or useless: `vhskids`,
`vhsmovies`, `machinima`, `computerchronicles`, `educationalfilms`. Commons,
counting pages whose derivatives hold a `transcodekey`:
`deepcat:"Time-lapse videos"`, `"Videos of fountains"`, `"Videos of clouds"`,
`"Videos of fire"` and `"Videos of trains"` all 12/12, `"Videos of animals"`
11/12, `"Underwater videos"` 9/12. **`"Videos of cities at night"`,
`"Videos of waves"` and `"Videos of aurorae"` return zero pages** — don't add
them back; their absence is why the video channels carry none of the neon the
photo channels lean on. Video pools being this much thinner than photo pools is
the whole argument for archive.org as the video source. The Commons API 429s
after roughly ten quick probes.

Two fields the browser leans on are optional, and neither failing would look
like a failure: Commons returns a clip's `duration` alongside the thumbnail,
where archive.org's search returns `runtime` on roughly one item in three. What
that search will _not_ honestly tell you is how big a pick is — `item_size`
counts every file in the item and was measured between 1.0x and 2176x the
rendition a roll would download, so the size comes from the metadata read at
pick time instead.

## URL parameters

A link specifies a look. The address bar carries the readable form —
`#set=noiseIre:9`, every control that left stock, by name — so a look on screen
can be read off it, edited in place, or handed to a harness. **share** in the
board menu writes the other one: `#p=`, the same controls packed into bytes
(`src/ui/packed.ts`) and four times shorter.

Both live after the `#`, and the app writes nothing to the query. The hash never
reaches the server, so a look is not in anyone's request log and each shared one
is no longer its own cache key. Every link written before this carries `?` and
still opens: `pageSearch()` reads the hash when there is one and the query
otherwise, and the first write of such a session moves it across. The catch is
that a hash change on an open page does not reload it, so `useUrlState` listens
for `hashchange` and reloads.

| Param                | Meaning                                                |
| -------------------- | ------------------------------------------------------ |
| `#preset=`           | load a built-in preset by name                         |
| `#p=`                | the same controls packed into bytes — what a share has |
| `#set=key:value,…`   | the look by name — what the bar carries                |
| `#mod=t:src:hz:d,…`  | modulation routings (target, source, rate, depth)      |
| `#iurl=` / `#iurlb=` | image source A / B                                     |
| `#vurl=` / `#vurlb=` | video file address for A / B, played as-is             |
| `#src=` / `#srcb=`   | source kind for A / B (a `wiki-*` channel rolls)       |
| `#dbg=1..6`          | signal taps (composite, luma, chroma, burst, scope)    |
| `#surprise`          | roll a random preset stack on load                     |
| `#seed=n`            | put every roll this session makes on that seed         |
| `#gpu=low-power`     | run on the integrated GPU instead of the discrete one  |
| `#vidbitmap`         | force the bitmap video path where zero-copy exists     |
| `#vidext`            | use the zero-copy video path in Firefox too            |

Example: `/app/#iurl=/sample.jpg&preset=dirty%20mix`. Either half of the bar is
read, so every one of these also works spelled `?`, which is what the harnesses
pass.

A packed look opens with two characters of seal and a `.` — twelve bits over the
bytes — so a link cut short in a chat window or pasted with a character turned
is refused with a banner rather than decoded to a prefix of itself. A link with
no seal is one from before it existed. The loader never keeps `#preset=` on the
bar once the look has been written: the look omits every control at stock, and a
preset left underneath would fill those back in.

Everything a packed link's meaning rests on outside the link — each control's
wire number, step, default and choices, and the two lists `#mod=` reads by
position — is pinned in `src/ui/packed.golden.txt`. Retuning any of them fails
the build with the control named; `npx vitest run src/ui/packed.test.ts -u`
admits the change, and the diff is the record of what existing links will do. A
packed value is a count of the control's own `step` from zero, which is what
keeps an old link honest: widening a range leaves every link that names the
control reading as it always did.

`#iurl=` is what stops a shared link handing the reader a _different_ picture.
`#src=wiki-random` names the pool, so a link carrying it alone rolls again on
the far end. A Commons file is already a public address, so the link carries
that and leaves the channel out. **An archive.org roll is the exception and
deliberately carries no address**: its bytes reach the tab as a whole-file
download behind a `blob:`, and the one path a browser can read it from ignores
`Range`, so a reader handed that url would get a clip whose scrub bar silently
clamps. That deck sends `#src=ia-random` and the reader rolls their own. A saved
look carries the pool without the address, which is why `writeProfileParams`
blanks a pool deck's address before it writes.

`#gpu=low-power` is the exception to "a link specifies a look" — it changes only
which chip draws. The app asks for the discrete GPU because the integrated one a
hybrid laptop hands out by default measured 3x the frame time (9.34 vs 3.38 ms).
Two reasons to override: Firefox keeps a GPU awake for as long as a device is
open on it, so the discrete card never autosuspends while the app is up; and
when something looks driver-shaped, "does it still happen on the other GPU"
wants answering without a rebuild.

## Pre-commit hook

`.husky/pre-commit` runs lint-staged with check-only tasks: `oxlint`,
`oxfmt --check` and `prettier --check` on the staged files. A commit that
touches a control, a preset, a source mode or a page `scripts/docgen.mjs` writes
also runs `docgen --check`, so a forgotten `pnpm docgen` fails the commit
instead of the next release. A commit that fails a check is refused and the
files are left as they were. Run `pnpm lint:fix`, `pnpm format` or
`pnpm docgen`, then commit again.

The hook passes `--no-stash --no-hide-partially-staged --fail-on-changes`,
because several agents commit from one worktree and one index. lint-staged's
defaults act on the whole tree. Measured with lint-staged 17.6 on a commit made
with `git commit -- src/ui/format.ts`, while a task appended a line to
`docs/WRITING.md` to stand in for another agent saving a file:

- With the defaults, the commit took `docs/WRITING.md` as well. After the tasks,
  lint-staged runs `git add` on every file whose unstaged diff changed while
  they ran, and it adds to the default index as well as the commit's.
- With the defaults and a failing task, lint-staged ran `git reset --hard HEAD`
  and applied its backup stash. The line appended during the run was gone.
- The backup is a real entry in `refs/stash`, which every worktree of the
  repository shares, and lint-staged drops it by its position in the list.
- With the flags and check-only tasks, the same commit was refused with "Tasks
  modified files and --fail-on-changes was used!". The appended line stayed in
  the working tree, unstaged.

With these flags lint-staged writes nothing to the working tree, the index or
`refs/stash`. Each commit prints a warning that skipping the backup "might
result in data loss". The backup protects files that tasks rewrite, and these
tasks rewrite none. The message after a `--fail-on-changes` refusal mentions
restoring from a stash. No stash was made, and nothing needs restoring: commit
again once the other edit has landed. A partially staged file is checked as it
is on disk, including its unstaged lines.

`pnpm sync:check` compares the shared regions against the sibling repo's primary
checkout. A change to a shared region therefore fails its pre-commit warning
until both repos have landed it.

## Unit test traps

- `src/ui/rerender.dom.test.tsx` mounts the App once per `describe`, so its
  tests share the open stage. `openGroup` clicks the stage button, and a test
  that opens a stage another test left open closes it. Add new cases after the
  existing ones.
- `src/ui/signalDiagrams.ts` reads its flag from storage at import and keeps the
  value in module state. A test that turns the diagrams off has to turn them
  back on.

## Releases

`scripts/push.mjs` cuts every release and every push to `main`.

- `pnpm pat`, `pnpm min` and `pnpm maj` bump the version, tag it and push.
  `pnpm ship` pushes the commits on `main` without a bump; Pages deploys on
  every push.
- Before anything slow, the script refuses a dirty tree, a branch other than
  `main`, a checkout behind origin, and a version at or below origin's highest
  tag.
- It then runs lint, `sync:check --strict`, format, the compiler check,
  typecheck, the tests, the build and, for a release, `jsr:check` and
  `npm:pack`. A `docshots:check` failure only warns.
- A release pushes the work and waits for CI's `check` and `render` jobs before
  it bumps the version. After the final push, the script waits for every
  workflow on the commit, which for a release includes `release.yml`.
- `scripts/wait-for-ci.mjs` does the waiting, and is shared with bender.
  `CI_WAIT_MINUTES` bounds it (default 45).
- `release.yml` leaves the GitHub release as a draft; publish it from the
  Releases page.

## Further reading

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — pass graph, buffer layouts, adding a
  control end to end
- [`OPTIMIZATIONS.md`](OPTIMIZATIONS.md) — what these measurements decided
- [`EDITOR.md`](EDITOR.md) — glitch transitions, and the export an editor can
  conform
- [`CURATION.md`](CURATION.md) — screening presets, and what the eye added to
  the numbers
- [`adr/`](adr/) — the decision records
- [`EFFECTS.md`](EFFECTS.md) — every control, **generated** by
  `scripts/docgen.mjs`. Edit `src/ui/controls.ts`, then run `pnpm docgen`;
  `pnpm build` runs `--check` and fails on a stale copy
