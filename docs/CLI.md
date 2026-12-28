# The command line

`videoskillet` is the app's engine with no browser around it, and it does two
things.

**It renders a file.** The command puts a look over a clip or a still on disk
and writes ProRes 4444 that an editor can open.

```
videoskillet in.mp4 out.mov --look='<a link copied from the app>'
videoskillet photo.jpg out.mov --preset=wornTape --seconds=8
videoskillet out.mov --look='<a link that names its own source>'
```

**It hosts the app.** `videoskillet serve` serves the app at a local address,
with one source the hosted copy at videoskillet.com cannot offer: the video-URL
option, which fetches a clip with yt-dlp. See
[Serving the app](#serving-the-app).

Each release packages both in a single executable, so neither needs a checkout
or a toolchain. From a clone the same program is `pnpm render`, which takes the
same arguments. Substitute it for `videoskillet` in the examples on this page.

## Installing

Take the binary, or run it from a clone. A render needs ffmpeg on PATH to decode
and encode, ffprobe to read the input's length, and a GPU that Deno can reach,
since the shaders execute on Deno's own WebGPU.

`serve` needs none of that. It needs [yt-dlp](https://github.com/yt-dlp/yt-dlp)
on PATH for the video-URL source, and nothing at all for the rest of the app.

<!-- tabs: How to install -->

### The binary

The [releases page](https://github.com/cmdcolin/videoskillet/releases) has one
executable per platform, each holding the renderer, the engine and a Deno
runtime:

```
tar xzf videoskillet-x86_64-unknown-linux-gnu.tar.gz
mv videoskillet-x86_64-unknown-linux-gnu videoskillet
./videoskillet in.mp4 out.mov --preset=vhs
```

Linux and macOS are built for x86_64 and aarch64 and ship as `.tar.gz`; Windows
is x86_64 and ships as a `.zip` holding a `.exe`. `SHA256SUMS` beside them
covers every archive. A download is around 30 MB and unpacks to about 100 MB,
most of it the runtime.

### From a clone

```
git clone https://github.com/cmdcolin/videoskillet
cd videoskillet
pnpm install
pnpm render in.mp4 out.mov --preset=vhs
```

Node and pnpm build the engine bundle and [Deno](https://deno.com/) runs it.
`pnpm render` rebuilds the bundle on every run, so the first one takes a few
seconds longer.

A binary contains the engine it was built with, so render from a clone to test
an edit you are making.

#### Building a binary

`pnpm render:compile` writes `bin/videoskillet` for the machine it runs on.
`deno compile` cross-compiles, so
`node scripts/render/compile.mjs --all --out=dist-bin` builds every platform
from any one of them. `.github/workflows/release.yml` calls the same script on a
version tag, which is where the release archives come from.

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

`--look` reads the link with the parser the app uses, so one link sets the
board, the modulation bay, the source mode, the caption and the seed. A still or
clip the link names by URL (`iurl`, `vurl`, `iurlb`, `vurlb`) is fetched when no
file is given for that deck, and the render says which URL each deck took. A
`yt` source is not fetched.
[`llms-full.txt`](https://videoskillet.com/llms-full.txt) lists every control
name that `--set` takes.

`prores` is the default and the codec to cut with. `h264` writes High 4:4:4
Predictive, which x264 encodes and no browser does, so the file stays small and
keeps its chroma; some players decline the profile. `preview` writes 4:2:0 High
with the index at the front, which opens anywhere.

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

One engine runs from the first scene to the last, so trails, feedback loops and
sync trouble carry from each scene into the next. Whatever a scene leaves out
carries on from the scene before it: the second scene above changes the clip and
keeps the board, and the third changes the board and keeps the clip.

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

Two renders of one take produce the same file, sound included. `--seed` fixes
the random sequence, the render supplies its own clock, and each audio window is
cut at the frame being rendered.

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

## Output

The last argument is the output path, and its extension picks the container:
`.mov` for ProRes, `.mp4` for the H.264 codecs.

Length comes from the input. A clip renders for as long as it runs, `--seconds`
overrides that, and a source with no inherent length — a still, a pattern, a
link naming the synth — renders ten seconds by default.
