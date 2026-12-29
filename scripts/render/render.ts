// Run a look over a video file, offline, with no browser in the room.
//
//   pnpm render in.mp4 out.mov --look='#p=mD.FbQB…'
//   pnpm render in.mp4 out.mov --preset=wornTape --seconds=10
//   pnpm render in.mp4 out.mov --set=noiseIre:9,hHold:0.2 --codec=prores
//   pnpm render --pattern=bars out.mov --seconds=5
//   pnpm render out.mov --scenes=scenes.json
//
// **Why this exists when the app already writes an MP4.** The app's **render video**
// is one take at a time, in a tab, in whichever browser you are sitting in —
// and what a browser will encode turned out to be the binding constraint on
// picture quality. `scripts/enccheck.mjs` measures it: H.264 4:2:0 scores
// 9.03 dB against one-pixel chroma detail through the app's own input path,
// where AV1 4:4:4 scores 42.63 — and Firefox, which this project develops
// against, will not encode 4:4:4 at all. Here the encoder is ffmpeg, so ProRes
// 4444 and DNxHR are one flag and the browser's codec roster stops mattering.
//
// It is also the honest shape for this simulator. Frame N is a function of
// every frame before it — the feedback loops see to that — so there is no
// seeking, and a renderer that walks a file from the top is not a compromise,
// it is the only correct way to do it. The FAQ's answer to "why not an NLE
// plugin" is the same argument.
//
// **It runs the app's own engine.** Not a copy of the pass graph: `entry.ts`
// bundles `core/gpu/pipeline.ts` itself, so a look renders here exactly as it
// renders in the tab. See `vite.render.config.ts` for why a bundle is involved.

import './runtime.ts'
import {
  AUDIO_RATE,
  decodeAudio,
  mux,
  OfflineAnalysis,
  resample,
} from './audio.ts'
import { buzzTrack } from './buzztrack.ts'
import {
  CODECS,
  ffmpegDecode,
  ffmpegEncode,
  isStill,
  probeFrames,
  rawSink,
  rawSource,
} from './ffmpeg.ts'
import { pattern } from './pattern.ts'
import { planScenes } from './scenes.ts'

// From the source rather than from the bundle: a bundle is JavaScript, so the
// types do not survive it, and `controls.ts` is plain TypeScript that Deno
// resolves directly. The values still come from the bundle — only a type
// crosses here, and `verbatimModuleSyntax` keeps it from becoming an import.
import type { Controls } from '../../src/core/controls.ts'
import type { AudioMode } from './audio.ts'
import type { Scene } from './scenes.ts'

// `videoskillet render in.mp4 out.mov` and `videoskillet in.mp4 out.mov` are
// the same command: rendering is what this program does unless another
// subcommand is named, and `main.ts` sends everything else here.
const args = Deno.args[0] === 'render' ? Deno.args.slice(1) : Deno.args

const flag = (name: string): string | undefined => {
  const hit = args.find(a => a.startsWith(`--${name}=`))
  return hit?.slice(name.length + 3)
}
const has = (name: string): boolean => args.includes(`--${name}`)
const positional = args.filter(a => !a.startsWith('--'))

