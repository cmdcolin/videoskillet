// Prints a minified stack with original positions.
//
//   node scripts/symbolicate.mjs report.txt [mapsDir]
//   pbpaste | node scripts/symbolicate.mjs - mapsDir
//
// mapsDir holds the `<chunk>.js.map` files of the build that produced the
// report: `dist/assets` after a local build, or the `sourcemaps` artifact of
// the deploy run.

import { existsSync, readFileSync } from 'node:fs'
import { SourceMap } from 'node:module'
import { basename, join } from 'node:path'

const FRAME = /(https?:\/\/[^\s)]*\/assets\/([^\s/:)]+\.js)):(\d+):(\d+)/

export const symbolicateLine = (line, load) => {
  const match = FRAME.exec(line)
  const map = match === null ? undefined : load(match[2])
  const origin =
    match === null || map === undefined
      ? undefined
      : map.findEntry(Number(match[3]) - 1, Number(match[4]) - 1)
  return origin === undefined ||
    origin.originalSource === undefined ||
    origin.originalLine === undefined
    ? line
    : `${line}\n      -> ${origin.originalSource.replace(/^(\.\.\/)+/, '')}:${origin.originalLine + 1}:${(origin.originalColumn ?? 0) + 1}${origin.name === undefined ? '' : ` ${origin.name}`}`
}

export const mapLoader = dir => {
  const cache = new Map()
  return chunk => {
    const file = join(dir, `${basename(chunk)}.map`)
    return cache.has(file)
      ? cache.get(file)
      : cache
          .set(
            file,
            existsSync(file)
              ? new SourceMap(JSON.parse(readFileSync(file, 'utf8')))
              : undefined,
          )
          .get(file)
  }
}

if (import.meta.main) {
  const [input = '-', dir = 'dist/assets'] = process.argv.slice(2)
  const text = readFileSync(input === '-' ? 0 : input, 'utf8')
  const load = mapLoader(dir)
  console.log(
    text
      .split('\n')
      .map(line => symbolicateLine(line, load))
      .join('\n'),
  )
}
