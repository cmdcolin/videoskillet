// The still the app shows for each preset: the preset over
// `public/presetthumbs/source.jpg`, rendered by the command-line engine, so no
// browser window opens.
//
// Usage: node scripts/presetthumbs.mjs [--only=name,name] [--at=2.5]
//   needs `pnpm render:build` first, and deno, ffmpeg and ImageMagick.
//   About 9 s a preset.

import { flag } from './harness.mjs'

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OUT = 'public/presetthumbs'
const SOURCE = join(OUT, 'source.jpg')
const SECONDS = 3
const at = flag('at', '2.5')
const only = flag('only', null)?.split(',') ?? null

const names = [
  ...readFileSync('src/ui/presets.ts', 'utf8').matchAll(/^ {4}name: '(\w+)'/gm),
]
  .map(m => m[1])
  .filter(n => only === null || only.includes(n))

const dir = mkdtempSync(join(tmpdir(), 'presetthumbs-'))
const mov = join(dir, 'take.mov')
const failed = []
for (const name of names) {
  try {
    execFileSync(
      'deno',
      [
        ...['run', '-A', '--config', 'scripts/gpuprof/deno.json'],
        ...['scripts/render/main.ts', SOURCE, mov],
        ...[`--preset=${name}`, `--seconds=${SECONDS}`],
        ...['--audio=none', '--quiet'],
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )
    const png = join(dir, 'frame.png')
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-y', '-ss', at, '-i', mov],
      ...['-frames:v', '1', png],
    ])
    execFileSync('magick', [
      png,
      ...['-resize', '160x120^', '-gravity', 'center', '-extent', '160x120'],
      ...['-quality', '78', join(OUT, `${name}.webp`)],
    ])
    console.log(`thumb ${name}`)
  } catch (e) {
    failed.push(name)
    console.log(`FAILED ${name}: ${String(e.stderr ?? e).slice(-200)}`)
  }
}
rmSync(dir, { recursive: true })
console.log(`${names.length - failed.length} stills, ${failed.length} failed`)
if (failed.length > 0) console.log(`failed: ${failed.join(', ')}`)
