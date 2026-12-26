import { describe, expect, it } from 'vitest'

import { createRequire } from 'node:module'
import vm from 'node:vm'

const { verbs } = createRequire(import.meta.url)('./agent.cjs')

// The app's page, as the endpoint sees it: something that evaluates code.
const pageWith = window => {
  const context = vm.createContext({ window })
  return code => vm.runInContext(code, context)
}

const over = window =>
  verbs({ page: pageWith(window), snapshot: () => Promise.resolve('') })

describe('the desktop app for an agent', () => {
  it('hands arguments to the board as data', async () => {
    const seen = []
    const table = over({
      vfBoard: {
        find: (...args) => (seen.push(args), { controls: [] }),
        apply: (...args) => (seen.push(args), {}),
        arrive: (...args) => (seen.push(args), {}),
      },
    })
    const hostile = '"); window.pwned = 1; ("\u2028`${1}`'
    await table.find({ words: hostile, limit: 3 })
    await table.apply({ link: hostile })
    await table.apply({ link: '#', arrive: 'morph', seconds: 4 })
    await table.apply({ link: '#', arrive: 'roll' })
    expect(seen).toEqual([
      [hostile, 3],
      [hostile],
      ['#', 'morph', 4],
      ['#', 'roll'],
    ])
  })

  it('passes on the message of a verb that throws', async () => {
    const table = over({
      vfBoard: {
        route: () => {
          throw new Error('route takes routings by control')
        },
      },
    })
    await expect(table.route({})).rejects.toThrow('route takes routings')
  })

  it('says when the page has no such verb, and still sets its controls', async () => {
    const table = over({
      vfBoard: {},
      vf: { applyControls: patch => ({ applied: Object.keys(patch) }) },
    })
    await expect(table.measure({})).rejects.toThrow('older videoskillet')
    await expect(table.set({ controls: { noiseIre: 9 } })).resolves.toEqual({
      applied: ['noiseIre'],
    })
  })

  it('reaches the lab where the page is the lab', async () => {
    const table = over({ vfLab: { state: () => ({ story: 'pinmatrix' }) } })
    await expect(table.state({})).resolves.toEqual({ story: 'pinmatrix' })
  })
})