if (has('help') || positional.length === 0) {
  console.log(
    `videoskillet render — the signal path over a file, offline.

  render <in> <out> [options]
  render <out> [options]          when the look names its own source
  render - - [options]            raw rgba on stdin and stdout, as a pipe stage

  --look=<url>                  a whole address bar off the app
  --preset=<name>               a built-in preset by name
  --set=<key:value,…>           controls by name, applied over the above
  --seconds=<n>                 how much to render (default: the whole input)
  --fps=<60|59.94>              output rate (default 60, the simulation's own)
  --seed=<n>                    the dice; same seed, same file
  --motion=<0..1>               the bay's master amount (default 1)
  --bpm=<n>                     tempo, for routings locked to a clock
  --fire=<seconds,…>            fire every one-shot routing at each of these
                                times, in seconds
  --pattern=<bars|sweep|none>   a generated source, over what the link says
  --codec=<${Object.keys(CODECS).join('|')}>
  --audio=<auto|buzz|source|none>
  --audio-file=<path>           the track that drives the artifacts, when it
                                is not the input (required with a raw stdin)
  --b=<path>                    a clip or still on deck B, looped; a WebM's
                                alpha reaches the keyer. A link's own iurl,
                                vurl, iurlb and vurlb are fetched when no
                                file is given for that deck
  --scenes=<path>               a JSON list of scenes, rendered as one take
  --quiet                       no progress line

A scene is {"seconds": 4} or {"beats": 8} with any of clip, start, b, look,
preset, set, mod, arrive and over. Whatever a scene leaves out carries on from
the scene before it. arrive is cut, morph, tracking, roll, collapse, shuttle or
dub. docs/CLI.md has an example.

--look takes the link whole and reads it with the app's own parser, so the
board, the modulation bay, the source mode, the caption and the seed all arrive
together. Every demo in the README renders as it stands.

Audio is not decoration: bass drives vertical hold and HV sag, so a look built
over a track renders differently in silence. --audio=auto feeds the input's own
sound in, and writes the intercarrier buzz beside it when the look asks for one.

A single dash in place of the input or the output carries frames as raw rgba
on stdin or stdout, at the signal raster and nothing else, so the caller's own
ffmpeg decides what is decoded and how it is written:

  ffmpeg -i in.mkv -s 754x480 -pix_fmt rgba -f rawvideo - \\
    | videoskillet - - --preset=vhs --audio-file=in.mkv \\
    | ffmpeg -f rawvideo -pix_fmt rgba -s 754x480 -r 60 -i - -c:v prores_ks out.mov

A raw stdout carries no sound, so a render that ends there writes the picture
alone; --audio-file still drives the artifacts with it.

Every control name is in https://videoskillet.com/llms-full.txt. A link off the app works whole:
copy the address bar and pass it as --look.`,
  )
  Deno.exit(0)
}

const {
  ACTIVE_HEIGHT,
  ACTIVE_WIDTH,
  AudioState,
  cutFrameOf,
  DEFAULT_CONTROLS,
  dcState,
  detect,
  Engine,
  LINES,
  morphTo,
  parseSessionParams,
  TAP_STRIDE,
  PRESET_BY_NAME,
  presetControls,
  smpteBarsPixels,
  sweepPixels,
  transitionOf,
} = await import('./build/engine.js')

// Everything a link says, read by the app's own parser.
//
// `--look` takes a whole address bar, and giving it to `parseSessionParams`
// rather than picking `p=` out with a regex is what makes the two agree: the
// same layering (preset, then `p=`, then `set=`), the same
// checksum on the packed form, and — the part a regex was never going to reach
// — the same `mod=`, `src=`, `seed=` and caption. A link whose motion lives in
// the bay used to render at its resting frame, which is the same shape of bug
// silence was.
interface Asked {
  look?: string
  preset?: string
  set?: string
  mod?: string
}

function session({ look: linked = '', preset, set, mod }: Asked) {
  // Either sigil and either half, the way the app takes them: it writes the
  // hash and reads both, so a link copied from anywhere works whole. A bare
  // packed payload with no `p=` in front of it is spelled out into one.
  const at = Math.min(
    ...[linked.indexOf('?'), linked.indexOf('#')].filter(i => i !== -1),
    linked.length,
  )
  const board =
    linked === ''
      ? ''
      : at === linked.length
        ? `?p=${linked}`
        : `?${linked.slice(at + 1)}`

  // Ahead of the link, because the parser takes the first of two.
  const search =
    mod === undefined ? board : `?mod=${mod}&${board.replace(/^\?/, '')}`

  if (preset !== undefined && !PRESET_BY_NAME.has(preset)) {
    console.error(`no preset named ${preset}`)
    Deno.exit(2)
  }
  // The preset rides in the query as well, so the parse reads it the way it
  // reads a `?preset=` link.
  const parsed = parseSessionParams(
    preset === undefined
      ? search
      : `${search === '' ? '?' : `${search}&`}preset=${preset}`,
  )
  // A `--preset` under a `--look`, so naming both layers the way a link
  // carrying `?preset=` under its own `?set=` does.
  const base =
    preset === undefined
      ? { ...DEFAULT_CONTROLS }
      : presetControls(PRESET_BY_NAME.get(preset)!.patch)
  const controls: Controls = { ...base, ...parsed.controls }
  if (set !== undefined) applySet(controls, set)
  return { ...parsed, controls }
}

