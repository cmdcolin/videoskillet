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

The agent has four ways to drive the tab:

- **The engine.** `window.vf` is the live engine, and two methods cover most
  work:

  ```js
  window.vf.applyControls({ bGain: 1, bGenlock: 1, bKey: 1, bKeyHueDeg: 241 })
  window.vf.getControls()
  ```

  `applyControls` takes any subset of control keys and leaves the others where
  they are. A value out of range clamps to the slider's range, and a key the app
  does not have is left out. It returns `{applied, clamped, rejected, unknown}`,
  so the agent can tell which values were applied.

- **A whole board.** `window.vfBoard` applies and reads the board in one call:

  ```js
  window.vfBoard.apply('#preset=vhs&set=noiseIre:9&mod=')
  window.vfBoard.read()
  ```

  `apply` takes a link, a bare query such as `preset=vhs&set=noiseIre:9`, or a
  whole board text, and lands the sources, the controls and the modulation bay
  in one step that `ctrl+z` undoes. Every control the link does not name goes
  back to stock, and a link with no `mod=` stops all motion. It returns
  `{unknown, damaged}`: the `set=` keys that are not controls, and whether a
  packed `p=` look failed its check. `read` returns the board as text.
  `window.vfBoard.demos()` lists the gallery's demos as `{name, says, link}`,
  and `apply(link)` lands one, sources included. `window.vfBoard.controls()`
  lists every control as `{key, label, min, max, step}`, the range its slider
  covers.

