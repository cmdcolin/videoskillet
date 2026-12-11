import { describe, expect, test } from 'vitest'

import { STORIES } from './stories'

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OPEN = '<script type="module">'

const script = (id: string) => {
  const html = readFileSync(
    join(process.cwd(), 'public/lab/examples', `${id}.html`),
    'utf8',
  )
  const from = html.indexOf(OPEN) + OPEN.length
  return html.slice(from, html.indexOf('</script>', from))
}

const syntaxError = (source: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'lab-example-'))
  const file = join(dir, 'example.mjs')
  writeFileSync(file, source)
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
    return ''
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  } finally {
    rmSync(dir, { recursive: true })
  }
}

describe('the standalone example for each lab story', () => {
  for (const { id } of STORIES) {
    test(`${id} has a script that parses`, () => {
      expect(syntaxError(script(id))).toBe('')
    })
  }
})
