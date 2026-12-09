// The still the app shows for each preset: the preset over
// `public/presetthumbs/source.jpg`, with `public/sample-b.jpg` on deck B and a
// caption for the character generator,
// rendered by the command-line engine, so no browser window opens. A preset
// that is flat or close to the clean picture at the usual moment gets the
// frame furthest from clean.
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
for (const name of names) {
  try {
    execFileSync(
      'deno',
      [
        ...['run', '-A', '--config', 'scripts/gpuprof/deno.json'],
        ...['scripts/render/main.ts', SOURCE, mov],
        ...[`--preset=${name}`, `--seconds=${SECONDS}`],
        ...[`--look=?caption=${CAPTION}`, `--b=${DECK_B}`],
        ...['--audio=none', '--quiet'],
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )
    const first = frame(at)
    const settled = !first.weak && (first.far >= NEAR || name === 'clean')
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
