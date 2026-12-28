import { describe, expect, it } from 'vitest'

import { GROUPS } from '../src/ui/controls'

import { readFileSync } from 'node:fs'

// An agent writes a link from this file, so what it needs is every key, and it
// reads whatever `pnpm docgen` last wrote.
describe('public/llms-full.txt', () => {
  const text = readFileSync('public/llms-full.txt', 'utf8')

  it('lists every control by the key a link takes', () => {
    const missing = GROUPS.flatMap(g => g.sliders)
      .filter(s => !text.includes(`\n${s.key}  (${s.label})\n`))
      .map(s => s.key)
    expect(missing).toEqual([])
  })
})
