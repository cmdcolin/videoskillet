// The still the app shows for each preset: the preset over
// `public/presetthumbs/source.jpg`, with `public/sample-b.jpg` on deck B and a
// caption for the character generator,
// rendered by the command-line engine, so no browser window opens. A preset
// that is flat or close to the clean picture at the usual moment gets the
// frame furthest from clean. The presets that score cannot serve are listed
// below with a moment or a second picture chosen by eye.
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
const PICKED = {
  extrudedRibbons: '1.625',
  greenScreen: '1',
  heldRaster: '1.5',
  keyLoop: '0.05',
  keyOffADub: '1.625',
  keySweep: '0.375',
  negativeDrifter: '1.25',
  ringInTheHighlights: '0.016',
  slowSwim: '1',
  strobeTrails: '1.2',
  verticalHoldGone: '2.95',
}
// This keys a colour out of B that the picture on it does not have.
const GREEN_BACKED_B = new Set(['greenScreen'])
const at = flag('at', '2.5')
const only = flag('only', null)?.split(',') ?? null

const presets = readFileSync('src/ui/presets.ts', 'utf8')
  .split(/^ {4}name: '/m)
  .slice(1)
  .map(body => ({
    name: body.slice(0, body.indexOf("'")),
    synthOnB: body.includes("sourceB: 'synth'"),
  }))
const names = presets
  .map(p => p.name)
  .filter(n => only === null || only.includes(n))
const synthOnB = new Set(presets.filter(p => p.synthOnB).map(p => p.name))

const dir = mkdtempSync(join(tmpdir(), 'presetthumbs-'))
const mov = join(dir, 'take.mov')
const staged = join(dir, 'staged')
mkdirSync(staged)
const failed = []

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
const ffmpeg = (file, args) => {
  const path = join(dir, file)
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, path])
  return path
}
const RASTER =
  'scale=754:480:force_original_aspect_ratio=increase,crop=754:480,setsar=1'
// Held raster and strobe trails do nothing to a picture that holds still.
const MOVING_A = {
  // The portrait, then bars: the held frame is one and the live frame the other.
  heldRaster: () =>
    ffmpeg('cut.mp4', [
      ...['-loop', '1', '-t', '0.5', '-r', '60', '-i', SOURCE],
      ...['-f', 'lavfi', '-t', '3.5', '-i', 'smptebars=s=754x480:r=60'],
      '-filter_complex',
      `[0]${RASTER}[a];[1]setsar=1[b];[a][b]concat=n=2:v=1`,
      ...['-pix_fmt', 'yuv420p'],
    ]),
  // The face circling over black, so each trail lands where nothing else is.
  strobeTrails: () => {
    const face = join(dir, 'face.png')
    execFileSync('magick', [
      SOURCE,
      ...['-crop', '380x380+470+110', '+repage', '-resize', '290x290'],
      ...['-modulate', '160,180', '-sigmoidal-contrast', '4,50%'],
      ...['(', '-size', '290x290', 'xc:black', '-fill', 'white'],
      ...['-draw', 'circle 145,145 145,2', ')'],
      ...['-alpha', 'off', '-compose', 'CopyOpacity', '-composite', face],
    ])
    return ffmpeg('orbit.mp4', [
      ...['-f', 'lavfi', '-i', 'color=black:s=754x480:r=60'],
      ...['-loop', '1', '-i', face, '-filter_complex'],
      "[0][1]overlay=x='232+225*sin(2*PI*t*1.3)':y='95+80*cos(2*PI*t*1.3)'",
      ...['-t', '4', '-pix_fmt', 'yuv420p'],
    ])
  },
}
// Slow swim sways deeper the louder the soundtrack is.
const loud = ffmpeg('loud.wav', [
  ...['-f', 'lavfi', '-i', 'sine=frequency=70:duration=6:sample_rate=48000'],
  ...['-af', 'volume=6'],
])
const sound = name =>
  name === 'slowSwim'
    ? ['--audio=source', `--audio-file=${loud}`]
    : ['--audio=none']
const greenBacked = join(dir, 'green-backed.png')
execFileSync('magick', [
  DECK_B,
  ...['(', '+clone', '-fill', '#00bf00', '-colorize', '100', ')'],
  ...['(', '-clone', '0', '-colorspace', 'gray', '-level', '40%,60%', ')'],
  ...['-composite', greenBacked],
])
const deckB = name =>
  synthOnB.has(name)
    ? ['--look=?srcb=synth']
    : [
        `--look=?caption=${CAPTION}`,
        `--b=${GREEN_BACKED_B.has(name) ? greenBacked : DECK_B}`,
      ]
for (const name of names) {
  const picked = PICKED[name]
  const seconds = Math.max(SECONDS, Math.ceil(Number(picked ?? 0) + 0.5))
  try {
    execFileSync(
      'deno',
      [
        ...['run', '-A', '--config', 'scripts/gpuprof/deno.json'],
        ...['scripts/render/main.ts', MOVING_A[name]?.() ?? SOURCE, mov],
        ...[`--preset=${name}`, `--seconds=${seconds}`],
        ...deckB(name),
        ...sound(name),
        '--quiet',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )
    const first = frame(picked ?? at)
    const settled =
      picked !== undefined ||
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
console.log(`${names.length - failed.length} stills, ${failed.length} failed`)
if (failed.length > 0) console.log(`failed: ${failed.join(', ')}`)