function applySet(c: Controls, text: string): void {
  for (const pair of text.split(',')) {
    if (pair === '') continue
    const at = pair.indexOf(':')
    const key = (at === -1 ? pair : pair.slice(0, at)).trim()
    const value = Number(pair.slice(at + 1))
    if (!(key in DEFAULT_CONTROLS)) {
      console.error(
        `no control named ${key} — see https://videoskillet.com/llms-full.txt`,
      )
      Deno.exit(2)
    }
    if (!Number.isFinite(value)) {
      console.error(`${key} was given no number`)
      Deno.exit(2)
    }
    ;(c as unknown as Record<string, number>)[key] = value
  }
}

// Anything ffmpeg could not do, said in its words and without a stack trace.
// A missing input file is a typo, not a crash, and it should read like one.
function fail(e: unknown): never {
  console.error(`\n${e instanceof Error ? e.message : String(e)}`)
  Deno.exit(1)
}

// Every step of the engine is a sixtieth of a second of signal, so a file at any
// other rate would play the tape, the bay and the buzz at the wrong speed.
// 59.94 is a tenth of a percent under it.
const RATES: Record<string, { fps: number; arg: string } | undefined> = {
  '60': { fps: 60, arg: '60' },
  '59.94': { fps: 60000 / 1001, arg: '60000/1001' },
  '60000/1001': { fps: 60000 / 1001, arg: '60000/1001' },
}
const rate = RATES[flag('fps') ?? '60']
if (rate === undefined) {
  console.error(
    '--fps takes 60 or 59.94. For 30 or 29.97, render at 60 or 59.94, then keep every other frame:\n  ffmpeg -i out.mov -r 30 out30.mov        (-r 30000/1001 for 29.97)',
  )
  Deno.exit(2)
}
const { fps, arg: ffmpegRate } = rate
const bpm: number | null =
  flag('bpm') === undefined ? null : Number(flag('bpm'))

// A fault's length in frames of this render.
const faultFrames = (seconds: number) => Math.max(1, Math.round(seconds * fps))

const scenesPath = flag('scenes')
const plan = await (async () => {
  if (scenesPath === undefined) return null
  const clash = ['look', 'preset', 'set', 'b', 'pattern'].find(
    f => flag(f) !== undefined,
  )
  try {
    if (clash !== undefined) {
      throw new Error(`--${clash} goes inside a scene when --scenes is given`)
    }
    if (positional.length > 1) {
      throw new Error(
        'with --scenes each scene names its clip, so give only the output',
      )
    }
    return planScenes(JSON.parse(await Deno.readTextFile(scenesPath)), {
      fps,
      bpm,
      leadOf: name => {
        const t = transitionOf(name)
        return t === undefined
          ? null
          : cutFrameOf(faultFrames(t.seconds), t.cut)
      },
    })
  } catch (e) {
    fail(new Error(`${scenesPath}: ${e instanceof Error ? e.message : e}`))
  }
})()

const setText = (set: Scene['set']) =>
  set === undefined
    ? undefined
    : Object.entries(set)
        .map(([k, v]) => `${k}:${v}`)
        .join(',')
const askedOf = (s: Scene): Asked => ({
  look: s.look,
  preset: s.preset,
  set: setText(s.set),
  mod: s.mod,
})
// Paths in a scenes file are relative to the file.
const besideScenes = (path: string): string =>
  /^(\/|https?:|[A-Za-z]:[\\/])/.test(path)
    ? path
    : `${scenesPath!.replace(/[^\\/]*$/, '')}${path}`

