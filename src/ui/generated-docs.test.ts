import { expect, test } from 'vitest'

import { demos } from '../../scripts/demos.mjs'
import { table } from '../../scripts/readmegallery.mjs'

import { readFileSync } from 'node:fs'

test('the README gallery matches demos.json (run `pnpm demos:sync`)', () => {
  expect(readFileSync('README.md', 'utf8')).toContain(table)
})

test('every demo with outside footage is credited (run `pnpm demos:sync`)', () => {
  const notices = readFileSync('THIRD_PARTY.md', 'utf8')
  const borrowed = demos.filter(demo =>
    /wikimedia\.org|videoskillet\/sources\/(?!black\.png)/.test(demo.query),
  )
  expect(
    borrowed.filter(demo => !notices.includes(`demo “${demo.name}”`)),
  ).toEqual([])
})
