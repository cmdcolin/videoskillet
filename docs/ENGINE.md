# Build on the engine

The engine that runs the app is a package on npm,
[`videoskillet`](https://www.npmjs.com/package/videoskillet), and on JSR,
[`@videoskillet/videoskillet`](https://jsr.io/@videoskillet/videoskillet). It
runs the whole signal path on a canvas you give it, so you can build a page with
your own controls around the same simulated TV.

## The lab

[videoskillet.com/lab/](https://videoskillet.com/lab/) holds small experiments
built on the package alone: a TV with a remote and rabbit ears, your own camera
on a TV, studio equipment such as a camera aimed at its own monitor, faults
between the station and the set, and faults inside the set.

Each experiment has a Code button. Its Example tab is one HTML file that stands
the experiment up on its own, with its controls, and imports nothing but the
package from esm.sh. The files are in
[`public/lab/examples/`](https://github.com/cmdcolin/videoskillet/tree/main/public/lab/examples),
and a test checks that each one imports only the package and sets only controls
the engine has. The Live state tab writes out the calls that reproduce what the
experiment has set on the engine at that moment.

The experiments themselves are React components in
[`src/lab/stories/`](https://github.com/cmdcolin/videoskillet/tree/main/src/lab/stories).
A lint rule limits `src/lab` to importing `src/core`, which is what the package
contains, so the lab uses only what a page outside this repository can install.
The experiments with a diagram to drag are the exception: they draw the app's
own signal diagrams, which they reach through `src/ui/LabDiagram.tsx`, the only
file of the app the rule lets the lab import.

## Installing

```
npm install videoskillet
deno add jsr:@videoskillet/videoskillet
npx jsr add @videoskillet/videoskillet
```

The engine needs a browser with WebGPU. The examples below import from
`@videoskillet/videoskillet`, the JSR name; on npm, import from `videoskillet`
instead.

## Starting an engine

`superviseEngine` is in the package from the release after 2.25.17. On 2.25.17,
start the engine with `await Engine.create(canvas)`, as the lab's examples do.

Start the engine through `superviseEngine` rather than `Engine.create`. A GPU
device can be lost to a driver reset or a sleep, and a discrete card can stop
completing work under a hidden tab. The supervisor replaces the engine on a
fresh device each time that happens. When you stop it, the supervisor hands the
device on to the next engine and never destroys it, because destroying a device
that has presented stops some browsers painting the tab at all
([ADR 0004](adr/0004-never-destroy-a-presenting-device.md)).

```ts
import { superviseEngine } from '@videoskillet/videoskillet'

const stop = superviseEngine(canvas, {
  adopt: engine => engine.applyControls({ rfSnow: 0.3, ghostGain: 0.4 }),
  onFatal: f => console.error(f.title, f.body),
})
```

`adopt` runs for the first engine and for every replacement, with the engine
being replaced as its second argument. When you leave it out, the supervisor
calls `carryOver`, which gives the replacement the controls, caption and
switches of the engine it replaces. Set your picture source and any modulation
again in `adopt`, because `carryOver` copies only the state it can read back
from the engine.

## Controls and sources

- `applyControls(patch)` and `setControl(key, value)` set controls.
  [`llms-full.txt`](https://videoskillet.com/llms-full.txt) lists every control
  by key with its range and default, and the [effects reference](EFFECTS.md)
  describes each one by the name the panel gives it.
- `setImageSource(bitmap)` and `setVideoSource(video)` set the picture.
- `setModSlots(slots)` attaches oscillators to controls, as the app's modulation
  bay does.
- `setCaption(text)` sets the text that the caption decoder and the character
  generator draw.
- `sendCaption(text)` queues live captions on line 21 alone. Each call's text
  goes out once behind the text still being sent, as a roll-up caption, and the
  character generator keeps the text `setCaption` gave it. Turn the decoder on
  with the `cc` control.
- `setTvDisplay({ corner, line })` sets the set's own green channel number and
  status line, drawn on the set's raster after decoding. Each `█` in the line
  draws a solid block, as a volume bar does, and empty strings clear both.
- `preview(controls)` shows other controls until you call `preview(null)`.

The package holds the signal path and leaves out the app's presets and slider
ranges. Without the ranges, `applyControls` checks only that each value is a
finite number, so keep values inside the ranges `llms-full.txt` gives. The
control set changes between releases, so pin the version you build against.