- **The lab.** On a lab page, `window.vfLab` opens and plays the experiments,
  beside the same `window.vf` engine:

  ```js
  window.vfLab.help()
  window.vfLab.apply('#story=pinmatrix')
  window.vfLab.pins.set(['walk-camera', 'chaos-turn', 'env-gain'])
  window.vfLab.pins.rate('walk', 1.5)
  ```

  `stories()` lists the experiments, `read()` returns the address of what is on
  screen, and `apply(link)` opens a link. `show(url)` puts a video from a link
  on the set, as `vurl=` in the address does. `watch()` returns the clip's
  brightness and motion, the seconds since it last cut, and the sound's level
  and beat, so a script can react to the picture. `hit(name)` knocks the set
  once and lets it settle, on any experiment, and `hits()` lists the names. A
  link without `story=` changes only the settings it names. While the pin matrix
  is open, `vfLab.pins` changes its pins, rates and depth without reopening the
  board, and `describe()` lists the pin names it takes, and `pins.auto(true)`
  lets the board play by itself, as **Play by itself** does. `pins.patches()`
  lists boards of pins that go in together, and `pins.patch('overload')` puts
  one in, as the **Patch** line and the keys 1 to 9 do. A patch with the kick in
  it follows the beat, and it starts the Fast techno loop when no sound is
  playing. A patch such as `zebra` also carries a rig: settings that go on over
  the board's own and stay until another patch goes in or every pin is pulled.
  `describe().rig` names the patch whose rig is on, and `rig=zebra` in a link
  opens on it. A Ring pin waits for `strike()`, as an Envelope pin does.
  `pins.rewind('kick', 2)` jumps the picture two sixteenths back on every kick
  of a loop played from its score and plays on from there, while the clip and
  the sound run on. The voice is `kick`, `backbeat` or `hat`, `{ repeats: 4 }`
  plays the stretch four times, `{ reverse: true }` plays it backwards, and
  `rewind(null)` turns it off. The pin matrix also plays from a MIDI controller
  after you press **Connect MIDI**. Pads from C2 toggle the pins, a source at a
  time and then the next knob, CC 0 to 3 set the first four rates, and CC 4 sets
  the depth.

  The pin matrix lists every routing running on the engine, one to a row, with a
  meter that follows it. A routing you add with `vf.setModSlots` gets a row too:

  ```js
  window.vf.setModSlots([
    ...window.vf.getModSlots(),
    {
      id: 1,
      target: 'tintDeg',
      source: 'sine',
      rateHz: 1,
      depth: 0.1,
      min: -180,
      max: 180,
    },
  ])
  ```

  Give each of yours an id under 1000 of its own. They stay in while pins change
  and travel in the page's link. They come out when a patch goes in, on **Pull
  all pins**, on their row's **Pull**, or when you write the list without them.
  A pin you leave out of the list comes off the board.

  `vfLab.steps` writes the Steps loop on any experiment: a bar of sixteenths for
  each of kick, clap, hat and acid, repeated for four bars at 136 BPM.
  `steps.set('kick', [1, 4, 7, 11, 13])` sets a voice's bar, with steps counted
  from 1, `steps.toggle('clap', 5)` flips one step, and `describe()`, `reset()`
  and `play()` do what they say. A change is heard about a step later. The kick
  strikes the picture as the lab's own loops do, the clap is the backbeat that
  strikes the Envelope and Ring pins, the hats strike the Hat pins, and each
  acid note sets the Note pins to its pitch and holds it until the next note.
  `pins.patch('burst')` plays the Song, a 20-bar loop at 136 BPM with an intro,
  a build, a drop, a break and a second drop, and its board moves on with the
  song's bars. The intro and the build bloom a camera loop blue and magenta, the
  first drop grains the picture through a keyed colour loop, and the second drop
  tears it through a decoder box whose timing slips on each kick. Every kick
  punches the picture in. `pins.describe().scene` names the board that is in,
  and a pin changed by hand stops the boards from moving on.

  `vfLab.play(url, score)` plays a real song from a link and plays the picture
  from the song's score, as the lab plays its own loops. The score is
  `{ bpm, start, steps, kick, backbeat, hat, notes }`: `start` is the second the
  song's first sixteenth falls on, `steps` is its length in sixteenths, and
  `kick`, `backbeat` and `hat` list the sixteenths, counted from 0, on which
  each voice plays. `notes` gives each sixteenth's note in semitones, or null. A
  score with no backbeat takes the offbeat hats. `vfLab.play(url)` with no score
  works one out from the sound in about five seconds and resolves to it, so a
  script can plan the picture from the song's bars. It resolves to `null` for a
  song with no steady beat, which plays from the engine's live detector instead.
  A song dropped on the page or picked in the app is scored the same way.
  `vfLab.apply('#story=audioglitch&patch=song')` plays the whole set from the
  song's parts: each kick knocks the picture or clears a loop that has grown
  over it, a clap in a break throws the picture round a magnet, a build grows
  stripes until the kick comes back, and the look changes every eight bars.
  `pins.patch('slant')` puts the tune on horizontal hold, so the picture shears
  to a new angle on every note, and `pins.patch('melody')` puts it on the tint.
  A patch with a Hat or Note pin starts the Steps loop when no sound is playing.
  The pin matrix shows the pattern as a grid, and `beat=` in the address carries
  it.

- **The command palette.** `ctrl+k` (`⌘k`) opens a text box that takes a
  control's name and a value in one line, such as `head switch 9` or `noise 12`,
  and a preset or action by name, such as `vhs` or `still`. Each row shows
  `current → target` before Enter commits it.

### Scripted runs

A coding agent with a shell can also launch its own browser with Playwright or
Puppeteer and call `window.vf` the same way. Use this for batch work, such as
rendering a still for each of twenty looks:

```
node scripts/shot.mjs 'http://localhost:5199/app/#preset=vhs&set=headSwitchShiftUs:9' out.png 6000
```

The link the page opens on sets the sources: `#src=webcam&vurlb=<url>` puts the
camera on A and a video file on B. On Linux, drive Firefox Nightly from a
harness; `scripts/shot.mjs` launches it with the right prefs.

## Reading the board back

The picture is a `<canvas>`, so a screenshot shows what a fault looks like and
never what a control is set to. Read state as text:

- `window.vf.getControls()` returns every control's value.
- `window.vfBoard.read()` returns the board as text, the same block the sidebar
  shows.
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
- **`#set=` ignores an unrecognized key** and reports no error. Read the address
  bar or `getControls()` back after writing, or apply the link with
  `window.vfBoard.apply`, which returns the keys it left out as `unknown`.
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
