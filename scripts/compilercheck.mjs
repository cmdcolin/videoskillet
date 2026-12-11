// Fails if React Compiler cannot optimize a component or hook.
//
// Why this needs its own check: a bailout is not an error anywhere else. `pnpm
// build` succeeds, `tsc` succeeds, `oxlint` succeeds, the tests pass, and the
// page renders correctly — the compiler simply leaves that component
// unmemoized and says nothing. The only symptom is the panel getting slower,
// and in this app the panel is one component (`App`) that builds ~200 control
// rows, so a bailout there costs a re-render of all of them on every write.
//
// The known ways to trip it, all of which have happened here:
//
//   - reading a ref during render, including reading one *out of an object*,
//     which marks the whole object as ref-ish (see the `{ engine, engineRef }`
//     destructure in app.tsx);
//   - writing a ref during render, which is what the "latest callback" pattern
//     does if you reach for it;
//   - assigning to a property of a value that `useState` returned, such as
//     `video.muted = true`. Pass the value to a module-level function that does
//     the write.
//
// Run: `pnpm compiler`.

import { transformSync } from 'oxc-transform-react'

import { reactCompiler } from '../vite.shared.ts'

import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

async function sources(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...(await sources(full)))
    } else if (/\.tsx?$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

const bailouts = async file =>
  transformSync(file, await readFile(file, 'utf8'), {
    lang: file.endsWith('.tsx') ? 'tsx' : 'ts',
    reactCompiler,
  }).errors.map(error => `  ${file}\n    ${error.message}`)

const files = (await sources('src')).sort()
const failures = (await Promise.all(files.map(bailouts))).flat()

if (failures.length > 0) {
  console.error(`\nReact Compiler could not optimize ${failures.length}:`)
  console.error(failures.join('\n'))
  console.error(
    '\nThis component loses memoization silently — nothing else in the build\n' +
      'will tell you. See the header of scripts/compilercheck.mjs for the\n' +
      'patterns that cause it.',
  )
  process.exit(1)
}

console.log(`React Compiler: no bailouts across ${files.length} files.`)
