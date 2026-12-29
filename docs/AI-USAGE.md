# AI agents

Describe a picture in words, and an AI agent can build it in videoskillet and
hand you the link. This works with Claude Code, or any agent that can reach a
browser.

<video
  controls muted loop playsinline
  poster="img/agent-build-poster.jpg"
  src="https://myloveydove.com/videoskillet/agent-build.mp4"></video>

In the video, Claude Sonnet rebuilds the Purplady gallery look from its plain
photo, one stage at a time, and takes a screenshot after each. The waits between
stages are cut out.

## Starting with Claude Code

Open [videoskillet.com/app/](https://videoskillet.com/app/) in Chrome, then
start Claude Code with its Chrome integration:

```
claude --chrome
```

Ask for a look in plain words:

```
In the videoskillet tab, put the color bars through a VHS deck with a bad head
switch, then slowly detune the subcarrier until the hue rolls. Give me the link
when it looks right.
```

**Connect an AI agent** in the app's menu has a prompt to copy, which starts the
agent from the picture on screen.

## Driving the page

`window.vfBoard` plays the app, and `vfBoard.help()` describes every verb to the
agent:

```js
vfBoard.help()
vfBoard.find('tape tear')
vfBoard.set({ noiseIre: 3, colorUnderMix: 1, tbStickNs: 1500 })
vfBoard.route({ tbStickNs: { source: 'hit', depth: 0.5 } })
await vfBoard.measure(5)
vfBoard.undo()
```

A verb that changes the board returns `problems`, which has a sentence for each
thing it could not do and the nearest valid choice:

```
No control "trackingError". Nearest: trackAmt, srcNoiseLine, cfbClockPct.
fbZoom does nothing until mix above 0 (fbMix: 0.5).
```

On a lab page, `window.vfLab` has the same verbs and a `help()` of its own. Its
verbs return promises. `/lab/` itself has no TV on it, so open an experiment
first with `vfLab.apply('#story=pinmatrix')`.

`window.vf` is the engine under both. Its writes skip the undo history, and its
methods can change between releases.

An agent with a shell can also launch a browser with Playwright or Puppeteer and
call the same verbs, which suits batch work such as a still for each of twenty
looks.

## Driving by link

An agent that can only open pages can still set every control through the
address. [`llms.txt`](https://videoskillet.com/llms.txt) has an example of every
parameter, and [`llms-full.txt`](https://videoskillet.com/llms-full.txt) lists
every control with its key, its range and what it breaks.

An agent that can type but not run scripts can press `ctrl+k` and enter a
control's name and a value, such as `head switch 9`. The **board as text**
section of the sidebar lists everything that is set.

## Things that trip agents up

- **A tab in the background draws about one frame a second**, so a screenshot of
  it is seconds old. Keep the tab in front.
- **A screenshot does not show what a control is set to.** Read
  `vfBoard.state()`.
- **`measure()` cannot tell a good picture from a bad one.** Look at a frame
  before calling it done.
- **A link opened in the address bar drops what it does not recognize** and
  reports no error. `vfBoard.apply(link)` lists what it dropped.
- **A clip that is missing or unreadable leaves the last picture up.**
  `vfBoard.state().problems` names it.
- **A feedback look opens black without `#snow`** in its link, because the loop
  needs something to amplify.
- **Changing only the part of the address after `#`** reloads the app after a
  moment, so wait before taking a screenshot.
- **On Linux, Chrome logs texture-allocation errors.** They come from the
  graphics driver, and the app is working.

An agent that is changing the code starts at [`CLAUDE.md`](../CLAUDE.md).
