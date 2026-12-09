// The still the app shows for each preset: the preset over
// `public/presetthumbs/source.jpg`, with `public/sample-b.jpg` on deck B and a
// caption for the character generator, rendered by the command-line engine, so
// no browser window opens. A preset that is flat or close to the clean picture
// at the usual moment gets the frame furthest from clean. A preset that this
// cannot show has a recipe in `RECIPES`.
//
// Usage: node scripts/presetthumbs.mjs [--only=name,name] [--at=2.5]
//   needs `pnpm render:build` first, and deno, ffmpeg and ImageMagick.
//   About 9 s a preset.

import { flag } from './harness.mjs'

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OUT = 'public/presetthumbs'
const SOURCE = join(OUT, 'source.jpg')
const SECONDS = 3
const DECK_B = 'public/sample-b.jpg'
// Something for the character generator's presets to set in type.
const CAPTION = encodeURIComponent('STAND BY\nTAPE 4 ROLLING')
const FLAT = 0.05
// Early ones first, for a preset whose event fires as the take starts.
const OTHER_MOMENTS = ['0.1', '0.25', '0.6', '1.2', '1.8', '2.9']
const FIT = ['-resize', '160x120^', '-gravity', 'center', '-extent', '160x120']
const CLEAN = join(OUT, 'clean.webp')
const NEAR = 0.06
const WASHED = 0.8
const RASTER =
  'scale=754:480:force_original_aspect_ratio=increase,crop=754:480,setsar=1'

const dir = mkdtempSync(join(tmpdir(), 'presetthumbs-'))
const mov = join(dir, 'take.mov')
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

const darkened = percent => () =>
  magick(`dark-${percent}.png`, [SOURCE, '-modulate', String(percent)])

// The face as a disc, for the recipes that need a subject with a background of
// its own around it.
const disc = (file, size, tone) => {
  const half = size / 2
  return magick(file, [
    SOURCE,
    ...['-crop', '380x380+470+110', '+repage', '-resize', `${size}x${size}`],
    ...tone,
    ...['(', '-size', `${size}x${size}`, 'xc:black', '-fill', 'white'],
    ...['-draw', `circle ${half},${half} ${half},2`, ')'],
    ...['-alpha', 'off', '-compose', 'CopyOpacity', '-composite'],
  ])
}

// The portrait, then bars: a held frame shows the one and a live frame the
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
// take the still from, `a` and `b` make the pictures on the two decks, `synthB`
// puts the video synth on B, `audio` makes a soundtrack and `set` moves
// controls off where the preset leaves them.
const RECIPES = {
  // Triggered by a pad, which a render never hits.
  degauss: { at: '0.5', set: 'crtPurity:3,bendUs:5' },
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
  // These key a colour out of B, which needs to have it.
  greenScreen: { at: '1', b: greenSky },
  keyIntoTheLoop: { at: '1.5', b: faceOnGreen },
  // As the preset has it, nearly the whole frame is one flat green. A wider key
  // on another hue leaves most of the picture.
  matteFlood: {
    at: '0.5',
    b: () => SOURCE,
    set: 'bKeyHueDeg:200,bKeyAcceptDeg:130',
  },
  // Too faint to see at this size until the leak and the sway are turned up.
  leakingFader: {
    at: '0.5',
    a: darkened(60),
    synthB: true,
    set: 'bLeak:0.3,bDetuneHz:60,synthColor:1,chromaGain:2',
  },
  slowSwim: { at: '1', set: 'synthDelayUs:6' },
  // The moment that shows it best.
  extrudedRibbons: { at: '1.625' },
  keyLoop: { at: '0.05' },
  keyOffADub: { at: '1.625' },
  keySweep: { at: '0.375' },
  negativeDrifter: { at: '1.25' },
  ringInTheHighlights: { at: '0.016' },
  verticalHoldGone: { at: '2.95' },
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
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-y', '-ss', moment, '-i', mov],
    ...['-frames:v', '1', path],
  ])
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
    execFileSync(
      'deno',
      [
        ...['run', '-A', '--config', 'scripts/gpuprof/deno.json'],
        ...['scripts/render/main.ts', recipe.a?.() ?? SOURCE, mov],
        ...[`--preset=${name}`, `--seconds=${seconds}`],
        ...(synthOnB || recipe.synthB
          ? ['--look=?srcb=synth']
          : [`--look=?caption=${CAPTION}`, `--b=${recipe.b?.() ?? DECK_B}`]),
        ...(recipe.audio
          ? ['--audio=source', `--audio-file=${recipe.audio()}`]
          : ['--audio=none']),
        ...(recipe.set ? [`--set=${recipe.set}`] : []),
        '--quiet',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )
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
      ...FIT,
      ...['-quality', '78', join(staged, `${name}.webp`)],
    ])
    console.log(`thumb ${name}`)
  } catch (e) {
    failed.push(name)
    console.log(`FAILED ${name}: ${String(e.stderr ?? e).slice(-200)}`)
  }
}
// Copied in at the end, since a write to `public/` reloads a dev server's page.
execFileSync('sh', ['-c', `cp ${staged}/*.webp ${OUT}/`])
rmSync(dir, { recursive: true })
console.log(`${presets.length - failed.length} stills, ${failed.length} failed`)
if (failed.length > 0) console.log(`failed: ${failed.join(', ')}`)