const opening = plan?.cues[0]!.scene
// Every scene is read before anything renders, so a bad name in the last one
// is reported before the first is drawn.
const sessions = plan?.cues.map(c => session(askedOf(c.scene))) ?? []
// So is every clip, since a missing one would otherwise stop the render at the
// scene that names it.
for (const [n, { scene }] of (plan?.cues ?? []).entries()) {
  for (const named of [scene.clip, scene.b]) {
    if (named === undefined || named === 'none') continue
    try {
      const path = besideScenes(named)
      const length = isStill(path) ? null : await probeFrames(path, fps)
      if (length === null && !/^https?:/.test(path)) await Deno.stat(path)
      if (named === scene.clip && length !== null) {
        const start = Math.round((scene.start ?? 0) * fps)
        if (start >= length) {
          throw new Error(
            `start is ${scene.start} and ${named} is ${(length / fps).toFixed(1)} seconds long`,
          )
        }
      }
    } catch (e) {
      fail(new Error(`scene ${n + 1}: ${e instanceof Error ? e.message : e}`))
    }
  }
}
const link =
  sessions[0] ??
  session({ look: flag('look'), preset: flag('preset'), set: flag('set') })
const controls = link.controls
// A link may name the dice itself (`?seed=`), and `--seed` overrides it. Same
// precedence as everything else here: the flag is the later word.
const seed = Number(flag('seed') ?? link.seed ?? 1)
const quiet = has('quiet')
const codec = flag('codec') ?? 'prores'
if (!(codec in CODECS)) {
  console.error(
    `no codec named ${codec} — one of ${Object.keys(CODECS).join(', ')}`,
  )
  Deno.exit(2)
}

// One positional is an output and two are a file and an output. A link that
// names its own source (`?src=vhs+static`, a pattern, the synth) needs no input
// file, and neither does `--pattern`, so requiring a placeholder for one would
// be a word with nothing to say.
const patternName = flag('pattern')
// A link's own still or clip URL stands in for a missing input file, and
// ffmpeg reads it over https, so a look copied from the app renders over the
// picture it was built on.
const NOISE: Record<string, number> = {
  'tv static': 1,
  'vhs static': 2,
  synth: 3,
}

// A link's relative URL is resolved against the look's own origin, and only
// http and https are fetched, so a shared link cannot render a local file.
const lookOrigin = (() => {
  try {
    return new URL(opening?.look ?? flag('look') ?? '').origin
  } catch {
    return 'https://videoskillet.com'
  }
})()
const remote = (url: string | null): string | null => {
  if (url === null) return null
  const resolved = new URL(url, lookOrigin)
  if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') {
    console.error(`the link names ${url}, which is not an http(s) URL`)
    Deno.exit(2)
  }
  return resolved.href
}
const generatorA = link.src !== null && link.src in NOISE
const clipA =
  opening?.clip === undefined
    ? positional.length > 1
      ? positional[0]
      : undefined
    : besideScenes(opening.clip)
const input =
  clipA !== undefined
    ? clipA
    : patternName === undefined && !generatorA
      ? remote(link.iurl ?? link.vurl)
      : null
const stillA =
  clipA !== undefined ? isStill(clipA) : input === remote(link.iurl)
if (clipA === undefined && input !== null) {
  console.error(`note: deck A is the link's ${input}`)
}
const bFile =
  opening?.b === undefined || opening.b === 'none'
    ? flag('b')
    : besideScenes(opening.b)
const bPath =
  opening?.b === 'none' ? null : (bFile ?? remote(link.iurlb ?? link.vurlb))
const stillB = bFile === undefined ? link.iurlb !== null : isStill(bFile)
if (bFile === undefined && bPath !== null) {
  console.error(`note: deck B is the link's ${bPath}`)
}
for (const [yt, deck, given] of [
  [link.yt, 'A', clipA !== undefined],
  [link.ytb, 'B', bFile !== undefined],
] as const) {
  if (yt !== null && !given) {
    console.error(
      `note: the link's video-URL source on deck ${deck} is not fetched; download it and pass the file`,
    )
  }
}
const output = positional.length > 1 ? positional[1] : positional[0]
if (output === undefined) {
  console.error('no output file')
  Deno.exit(2)
}

// `-` on either end makes this a stage in someone else's pipeline: raw RGBA
// at the signal raster, in on stdin, out on stdout. What that buys is every
// format, filter and encoder flag ffmpeg has, without a flag here for each of
// them — `--codec`'s five recipes are the version of that which does not
// scale.
const rawIn = input === '-'
const rawOut = output === '-'

