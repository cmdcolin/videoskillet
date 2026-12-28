// The still the app shows for each preset: the preset over the cat in
// `public/sample.jpg`, with `public/sample-b.jpg` on deck B and a caption for
// the character generator, rendered by the command-line engine, so
// no browser window opens. A preset that is flat or close to the clean picture
// at the usual moment gets the frame furthest from clean. A preset that this
// cannot show has a recipe in `RECIPES`.
//
// A preset whose fault is too fine to see at tile size has a `zoom` in its
// recipe, and its still is cut closer around the face.
//
// Usage: node scripts/presetthumbs.mjs [--only=name,name] [--at=2.5]
//   [--zoom=1.5] [--out=dir]
//   needs `pnpm render:build` first, and deno, ffmpeg and ImageMagick.
//   About 9 s a preset. Each still is compared with `clean.webp`, so after a
//   change of picture run `--only=clean` before the rest.

import { flag } from './harness.mjs'

import { execFileSync } from 'node:child_process'
import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OUT = 'public/presetthumbs'
const SECONDS = 3
// Something for the character generator's presets to set in type.
const CAPTION = encodeURIComponent('STAND BY\nTAPE 4 ROLLING')
const FLAT = 0.05
// Early ones first, for a preset whose event fires as the take starts.
const OTHER_MOMENTS = ['0.1', '0.25', '0.6', '1.2', '1.8', '2.9']
const FIT = ['-resize', '160x120^', '-gravity', 'center', '-extent', '160x120']
// The face's centre in the 754×480 raster. A zoomed still is cut around it,
// so that a fault a line or two wide survives the shrink to a tile.
const FACE = { x: 311, y: 160 }
const framed = zoom => {
  const w = Math.round(640 / zoom)
  const h = Math.round(480 / zoom)
  const x = Math.min(754 - w, Math.max(0, FACE.x - w / 2))
  const y = Math.min(480 - h, Math.max(0, FACE.y - h / 2))
  return zoom === 1
    ? FIT
    : [
        '-crop',
        `${w}x${h}+${Math.round(x)}+${Math.round(y)}`,
        '+repage',
        ...FIT,
      ]
}
const CLEAN = join(OUT, 'clean.webp')
const NEAR = 0.06
const WASHED = 0.8
const RASTER =
  'scale=754:480:force_original_aspect_ratio=increase,crop=754:480,setsar=1'

const dir = mkdtempSync(join(tmpdir(), 'presetthumbs-'))
// The take as raw frames, since an encoder would spend longer on it than the
// engine does and all but a frame or two are thrown away.
const take = join(dir, 'take.rgba')
const FRAME_BYTES = 754 * 480 * 4
const staged = join(dir, 'staged')
mkdirSync(staged)

const ffmpeg = (file, args) => {
  const path = join(dir, file)
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, path])
  return path
}
const magick = (file, args) => {
  const path = join(dir, file)
  execFileSync('magick', [...args, path])
  return path
}

// The cat from the medal up, so the face is big enough to read on a tile. Both
// pictures are cut to the raster's width, because ffmpeg decodes a still again
// for every frame of the take.
const SOURCE = magick('source.jpg', [
  'public/sample.jpg',
  ...['-crop', '400x300+30+5', '+repage', '-resize', '754x', '-quality', '95'],
])
const DECK_B = magick('deck-b.jpg', [
  'public/sample-b.jpg',
  ...['-resize', '754x', '-quality', '95'],
])

const liftedBlacks = () => magick('lifted.png', [SOURCE, '+level', '14%,100%'])

const darkened = percent => () =>
  magick(`dark-${percent}.png`, [SOURCE, '-modulate', String(percent)])

// The face as a disc, for the recipes that need a subject with a background of
// its own around it.
const disc = (file, size, tone) => {
  const half = size / 2
  return magick(file, [
    SOURCE,
    ...['-crop', '358x358+141+19', '+repage', '-resize', `${size}x${size}`],
    ...tone,
    ...['(', '-size', `${size}x${size}`, 'xc:black', '-fill', 'white'],
    ...['-draw', `circle ${half},${half} ${half},2`, ')'],
    ...['-alpha', 'off', '-compose', 'CopyOpacity', '-composite'],
  ])
}

