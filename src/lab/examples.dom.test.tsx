import { describe, expect, test } from 'vitest'

import { CONTROL_KEYS } from '../core/controls'
import { PACKAGE_URL } from './engineCode'
import { STORIES } from './stories'

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = join(process.cwd(), 'public/lab/examples')
const read = (id: string) => readFileSync(join(DIR, `${id}.html`), 'utf8')
const CONTROLS = new Set<string>(CONTROL_KEYS)

const NOT_CONTROLS = new Set([
  'depth',
  'dry',
  'duration',
  'h',
  'id',
  'left',
  'max',
  'min',
  'mistune',
  'rateHz',
  'reverb',
  'right',
  'snow',
  'start',
  'w',
  'x',
  'y',
])

const numericKeys = (html: string) => {
  const script = html.slice(html.indexOf('<script type="module">'))
  return [...script.matchAll(/(?:^|[,{\s])(\w+):\s*-?\d/g)].map(
    ([, key]) => key ?? '',
  )
}

describe('the standalone example for each lab story', () => {
  test('exists for every story, and only for stories', () => {
    const files = readdirSync(DIR)
      .filter(f => f.endsWith('.html'))
      .map(f => f.replace(/\.html$/, ''))
    expect(files.toSorted()).toEqual(STORIES.map(s => s.id).toSorted())
  })

  for (const { id } of STORIES) {
    test(`${id} imports only the published package`, () => {
      const imports = [...read(id).matchAll(/from\s+'([^']+)'/g)].map(
        ([, from]) => from,
      )
      expect(imports.length).toBeGreaterThan(0)
      for (const from of imports) expect(from).toBe(PACKAGE_URL)
    })

    test(`${id} sets only real controls`, () => {
      for (const key of numericKeys(read(id)))
        expect(
          CONTROLS.has(key) || NOT_CONTROLS.has(key),
          `${id}: ${key}`,
        ).toBe(true)
    })
  }
})
