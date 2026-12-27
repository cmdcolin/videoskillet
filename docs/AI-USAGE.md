# Agentic AI usage

An AI agent can play videoskillet. Claude Code, or any agent that can reach a
browser, can open the app, set controls, read the board back and hand you the
link to what it built. You describe a look in words and the agent turns the
knobs.

<video
  controls muted loop playsinline
  poster="img/agent-build-poster.jpg"
  src="https://myloveydove.com/videoskillet/agent-build.mp4"></video>

The video shows the app's picture on the left and Claude Sonnet in Claude Code
on the right. The prompt is the one the **agent** button copies, followed by a
request to rebuild the Purplady gallery look from its plain photo one stage at a
time. The model reads the look's settings, puts the plain photo back, and
applies the stages in signal order, taking a screenshot after each one and
saying what changed: tape grain, timebase wobble, the decoder's violet, then the
chroma feedback loop. The waits between stages are cut out.

## Automate a running instance with Claude Code

Open [videoskillet.com/app/](https://videoskillet.com/app/) in Chrome, then
start Claude Code with its Chrome integration:

```
claude --chrome
```

Claude Code now works in your browser, including the tab the app is already
running in. Ask for a look in plain words:

```
In the videoskillet tab, put the color bars through a VHS deck with a bad head
switch, then slowly detune the subcarrier until the hue rolls. Give me the link
when it looks right.
```

The app's **agent** button, in the sidebar's masthead, copies a prompt that
starts the agent from the look on screen.

The agent has four ways to drive the tab. The desktop app's MCP tools carry the
board's verbs under the same names, such as `videoskillet_find` and
`videoskillet_measure`.

- **The board.** `window.vfBoard` finds, sets, routes, checks and undoes.
  `help()` describes every verb, so an agent can start there:

  ```js
  vfBoard.help()
  vfBoard.find('tape tear')
  vfBoard.set({ noiseIre: 3, colorUnderMix: 1, tbStickNs: 1500 })
  vfBoard.route({ tbStickNs: { source: 'hit', depth: 0.5 } })
  vfBoard.sound('video')
  await vfBoard.measure(5)
  vfBoard.undo()
  ```

  Every verb that changes the board returns `problems`, a sentence for each
  thing that did not land, with the nearest valid choice:

  ```
  No control "trackingError". Nearest: trackAmt, srcNoiseLine, cfbClockPct.
  fbZoom does nothing until mix above 0 (fbMix: 0.5).
  No source "kick". For that, use "hit". Sources are sine, triangle, …
  ```

  `state()` returns the preset, the sources, every control off stock, every
  routing running, the sound and the link as JSON. `measure(seconds)` says
  whether the picture is black, grey, still or moving, and how many of the kicks
  moved it. It judges a beat only above 20 frames a second, and it cannot tell a
  good picture from a bad one, so an agent still looks at a frame.

  `apply(link)` lands a whole board in one step that `ctrl+z` undoes:

  ```js
  vfBoard.apply('#preset=vhs&set=noiseIre:9&mod=')
  ```

  It takes a link, a bare query or a whole board text. Every control the link
  does not name goes back to stock, and a link with no `mod=` stops all motion.

  `arrive(link, how)` lands the same board with a transition, and resolves once
  it is up:

  ```js
  await vfBoard.arrive('#preset=wornTape', 'morph', 4)
  await vfBoard.arrive('#preset=vhs&vurl=https://…', 'roll')
  ```

  A morph slides the controls over the seconds given, 1 by default. `tracking`,
  `roll`, `collapse`, `shuttle` and `dub` are faults: the picture breaks, the
  board changes while it is broken, and it heals into the new one. A clip in the
  link gets up to ten seconds to load before the picture heals. For a sequence
  saved as a video, use [a scenes file](CLI.md#scenes).

  `demos()` lists the gallery's boards with a link each.

- **The lab.** On a lab page, `window.vfLab` has the same `find`, `state`,
  `set`, `route`, `measure` and `undo`, and each returns a promise. It also
  opens the experiments and plays songs. `/lab/` itself is a wall of pictures
  with no TV on it, so open an experiment there before calling the other verbs:

  ```js
  vfLab.help()
  vfLab.apply('#story=pinmatrix')
  vfLab.pins.patch('tearing')
  await vfLab.measure(5)
  vfLab.pins.set(['kick-tear', 'walk-camera'])
  await vfLab.route({ hvSagUs: { source: 'hit', depth: 0.3 } })
  ```

  `help()` covers every verb, including `hit(name)` for a one-shot knock,
  `steps` for writing a drum pattern, and `play(url, score)` for a song whose
  score drives the picture. The pin matrix lists every routing running on the
  engine with a meter beside it, a script's own included.

  `vfLab.play(url)` works a song's score out from its sound and resolves to it,
  so a script can plan the picture from the song's bars. Most songs take a few
  seconds, and one that changes tempo takes longer. A part with its own tempo
  has its own score under `stretches`, and `swing` says how late each of a
  beat's sixteenths plays. It resolves to `null` for a song with no steady beat,
  and it throws when the link has no sound the page can read.
  `vfLab.apply('#story=audioglitch&patch=song')` plays the whole set from the
  song's parts. `pins.patch('burst')` plays a 20-bar loop whose board changes
  with its intro, build, drops and break.

  `vfLab.apply('#story=bender')` opens bender, the sibling synth, and
  `vfLab.bender` plays it there. `play('tornacid')` starts a tune, and
  `pad(0.6, 0.4)` bends the sound and the picture together:

  ```js
  vfLab.apply('#story=bender')
  vfLab.bender.describe()
  vfLab.bender.play('scratched')
  vfLab.bender.pad(0.4, 0.9)
  ```

  `vfLab.apply('#story=pedals')` plays the picture itself as a sound through
  bender's pedals and draws it again from what comes out. `vfLab.pedals` works
  the pedals, and several can be on at once:

  ```js
  vfLab.apply('#story=pedals')
  vfLab.pedals.play()
  vfLab.pedals.stomp('gnash')
  vfLab.pedals.pad('boing', 0.8, 0.4)
  vfLab.pedals.strike('kick')
  ```

  `vfLab.apply('#story=tapeloop')` records one frame over itself through the
  pedals, lap after lap. `vfLab.pedals` works it the same way, and
  `vfLab.pedals.take()` starts again from the picture itself.

  `vfLab.apply('#story=noinput')` sends a camera's view of the set round as
  sound, so a pattern grows from nothing. The pedals work the same way, and the
  camera's settings are in the address:

  ```js
  vfLab.apply('#story=noinput')
  vfLab.pedals.play()
  vfLab.apply('#aim=0.577,0.5&mirror=1&leak=0.3')
  ```

  `vfLab.apply('#story=record')` cuts the clip to a record as sound. `scratch`
  drags it by hand, in turns from where the hand went on, and `scratch(null)`
  lets go:

  ```js
  vfLab.apply('#story=record&speed=45&belt=0.6')
  vfLab.pedals.play()
  vfLab.pedals.scratch(0)
  vfLab.pedals.scratch(-0.3)
  vfLab.pedals.scratch(null)
  vfLab.pedals.loop(4, { layer: true })
  vfLab.pedals.loop(1, { layer: false })
  vfLab.pedals.loop(null)
  ```

  `loop` keeps the last `4`, `2` or `1` beats of the clip going round, `'all'`
  of the record, or a `'still'`. `layer` lays the clip over the loop on every
  pass, and `bounce` plays it back and forth. `loop(null)` lets the clip back
  in. The address takes the same settings, as in `#loop=2&bounce=1&layer=1`, and
  starts the record again, so the layers on it go.

  The pin matrix also plays from a MIDI controller after you press **Connect
  MIDI**. Pads from C2 toggle the pins, a source at a time and then the next
  knob, CC 0 to 3 set the first four rates, and CC 4 sets the depth.

- **The engine.** `window.vf` is the engine under both.
  `vf.applyControls({...})` and `vf.getControls()` write and read controls
  directly, and those writes are not a step that `ctrl+z` takes back on its own.
  In the app, a routing written with `vf.setModSlots` lasts until the next
  change to the bay, so use `vfBoard.route`.

- **The command palette.** `ctrl+k` (`⌘k`) opens a text box that takes a
  control's name and a value in one line, such as `head switch 9` or `noise 12`,
  and a preset or action by name, such as `vhs` or `still`. Each row shows
  `current → target` before Enter commits it.

### Scripted runs

A coding agent with a shell can also launch its own browser with Playwright or
Puppeteer and call `window.vfBoard` the same way. Use this for batch work, such
as rendering a still for each of twenty looks:

```
node scripts/shot.mjs 'http://localhost:5199/app/#preset=vhs&set=headSwitchShiftUs:9' out.png 6000
```

The link the page opens on sets the sources: `#src=webcam&vurlb=<url>` puts the
camera on A and a video file on B. On Linux, drive Firefox Nightly from a
harness; `scripts/shot.mjs` launches it with the right prefs.

## Reading the board back

The picture is a `<canvas>`, so a screenshot shows what a fault looks like and
never what a control is set to. Read state as text:

- `vfBoard.state()` returns the board as JSON, and `vfBoard.read()` as the text
  the sidebar shows. In the lab, `vfLab.state()` does the same.
- `window.vf.getControls()` returns every control's value.
- The **board as text** section of the sidebar lists the look, both sources,
  every control off stock with its key, reading and stock value, every
  modulation routing, and the link. A link or a board pasted into the box under
  it is applied when **apply** is pressed.
- Every palette row is a button whose text contains the control's name, reading,
  kind and group.
- The address bar holds the link to the current look.

## Driving it by link

An agent that can only navigate can still set every control through
[the link](GETTING-STARTED.md#sharing-a-board). `#set=key:value,…` sets controls
by key, `#preset=` applies a preset, and `#mod=` sets modulation routings.
[`llms.txt`](https://videoskillet.com/llms.txt) is the reference, with an
example for every parameter, and
[`llms-full.txt`](https://videoskillet.com/llms-full.txt) lists every control
key, its range and the fault it models. Both are generated from
`src/ui/controls.ts`.

## Things that trip agents up

- **A backgrounded or minimized tab draws about one frame a second.** It still
  reports `visible`, so a screenshot of it is seconds stale. Keep the tab in
  front, or step frames with `window.vf.step()`.
- **A link opened in the address bar drops what it does not recognize** and
  reports no error. Apply it with `vfBoard.apply`, which lists what it dropped
  under `problems`.
- **A clip that is missing or unreadable leaves the last picture up.**
  `vfBoard.state().problems` names it.
- **A feedback look opens black without `#snow`.** The loop needs something to
  amplify, and `#snow` seeds it with a burst of noise.
- **A hash-only change does not reload the page.** The app notices and reloads
  itself after a moment, so wait before sampling.
- **`window.vf` is the concrete `Engine`**, and its methods can change between
  releases. `src/core/gpu/engineapi.ts` at the deployed commit lists them, and
  the tooltip on the app's name shows that commit.
- **On Linux, Chrome logs texture-allocation errors.** They come from the
  ANGLE/Vulkan driver and do not mean the app is broken.

## Changing the code

Agents wrote most of this codebase. An agent working on it starts at
[`CLAUDE.md`](../CLAUDE.md), which points at
[`ARCHITECTURE.md`](ARCHITECTURE.md), the [ADRs](adr/) and
[`DEVELOPMENT.md`](DEVELOPMENT.md). A control added to `src/ui/controls.ts`
works with every method above with no extra code: the palette indexes it,
`#set=` takes its key, and `pnpm docgen` writes it into `llms-full.txt`.