const seconds = flag('seconds') === undefined ? null : Number(flag('seconds'))
// How many frames to render. An explicit `--seconds` wins; failing that the
// input's own length, which is what "run the look over this clip" means; and
// failing both — a generated pattern with no length of its own — ten seconds,
// the same fallback the app's render lands on.
let frames: number
if (seconds !== null) frames = Math.round(seconds * fps)
else if (plan !== null) frames = plan.frames
// A still has no length of its own, so it falls in with the generated sources
// rather than being asked how long it is.
// A pipe has no length to ask for, so a raw stdin runs until it ends.
else if (rawIn) frames = Infinity
else if (input !== null && !stillA) frames = await probeFrames(input, fps)
else frames = 10 * fps

const audioMode = (flag('audio') ?? 'auto') as AudioMode
if (!['auto', 'buzz', 'source', 'none'].includes(audioMode)) {
  console.error(`no audio mode named ${audioMode}`)
  Deno.exit(2)
}

// Which file the sound comes from. Normally the input's own, which is what
// "run the look over this clip" means. A raw stdin has no sound in it and must
// not be read twice besides, so there `--audio-file` is the only way to keep
// the artifacts audio-driven — and they are: bass drives vertical hold and HV
// sag, so the same look renders differently in silence.
// Scenes have several clips and one soundtrack, so there it is always named.
const audioFile = flag('audio-file') ?? (rawIn || plan !== null ? null : input)

// The track, decoded before the engine exists because whether there is one
// decides how the engine is set up.
const track =
  audioMode === 'none' || audioFile === null
    ? null
    : await decodeAudio(audioFile)
const analysis = track === null ? null : new OfflineAnalysis(track, fps)

const canvas = new OffscreenCanvas(ACTIVE_WIDTH, ACTIVE_HEIGHT)
// The engine is handed an AudioState of our own so the analysis source can be
// set on it — the same object the live app builds, reading a track instead of a
// microphone.
const audioState = new AudioState()
if (analysis !== null) audioState.setAnalysisSource(analysis)
const engine = await Engine.create(canvas as never, { audio: audioState })
// Engine.create started the loop, which has nothing to run on here, but
// stopping it is what makes the clock the render's — the same first move
// `ui/render.ts` makes, for the same reason.
engine.pauseLoop()
engine.startTake({ fps, seed })
engine.applyControls(controls)

// **The bay, which is half of what a published link is.** Every demo in the
// README carries a `?mod=`, and a routing that never reaches the engine renders
// the look at its resting frame — a still of a patch that was supposed to
// wander. `toEngineSlots` is the same conversion `useModSlots` runs each render,
// so the master amount and the tempo lock behave as they do in the panel; the
// tempo is whatever `--bpm` says, since a render has no tap and no MIDI clock.
const { bayFor } = await import('./take.ts')
const patchBay = (mod: NonNullable<typeof link.mod>) =>
  engine.setModSlots(bayFor(mod, Number(flag('motion') ?? 1), bpm))
if (link.mod !== null && link.mod.length > 0) patchBay(link.mod)

// What the link put on the deck, for the sources that need nothing fetched.
// The rest — a clip, a still, a pool pick — is what the positional input is
// for, and a link naming one renders over whatever file was given instead.
const linkPattern =
  link.src === 'bars' ? 'bars' : link.src === 'sweep' ? 'sweep' : null
let generator = link.src !== null && link.src in NOISE ? NOISE[link.src] : 0
if (generator !== 0) engine.setNoiseSource(generator)
if (bPath !== null) engine.setSourceBEnabled(true)
else if (opening?.b === 'none') engine.setSourceBEnabled(false)
else if (link.srcb !== null) {
  if (link.srcb === 'none') engine.setSourceBEnabled(false)
  else if (link.srcb in NOISE) engine.setNoiseSourceB(NOISE[link.srcb])
}
if (link.caption !== '') engine.setCaption(link.caption)
// Everything a link names is in place before the first frame, so the loop bus
// and freeze start from it rather than tracking program A.
engine.settleFreezeNow()

