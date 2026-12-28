# Build on the engine

The engine that runs the app is a package on npm,
[`videoskillet`](https://www.npmjs.com/package/videoskillet), and on JSR,
[`@videoskillet/videoskillet`](https://jsr.io/@videoskillet/videoskillet). It
runs the whole signal path on a canvas you give it, so you can build a page with
your own controls around the same simulated TV.

## The lab

[videoskillet.com/lab/](https://videoskillet.com/lab/) holds small experiments
built on the package alone: your own camera on a TV, studio equipment such as a
camera aimed at its own monitor, faults between the station and the set, and
faults inside the set.

Each experiment has a Code button. Its Example tab is one HTML file that runs
the experiment on its own and imports only the package from esm.sh. The Live
state tab writes out the calls that reproduce what is on screen. The example
files are in
[`public/lab/examples/`](https://github.com/cmdcolin/videoskillet/tree/main/public/lab/examples),
and the experiments themselves are React components in
[`src/lab/stories/`](https://github.com/cmdcolin/videoskillet/tree/main/src/lab/stories).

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

Start the engine through `superviseEngine`, which replaces it when the browser
loses the GPU, as after a driver reset or a sleep. `Engine.create(canvas)`
starts one with no replacement, as the lab's examples do.

Leave the GPU device alone when you stop. Destroying one that has drawn to the
page stops some browsers painting the tab at all
([ADR 0004](adr/0004-never-destroy-a-presenting-device.md)).

```ts
import { superviseEngine } from '@videoskillet/videoskillet'

const stop = superviseEngine(canvas, {
  adopt: engine => engine.applyControls({ rfSnow: 0.3, ghostGain: 0.4 }),
  onFatal: f => console.error(f.title, f.body, f.detail),
})
```

`adopt` runs for the first engine and for every replacement, so set your picture
source and modulation there. Without it, a replacement takes over only the
controls, caption and switches.

## Controls and sources

- `applyControls(patch)` and `setControl(key, value)` set controls.
  [`llms-full.txt`](https://videoskillet.com/llms-full.txt) lists every control
  by key with its range, its default and what it breaks.
- `setImageSource(bitmap)` and `setVideoSource(video)` set the picture.
- `setModSlots(slots)` attaches oscillators to controls, as the app's modulation
  bay does.
- `setCaption(text)` sets the text that the caption decoder and the character
  generator draw.
- `sendCaption(text)` adds live captions to line 21. Turn the decoder on with
  the `cc` control.
- `setTvDisplay({ corner, line })` draws the set's own green channel number and
  status line. A `█` in the line draws a solid block, as a volume bar does.
- `preview(controls)` shows other controls until you call `preview(null)`.

The package holds the signal path and leaves out the app's presets and slider
ranges. Without the ranges, `applyControls` checks only that each value is a
finite number, so keep values inside the ranges `llms-full.txt` gives. The
control set changes between releases, so pin the version you build against.
