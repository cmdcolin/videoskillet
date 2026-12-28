# The command line

`videoskillet` renders a look over a clip or a still, with no browser open, and
writes ProRes 4444 that an editor can open:

```
videoskillet in.mp4 out.mov --look='<a link copied from the app>'
videoskillet photo.jpg out.mov --preset=wornTape --seconds=8
videoskillet out.mov --look='<a link that names its own source>'
```

`videoskillet serve` hosts the app on your machine, where it can also play
YouTube and other sites through yt-dlp. See [Serving the app](#serving-the-app).

## Installing

A render needs ffmpeg and ffprobe on PATH, and a GPU. `serve` needs neither, and
uses [yt-dlp](https://github.com/yt-dlp/yt-dlp) for video sites when it is on
PATH.

<!-- tabs: How to install -->

### The binary

Download the archive for your platform from the
[releases page](https://github.com/cmdcolin/videoskillet/releases) and unpack
it:

```
tar xzf videoskillet-x86_64-unknown-linux-gnu.tar.gz
mv videoskillet-x86_64-unknown-linux-gnu videoskillet
./videoskillet in.mp4 out.mov --preset=vhs
```

There are builds for Linux, macOS and Windows. Each one unpacks to about 100 MB
and needs nothing else installed to run `serve`.

### From a clone

```
git clone https://github.com/cmdcolin/videoskillet
cd videoskillet
pnpm install
pnpm render in.mp4 out.mov --preset=vhs
```

This needs Node, pnpm and [Deno](https://deno.com/). `pnpm render` takes the
same arguments as `videoskillet` in the examples on this page.

<!-- /tabs -->

## Serving the app

```
videoskillet serve
videoskillet serve --port=9000 --open
```

`serve` serves the app at `http://127.0.0.1:8787/app/` from the build inside the
executable, so it needs no network. The video-URL source appears when `yt-dlp`
is on PATH, and fetches a clip from any site yt-dlp supports.

| Flag            | Meaning                                             |
| --------------- | --------------------------------------------------- |
| `--port=<n>`    | which port to listen on; default 8787               |
| `--host=<addr>` | which address to bind; default 127.0.0.1            |
| `--dir=<path>`  | serve a build from disk instead of the embedded one |
| `--open`        | open the app in the default browser once it is up   |

The server answers this machine alone by default. `--host=0.0.0.0` opens it to
the network, which is how a phone or a second machine reaches it. It then
answers to this machine's addresses, its hostname and `<hostname>.local`.

Fetched clips are cached under `$TMPDIR/videoskillet-yt`.

From a clone the command is `pnpm serve`, which hosts whatever `pnpm build` last
wrote to `dist/`.

## Example renders

### A published link

![A curved band of raster sweeping across the frame, filled with fine horizontal red and cyan stripes over white, the geometry bending through a lens-shaped arc](img/render-link.webp)

```
videoskillet out.mov --look='https://videoskillet.com/app/?p=je.CoDoBwEEAbAEAKwCAfABAKCZAgXgAw2IIwSIAyFYBrAKEjwGmAEEuB4ZVADsBgr4OiSMCQDEAQDgAgAkAUQEBAAQA9wCAMXBAgCJngIAlf4DAI3tAw&mod=bendUs:lorenz:0.390279:0.27759,hvRing:sine:0.037599:0.090209&srcb=synth&src=sweep'
```

The link names the sources itself, so the command passes no input. This one is
**Wiggity** from the gallery.

### A photograph down a tape path

![A cat photographed and dubbed to tape: heavy coloured speckle over the whole frame, colour smearing sideways off every edge, and short bright dropout dashes across the picture](img/render-still.webp)

```
videoskillet public/sample.jpg out.mov --preset=wornTape --seconds=8
```

The photo stays put while the tape keeps moving under it.

### A test pattern through a VHS deck

![A multiburst test pattern through a VHS deck: the low-frequency gratings survive at full contrast, the middle ones fade, and the highest two bands are washed to flat grey](img/render-sweep.webp)

```
videoskillet out.mov --pattern=sweep --preset=vhs --seconds=2
```

The bands run from 0.5 to 5 MHz, and the top two wash out because they are above
the deck's luma bandwidth.

## Render options

The last argument is the output path: `.mov` for ProRes, `.mp4` for the H.264
codecs. A render is as long as its input, and a still, a pattern or the synth
renders ten seconds.

| Flag               | Meaning                                             |
| ------------------ | --------------------------------------------------- |
| `--look=<url>`     | a whole address bar copied from the app             |
| `--preset=<name>`  | a built-in preset by name                           |
| `--set=<k:v,…>`    | individual controls, applied over the above         |
| `--seconds=<n>`    | how much to render; default is the input's length   |
| `--fps=<n>`        | output rate; default 60, the simulation's own rate  |
| `--seed=<n>`       | random seed; the same seed gives the same file      |
| `--motion=<0..1>`  | the modulation bay's master amount                  |
| `--bpm=<n>`        | tempo, for routings locked to a clock               |
| `--fire=<s,…>`     | fire every one-shot routing at these times, seconds |
| `--pattern=<name>` | `bars`, `sweep` or `none`, overriding the link      |
| `--codec=<name>`   | `prores`, `dnxhr`, `ffv1`, `h264` or `preview`      |
| `--audio=<mode>`   | `auto`, `buzz`, `source` or `none`                  |
| `--audio-file=<p>` | the track driving the artifacts, when not the input |
| `--b=<path>`       | a clip or still on deck B, looped                   |
| `--scenes=<path>`  | a JSON list of scenes, rendered as one take         |
| `--quiet`          | no progress line                                    |

`--look` takes everything in the link: the board, the motion, the caption and
the seed. Clips and stills it names by URL are fetched, except from YouTube.
[`llms-full.txt`](https://videoskillet.com/llms-full.txt) lists every control
name that `--set` takes.

Cut with `prores`, the default. `h264` is small and keeps full colour, though
some players refuse it. `preview` opens anywhere and loses colour detail.

## Scenes

`--scenes` renders a sequence of clips and boards into one file:

```
videoskillet out.mp4 --scenes=scenes.json --bpm=138 --audio-file=song.wav --codec=preview
```

```json
[
  { "beats": 12, "clip": "candle.mp4", "start": 30, "preset": "livingCells" },
  { "beats": 12, "clip": "lights.mp4" },
  { "beats": 12, "arrive": "morph", "over": 2, "preset": "wornTape" },
  {
    "beats": 12,
    "clip": "dance.mp4",
    "arrive": "roll",
    "set": { "noiseIre": 9 }
  }
]
```

Trails and feedback carry from each scene into the next, and so does whatever a
scene leaves out. The second scene above changes the clip and keeps the board,
and the third changes the board and keeps the clip.

| Field                | Meaning                                                          |
| -------------------- | ---------------------------------------------------------------- |
| `seconds` or `beats` | how long the scene holds; beats need `--bpm`                     |
| `clip`, `start`      | the clip or still on deck A, and the second to start it from     |
| `b`                  | the clip or still on deck B, or `"none"` to switch it off        |
| `look`, `preset`     | a whole board, as a link or by name                              |
| `set`                | controls by name; alone, it changes only those controls          |
| `mod`                | routings, spelled as a link's `mod=`                             |
| `arrive`             | `cut`, `morph`, `tracking`, `roll`, `collapse`, `shuttle`, `dub` |
| `over`               | how many seconds a morph takes; default 1                        |

A morph begins when its scene does. The last five arrivals are faults: the
picture breaks during the end of the scene before, the cut lands on the beat
while it is broken, and it heals into the new scene.

Clips loop when a scene outlasts them, and their paths are relative to the
scenes file. Every clip is checked before the first frame renders. The clips'
own sound is left out, so name a soundtrack with `--audio-file`.

## Audio

The artifacts move with the input's sound, so the same look renders differently
over silence.

`--audio=auto` is the default: the input's track goes in, and the set's
intercarrier buzz is written beside it when the look turns the buzz up.

Two renders with the same `--seed` produce the same file, sound included.

## As a pipe stage

A `-` in place of the input or the output carries frames as raw RGBA on stdin or
stdout, so the renderer sits inside somebody else's ffmpeg pipeline:

```
ffmpeg -i in.mkv -vf "crop=1440:1080,yadif" -s 754x480 -pix_fmt rgba -f rawvideo - \
  | videoskillet - - --preset=vhs --audio-file=in.mkv \
  | ffmpeg -f rawvideo -pix_fmt rgba -s 754x480 -r 60 -i - -c:v prores_ks -profile:v 4 out.mov
```

Either end works alone: `videoskillet in.mp4 -` writes frames out, and
`videoskillet - out.mov` takes frames in.

Raw video has no header, so both ffmpeg commands need
`-s 754x480 -pix_fmt rgba`. A raw stdin has no length either, so the render runs
until the stream ends or `--seconds` cuts it short.

A render through a pipe has no sound. `--audio-file` still drives the artifacts;
mux the sound back on in the last ffmpeg.