// The buzz, if anyone is listening. `buzzDrive` gates the tap pass, the
// readback and the push alike on this switch, so leaving it off is what makes
// `--audio=source` cost nothing rather than compute a track and discard it.
// A raw stdout is frames and nothing else — there is no container to put a
// track in, so the buzz has nowhere to go. Said out loud when it was asked
// for by name, silent under the default, because `auto` means "if the look
// wants one" and a pipe is an answer to that.
if (rawOut && audioMode === 'buzz') {
  console.error(
    'note: --audio=buzz writes no sound to a raw stdout; the picture goes out alone',
  )
}
const wantBuzz = !rawOut && (audioMode === 'auto' || audioMode === 'buzz')
const BUZZ_RATE = LINES * fps
const buzzChunks: Float32Array[] = []
let buzzTaps = 0
// Whether each frame was simulated, or held by slow motion. A held frame has no
// tap of its own and sounds the one before it.
const steps: boolean[] = []
if (wantBuzz) {
  engine.setSoundOut(true)
  const dc = dcState()
  // Seeded, so the hiss is the same hiss on a re-render. The picture's dice
  // come from `startTake`; this is the sound's, and it is the same argument.
  let n = seed >>> 0
  const rand = () => {
    n = (n * 1664525 + 1013904223) >>> 0
    return n / 4294967296
  }
  engine.audioState.setBuzzSink(
    (tap: Float32Array, drive: number, crackle: number) => {
      const out = new Float32Array(tap.length / TAP_STRIDE)
      detect(tap, out, dc, drive, crackle, rand)
      buzzChunks.push(out)
      buzzTaps++
    },
  )
}

let source = rawIn
  ? rawSource(ACTIVE_WIDTH, ACTIVE_HEIGHT)
  : input === null
    ? pattern(
        patternName ?? linkPattern ?? (link.src === null ? 'bars' : 'none'),
        smpteBarsPixels,
        sweepPixels,
      )
    : await ffmpegDecode(input, ACTIVE_WIDTH, ACTIVE_HEIGHT, ffmpegRate, {
        still: stillA,
        loop: plan !== null,
        start: opening?.start,
      })

// Deck B loops, as the app's player does.
let sourceB =
  bPath === null
    ? null
    : await ffmpegDecode(bPath, ACTIVE_WIDTH, ACTIVE_HEIGHT, ffmpegRate, {
        still: stillB,
        loop: true,
      })

// With audio the picture goes to a scratch file first and is copied into the
// finished one alongside the sound — see `mux`, which does not re-encode it.
const wantAudio = !rawOut && (wantBuzz || audioMode === 'source')
// The extension is kept, because ffmpeg picks the container from it and
// `out.mov.tmp` names no format it knows.
const scratch = (suffix: string): string => {
  const dot = output.lastIndexOf('.')
  return dot === -1
    ? `${output}.${suffix}`
    : `${output.slice(0, dot)}.${suffix}${output.slice(dot)}`
}
const videoPath = wantAudio ? scratch('videoonly') : output
const sink = rawOut
  ? rawSink()
  : ffmpegEncode(videoPath, ACTIVE_WIDTH, ACTIVE_HEIGHT, ffmpegRate, codec)

