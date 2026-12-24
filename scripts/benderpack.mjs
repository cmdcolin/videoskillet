// Bundles bender's engine, without its panel, into src/lab/bender/ for the lab.
//
//   node scripts/benderpack.mjs            from the bender checkout beside this one
//   node scripts/benderpack.mjs <path>     from another checkout, such as a worktree
//
// The two files it writes are committed, because CI has no bender checkout to
// build them from. bender's src/embed/index.ts is the entry, and `player.d.ts`
// beside them is written by hand from its exported types.

import { build } from 'vite'

import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/lab/bender/', import.meta.url))

const git = (root, ...rest) =>
  execFileSync('git', ['-C', root, ...rest], { encoding: 'utf8' }).trim()

// The sibling sits beside this repo's primary checkout, so a worktree finds it.
const primary = dirname(
  git(process.cwd(), 'rev-parse', '--path-format=absolute', '--git-common-dir'),
)
const bender = resolve(process.argv[2] ?? join(primary, '..', 'bender'))
const dirty = git(bender, 'status', '--porcelain', '--', 'src') !== ''
const commit = git(bender, 'rev-parse', '--short', 'HEAD')

const bundle = async entry => {
  const built = await build({
    root: bender,
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    build: {
      write: false,
      target: 'es2022',
      lib: { entry: join(bender, entry), formats: ['es'] },
      // The worklet is served as it is written here, so it is minified now.
      rolldownOptions: { output: { minify: true } },
    },
  })
  const [chunk, ...rest] = [built].flat().flatMap(b => b.output)
  if (rest.length > 0)
    throw new Error(`${entry} built to ${rest.length + 1} files; expected one`)
  return chunk.code
}

const banner = `// Built from bender ${commit}${dirty ? ' with uncommitted changes' : ''} by scripts/benderpack.mjs. Do not edit.
/* oxlint-disable */
`

mkdirSync(OUT, { recursive: true })
const [player, worklet] = await Promise.all([
  bundle('src/embed/index.ts'),
  bundle('src/dsp/worklet.ts'),
])
writeFileSync(join(OUT, 'player.js'), banner + player)
// The export makes it a module, so its names stay out of the global scope that
// the type checker gives a script.
writeFileSync(join(OUT, 'bender.worklet.js'), `${banner}${worklet}export {}\n`)
for (const file of ['player.js', 'bender.worklet.js'])
  console.log(
    `${file}  ${Math.round(statSync(join(OUT, file)).size / 1024)} kB`,
  )
if (dirty) console.warn('bender has uncommitted changes under src/')
