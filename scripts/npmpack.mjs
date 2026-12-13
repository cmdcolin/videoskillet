// Stages the engine as an npm package under npm/.
//
// jsrpack.mjs stages src/core as a plain-ESM TypeScript package in jsr/. This
// compiles that to JavaScript with declarations, because Node does not run
// `.ts` files from node_modules.

import { deepStrictEqual } from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'npm')
const run = (bin, args) =>
  execFileSync(bin, args, { cwd: ROOT, stdio: 'inherit' })

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

run('node', ['scripts/jsrpack.mjs'])
rmSync(OUT, { recursive: true, force: true })

const tsconfig = join(ROOT, 'jsr/tsconfig.npm.json')
writeFileSync(
  tsconfig,
  JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'bundler',
      lib: ['ES2023', 'DOM', 'DOM.Iterable', 'esnext.iterator'],
      types: ['@webgpu/types'],
      typeRoots: ['../node_modules'],
      strict: true,
      skipLibCheck: true,
      declaration: true,
      rewriteRelativeImportExtensions: true,
      outDir: '../npm/dist',
      rootDir: '.',
    },
    include: ['mod.ts', 'core/**/*.ts'],
  }),
)
run('node_modules/.bin/tsrs', ['-p', tsconfig])
rmSync(tsconfig)

cpSync(
  join(ROOT, 'jsr/core/signal/buzz.worklet.js'),
  join(OUT, 'dist/core/signal/buzz.worklet.js'),
)
cpSync(join(ROOT, 'LICENSE'), join(OUT, 'LICENSE'))
writeFileSync(
  join(OUT, 'README.md'),
  readFileSync(join(ROOT, 'jsr/README.md'), 'utf8')
    .replace('# @videoskillet/videoskillet', '# videoskillet')
    .replaceAll("from '@videoskillet/videoskillet'", "from 'videoskillet'"),
)

writeFileSync(
  join(OUT, 'package.json'),
  `${JSON.stringify(
    {
      name: 'videoskillet',
      version: pkg.version,
      description: pkg.description,
      license: pkg.license,
      homepage: pkg.homepage,
      repository: pkg.repository,
      keywords: pkg.keywords,
      type: 'module',
      sideEffects: false,
      main: './dist/mod.js',
      types: './dist/mod.d.ts',
      exports: {
        '.': { types: './dist/mod.d.ts', default: './dist/mod.js' },
      },
      files: ['dist', 'README.md', 'LICENSE'],
      peerDependencies: {
        '@webgpu/types': pkg.devDependencies['@webgpu/types'],
      },
      peerDependenciesMeta: { '@webgpu/types': { optional: true } },
    },
    null,
    2,
  )}\n`,
)

const staged = await import(pathToFileURL(join(OUT, 'dist/mod.js')).href)
deepStrictEqual(Object.keys(staged).sort(), [
  'CONTROL_KEYS',
  'DEFAULT_CONTROLS',
  'Engine',
  'STOCK_HOLD',
  'atRest',
  'carryOver',
  'superviseEngine',
])