// Puts scene `n` up, on the frame it starts. Whatever the scene leaves out is
// still running from the one before.
let board: Controls = controls
async function land(n: number): Promise<void> {
  const { scene } = plan!.cues[n]!
  const said = sessions[n]!
  const whole = scene.look !== undefined || scene.preset !== undefined
  if (whole) board = said.controls
  else if (scene.set !== undefined) {
    board = { ...board }
    applySet(board, setText(scene.set)!)
  }
  if (whole || scene.set !== undefined) {
    if (scene.arrive === 'morph') {
      engine.startGlide(morphTo(board, scene.over ?? 1))
    } else engine.applyControls(board)
  }
  if (whole || scene.mod !== undefined) patchBay(said.mod ?? [])
  if (scene.look !== undefined) engine.setCaption(said.caption)

  const a =
    scene.clip === undefined
      ? remote(said.iurl ?? said.vurl)
      : besideScenes(scene.clip)
  if (a !== null) {
    await source.close()
    generator = 0
    source = await ffmpegDecode(a, ACTIVE_WIDTH, ACTIVE_HEIGHT, ffmpegRate, {
      still: scene.clip === undefined ? said.iurl !== null : isStill(a),
      loop: true,
      start: scene.start,
    })
  } else if (said.src === 'bars' || said.src === 'sweep') {
    await source.close()
    generator = 0
    source = pattern(said.src, smpteBarsPixels, sweepPixels)
  } else if (said.src !== null && said.src in NOISE) {
    await source.close()
    generator = NOISE[said.src]
    source = pattern('none', smpteBarsPixels, sweepPixels)
  }

  const b =
    scene.b === undefined
      ? remote(said.iurlb ?? said.vurlb)
      : scene.b === 'none'
        ? null
        : besideScenes(scene.b)
  if (b !== null) {
    await sourceB?.close()
    sourceB = await ffmpegDecode(b, ACTIVE_WIDTH, ACTIVE_HEIGHT, ffmpegRate, {
      still: scene.b === undefined ? said.iurlb !== null : isStill(b),
      loop: true,
    })
    engine.setSourceBEnabled(true)
  } else if (scene.b === 'none' || said.srcb !== null) {
    await sourceB?.close()
    sourceB = null
    const noise = scene.b === 'none' ? undefined : NOISE[said.srcb!]
    engine.setSourceBEnabled(noise !== undefined)
    if (noise !== undefined) engine.setNoiseSourceB(noise)
  }
}

const landings = new Map<number, number>()
const breaks = new Map<number, string>()
for (const [n, cue] of (plan?.cues ?? []).entries()) {
  if (n > 0) landings.set(cue.at, n)
  if (cue.breakAt !== null) breaks.set(cue.breakAt, cue.scene.arrive!)
}

const fireTimes = (flag('fire') ?? '')
  .split(',')
  .filter(t => t !== '')
  .map(Number)
if (fireTimes.some(t => !Number.isFinite(t) || t < 0))
  fail(new Error(`--fire takes seconds, as in --fire=2,4.5: ${flag('fire')}`))
const fireFrames = new Set(fireTimes.map(t => Math.round(t * fps)))
const started = performance.now()
let wrote = 0
try {
  for (let i = 0; i < frames; i++) {
    const fault = breaks.get(i)
    if (fault !== undefined) {
      const t = transitionOf(fault)!
      // The scene lands from this loop rather than from `onCut`, because its
      // clip has to be open before the frame is stepped.
      engine.startFault({
        peak: t.peak,
        frames: faultFrames(t.seconds),
        cut: t.cut,
        onCut: () => {},
      })
    }
    const landing = landings.get(i)
    if (landing !== undefined) {
      try {
        await land(landing)
      } catch (e) {
        fail(e)
      }
    }
    // Reported here rather than left to escape, because the `finally` below
    // closes an encoder that has been handed nothing and ffmpeg's complaint
    // about an empty stream would arrive first and bury the real one — which
    // for a raw stdin is usually "you sent the wrong frame size".
    let frame: Uint8Array | null
    try {
      frame = await source.next()
    } catch (e) {
      fail(e)
    }
    // A file that ends before the frame count asked for stops the render there
    // rather than padding it: the last frame repeated is a still nobody asked
    // for, and the loops would keep eating it. A still is the exception — it is
    // *meant* to repeat, and `-loop 1` keeps handing the same frame over.
    if (plan === null && frame === null && input !== null && !stillA) {
      frames = i
      break
    }
    if (frame !== null) {
      engine.setImagePixels(frame, ACTIVE_WIDTH, ACTIVE_HEIGHT)
      if (generator !== 0) engine.setNoiseSource(generator)
    }
    const frameB = (await sourceB?.next()) ?? null
    if (frameB !== null) engine.setImagePixelsB(frameB)
    // Before the step, because the step is what reads it.
    analysis?.seek(i)
    if (fireFrames.has(i)) engine.fireMod()
    const simulated = engine.stepTake()
    steps.push(simulated)
    await sink.write(await engine.readFrame())
    wrote++
    if (!quiet && i % 30 === 0) {
      const speed = (i + 1) / ((performance.now() - started) / 1000)
      // A pipe has no total to be a percentage of, and stdout may be carrying
      // the picture, so the line goes to stderr either way.
      const of = Number.isFinite(frames)
        ? `${(((i + 1) / frames) * 100).toFixed(0)}%  frame ${i + 1}/${frames}`
        : `frame ${i + 1}`
      await Deno.stderr.write(
        new TextEncoder().encode(`\r  ${of}  ${speed.toFixed(1)} fps  `),
      )
    }
  }
} finally {
  // **Order matters and the encoder goes last.** Closing the source first is
  // what stops a decoder we cut short from writing into a pipe nobody is
  // reading; the sink's close is what flushes the file. Errors from either are
  // caught below rather than allowed to escape as a stack trace — everything
  // that goes wrong here is ffmpeg's to explain, and its own words are the
  // diagnosis.
  try {
    await source.close()
  } catch (e) {
    fail(e)
  }
  try {
    await sourceB?.close()
  } catch (e) {
    fail(e)
  }
  try {
    await sink.close()
  } catch (e) {
    fail(e)
  }
  // **Drain the buzz before tearing anything down.** The tap arrives from a
  // `mapAsync` a frame or two behind the submit that copied it, and
  // `BuzzRead.destroy` drops whatever is still in flight — so destroying the
  // engine here would silently shorten the track by the last few frames.
  if (wantBuzz) {
    for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 0))
  }
  // The device is let go of, never destroyed — adr/0004. There is no tab here
  // to take a rendering step from, but the rule is the engine's rather than the
  // browser's and a renderer is not the place to make an exception to it.
  engine.destroy({ keepDevice: true })
}