// The cat, then bars: a held frame shows the one and a live frame the
// other.
const cutToBars = () =>
  ffmpeg('cut.mp4', [
    ...['-loop', '1', '-t', '0.5', '-r', '60', '-i', SOURCE],
    ...['-f', 'lavfi', '-t', '3.5', '-i', 'smptebars=s=754x480:r=60'],
    '-filter_complex',
    `[0]${RASTER}[a];[1]setsar=1[b];[a][b]concat=n=2:v=1`,
    ...['-pix_fmt', 'yuv420p'],
  ])

// The face circling over black, so each trail lands where nothing else is.
const orbitingFace = () => {
  const face = disc('orbiter.png', 290, [
    ...['-modulate', '160,180', '-sigmoidal-contrast', '4,50%'],
  ])
  return ffmpeg('orbit.mp4', [
    ...['-f', 'lavfi', '-i', 'color=black:s=754x480:r=60'],
    ...['-loop', '1', '-i', face, '-filter_complex'],
    "[0][1]overlay=x='232+225*sin(2*PI*t*1.3)':y='95+80*cos(2*PI*t*1.3)'",
    ...['-t', '4', '-pix_fmt', 'yuv420p'],
  ])
}

// The face circling on a transparent field, for the alpha keyer, so each copy
// the loop bus leaves lands where nothing else is.
const orbitingCutout = () => {
  const face = disc('cutout.png', 240, [
    ...['-modulate', '130,170', '-sigmoidal-contrast', '4,50%'],
  ])
  return ffmpeg('cutout.webm', [
    ...['-f', 'lavfi', '-i', 'color=c=black@0:s=754x480:r=60,format=rgba'],
    ...['-loop', '1', '-i', face, '-filter_complex'],
    "[0][1]overlay=x='257+250*sin(2*PI*t*0.9)':y='120+100*cos(2*PI*t*0.9)':format=auto,format=yuva420p",
    ...['-t', '4', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p'],
    ...['-auto-alt-ref', '0', '-b:v', '0', '-crf', '30'],
  ])
}

// The same face circling on a green screen, for a chroma keyer.
const orbitingOnGreen = () => {
  const face = disc('on-green.png', 240, [])
  return ffmpeg('green.mp4', [
    ...['-f', 'lavfi', '-i', 'color=0x00bf00:s=754x480:r=60'],
    ...['-loop', '1', '-i', face, '-filter_complex'],
    "[0][1]overlay=x='257+250*sin(2*PI*t*0.45)':y='120+100*cos(2*PI*t*0.45)'",
    ...['-t', '4', '-pix_fmt', 'yuv420p'],
  ])
}

const faceOnGreen = () =>
  magick('face-on-green.png', [
    ...['-size', '754x480', 'xc:#00bf00'],
    disc('face.png', 400, []),
    ...['-gravity', 'center', '-compose', 'over', '-composite'],
  ])

const greenSky = () =>
  magick('green-sky.png', [
    DECK_B,
    ...['(', '+clone', '-fill', '#00bf00', '-colorize', '100', ')'],
    ...['(', '-clone', '0', '-colorspace', 'gray', '-level', '40%,60%', ')'],
    '-composite',
  ])

const kicks = () =>
  ffmpeg('kicks.wav', [
    ...['-f', 'lavfi', '-i'],
    "aevalsrc='0.95*sin(2*PI*55*t)*exp(-10*mod(t\\,0.5))':d=6:s=48000",
  ])

// What each needs, chosen by eye off sheets of frames. `at` is the second to
// take the still from, `a` and `b` make the pictures on the two decks, `audio`
// makes a soundtrack and `set` holds controls where a pad hit would throw them.
const RECIPES = {
  // The magnet's strongest moment. It is at nothing at the usual one.
  combedByAMagnet: { at: '1.3' },
  // Triggered by a pad, which a render never hits.
  degauss: { at: '0.5', set: 'crtPurity:3,bendUs:5' },
  knockedSet: { at: '0.5', set: 'bendUs:28,vSize:0.84' },
  handOnTheEars: { at: '0.5', set: 'ghostGain:-0.36,rfMistuneMHz:0.5' },
  lightning: {
    set: 'impulseRate:12,strikeRate:10,rfSnow:0.3,hvSagUs:6,agc:0.6,hvRing:0.3',
  },
  plugJiggle: { at: '0.5', set: 'connectorGlitch:0.7' },
  powerOff: { at: '0.5', set: 'vSize:0.01' },
  powerOn: { at: '0.5', set: 'vSize:0.35,hvSagUs:8' },
  punchIn: { at: '0.5', set: 'hHold:1.6,bendUs:70' },
  // Driven by sound.
  bassSmack: { at: '0.6', audio: kicks },
  // Nothing happens to a picture that holds still.
  heldRaster: { at: '1.5', a: cutToBars },
  strobeTrails: { at: '1.2', a: orbitingFace },
  // Washed out over a picture this bright.
  fringeReception: { at: '0.5', a: darkened(42) },
  noTerminator: { at: '0.5', a: darkened(62) },
  colourInTheDark: { at: '1.5', a: liftedBlacks },
  paperclipChroma: { zoom: 2 },
  // These key a colour out of B, which needs to have it.
  greenScreen: { at: '1', b: greenSky },
  keyIntoTheLoop: { at: '1.5', b: faceOnGreen },
  rainbowGhosts: { at: '2.6', b: orbitingOnGreen },
  matteFlood: { at: '0.5', b: () => SOURCE },
  // The bands are hard to see over a picture this bright.
  leakingFader: { at: '0.5', a: darkened(60) },
  tornSlabs: { at: '1' },
  // Its bright half.
  slowSurge: { at: '1.8' },
  // Apart from the split frame that vertical roll already shows.
  onlyTheChromaPin: { at: '3' },
  ringMix: { at: '3' },
  // Too fine to see across the whole frame.
  aimedAHairOff: { zoom: 2 },
  bentDetailer: { zoom: 2 },
  blackRestore: { zoom: 2 },
  broadcast: { zoom: 2 },
  colourAStepRight: { zoom: 2 },
  daisyChained: { zoom: 2 },
  falseSync: { zoom: 2 },
  lineNineteen: { zoom: 2 },
  lostOnTheBeat: { zoom: 2 },
  magnetised: { zoom: 2 },
  misconverged: { zoom: 2 },
  mistunedRf: { zoom: 2 },
  neonTube: { zoom: 2 },
  nightMonitor: { zoom: 2 },
  nightTube: { zoom: 2 },
  noseAgainstTheGlass: { zoom: 2 },
  protectedTape: { zoom: 2 },
  roundTube: { zoom: 2 },
  shadowLadder: { zoom: 2 },
  strobedTube: { at: '2.6', zoom: 2 },
  stuckTape: { zoom: 2 },
  turnedAHair: { zoom: 2 },
  vhs: { zoom: 2 },
  oneLineBack: { zoom: 1.5 },
  pictureSearch: { zoom: 1.5 },
  servoHunt: { zoom: 1.5 },
  wipeFight: { zoom: 1.5 },
  wornTape: { zoom: 1.5 },
  // The moment that shows it best.
  strobeBloom: { at: '2.6' },
  railSlam: { at: '0.083' },
  chromaRails: { at: '0.6' },
  extrudedRibbons: { at: '1.625' },
  keyLoop: { at: '0.05' },
  keyOffADub: { at: '1.625' },
  keySweep: { at: '0.375' },
  negativeDrifter: { at: '1.25' },
  ringInTheHighlights: { at: '0.016' },
  verticalHoldGone: { at: '2.95' },
  crushedSyncInTheDark: { at: '0.8' },
  tornCircleInTheDark: { at: '1.5' },
  // The diamond's torn edges only show over a darker picture.
  diamondTearInTheDark: { at: '1.5', a: darkened(55) },
  heldGhostsInTheDark: { at: '2', a: orbitingFace },
  zebraTrails: { at: '2', b: orbitingCutout },
  ghostOutlines: { at: '2.9', b: orbitingCutout },
}

const usualMoment = flag('at', '2.5')
const only = flag('only', null)?.split(',') ?? null
const presets = readFileSync('src/ui/presets.ts', 'utf8')
  .split(/^ {4}name: '/m)
  .slice(1)
  .map(body => ({
    name: body.slice(0, body.indexOf("'")),
    synthOnB: body.includes("sourceB: 'synth'"),
  }))
  .filter(p => only === null || only.includes(p.name))

// The frame at `moment` seconds, how far its greys spread, and how far it is
// from the clean picture. A flat or washed-out frame scores under every frame
// with a picture.
const frame = moment => {
  const path = join(dir, `frame-${moment}.png`)
  const pixels = Buffer.alloc(FRAME_BYTES)
  const file = openSync(take, 'r')
  readSync(file, pixels, 0, FRAME_BYTES, Math.ceil(moment * 60) * FRAME_BYTES)
  closeSync(file)
  execFileSync(
    'magick',
    ['-size', '754x480', '-depth', '8', 'rgba:-', '-alpha', 'off', path],
    { input: pixels },
  )
  const measure = args => Number(execFileSync('magick', args).toString())
  const spread = measure([
    path,
    ...['-colorspace', 'Gray', '-format', '%[fx:standard_deviation]'],
    'info:',
  ])
  const far = measure([
    ...[path, ...FIT, CLEAN, '-metric', 'RMSE', '-compare'],
    ...['-format', '%[distortion]', 'info:'],
  ])
  const washed =
    measure([path, '-colorspace', 'Gray', '-format', '%[fx:mean]', 'info:']) >
    WASHED
  const weak = spread < FLAT || washed
  return { path, spread, far, weak, score: weak ? spread - 1 : far }
}

const failed = []
for (const { name, synthOnB } of presets) {
  const recipe = RECIPES[name] ?? {}
  const seconds = Math.max(SECONDS, Math.ceil(Number(recipe.at ?? 0) + 0.5))
  try {
    const out = openSync(take, 'w')
    execFileSync(
      'deno',
      [
        ...['run', '-A', '--config', 'scripts/gpuprof/deno.json'],
        ...['scripts/render/main.ts', recipe.a?.() ?? SOURCE, '-'],
        ...[`--preset=${name}`, `--seconds=${seconds}`],
        ...(synthOnB
          ? ['--look=?srcb=synth']
          : [`--look=?caption=${CAPTION}`, `--b=${recipe.b?.() ?? DECK_B}`]),
        ...(recipe.audio
          ? ['--audio=source', `--audio-file=${recipe.audio()}`]
          : ['--audio=none']),
        ...(recipe.set ? [`--set=${recipe.set}`] : []),
        '--quiet',
      ],
      { stdio: ['ignore', out, 'pipe'] },
    )
    closeSync(out)
    const first = frame(recipe.at ?? usualMoment)
    const settled =
      recipe.at !== undefined ||
      (!first.weak && (first.far >= NEAR || name === 'clean'))
    const best = settled
      ? first
      : [first, ...OTHER_MOMENTS.map(frame)].reduce((top, f) =>
          f.score > top.score ? f : top,
        )
    execFileSync('magick', [
      best.path,
      ...framed(Number(flag('zoom', null) ?? recipe.zoom ?? 1)),
      ...['-quality', '78', join(staged, `${name}.webp`)],
    ])
    console.log(`thumb ${name}`)
  } catch (e) {
    failed.push(name)
    console.log(`FAILED ${name}: ${String(e.stderr ?? e).slice(-200)}`)
  }
}
// Copied in at the end, since a write to `public/` reloads a dev server's page.
const dest = flag('out', OUT)
mkdirSync(dest, { recursive: true })
execFileSync('sh', ['-c', `cp ${staged}/*.webp ${dest}/`])
rmSync(dir, { recursive: true })
console.log(`${presets.length - failed.length} stills, ${failed.length} failed`)
if (failed.length > 0) console.log(`failed: ${failed.join(', ')}`)