const buzzPath = `${output}.buzz.f32`
try {
  if (wantAudio) {
    let havebuzz = false
    if (wantBuzz && buzzChunks.length > 0) {
      // **A tap per rendered frame, or the sound and the picture disagree.**
      // `BuzzRead` skips a frame when every staging buffer is still in flight,
      // which is right in a live session (the audio ring glides over a gap) and
      // wrong in a file, where a dropped frame shortens the track and slides
      // everything after it earlier. Worth saying rather than quietly writing a
      // track that drifts.
      const simulated = steps.filter(Boolean).length
      if (buzzTaps !== simulated) {
        console.warn(
          `\n  note: ${simulated} frames simulated but ${buzzTaps} buzz taps arrived; the sound is ${(((simulated - buzzTaps) / simulated) * 100).toFixed(1)}% short and will drift against the picture`,
        )
      }
      const all = buzzTrack(buzzChunks, steps)
      await Deno.writeFile(
        buzzPath,
        new Uint8Array(resample(all, BUZZ_RATE, AUDIO_RATE).buffer),
      )
      havebuzz = true
    }
    await mux(
      videoPath,
      output,
      havebuzz ? buzzPath : null,
      (audioMode === 'auto' || audioMode === 'source') && track !== null
        ? audioFile
        : null,
      AUDIO_RATE,
    )
  }
} catch (e) {
  await Deno.remove(buzzPath).catch(() => {})
  fail(
    new Error(
      `${e instanceof Error ? e.message : e}\nThe picture is finished, without its sound: ${videoPath}`,
    ),
  )
}
if (wantAudio) {
  await Deno.remove(videoPath).catch(() => {})
  await Deno.remove(buzzPath).catch(() => {})
}

const took = (performance.now() - started) / 1000
if (!quiet) {
  const sound =
    !wantAudio || (buzzChunks.length === 0 && track === null)
      ? 'silent'
      : [
          buzzChunks.length > 0 ? 'buzz' : null,
          track !== null && audioMode !== 'buzz' ? 'source' : null,
        ]
          .filter(x => x !== null)
          .join(' + ')
  console.error(
    `\r  ${wrote} frames in ${took.toFixed(1)}s (${(wrote / took).toFixed(1)} fps), ${sound} → ${rawOut ? 'stdout' : output}`,
  )
}
