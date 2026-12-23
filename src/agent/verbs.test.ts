import { describe, expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import urlParams from '../ui/urlParams.ts?raw'
import { LINK_PARAMS, linkProblems } from './link'
import { checkRoutes, checkSet, idleControls } from './verbs'

describe('setting controls', () => {
  it('names the control a misspelt or guessed one meant', () => {
    const { problems, write } = checkSet({ trackingError: 1, noiseIr: 9 })
    expect(write.unknown).toEqual(['trackingError', 'noiseIr'])
    expect(problems[0]).toContain('trackAmt')
    expect(problems[1]).toContain('noiseIre')
  })

  it('says where an out-of-range value landed', () => {
    const { values, write, problems } = checkSet({ vHold: 3 })
    expect(values).toEqual({ vHold: 1 })
    expect(write.clamped).toEqual(['vHold'])
    expect(problems[0]).toContain('stops at 1')
  })

  it('takes a mode switch by the name of its position', () => {
    const { values } = checkSet({ synthMix: 'Ring mod' })
    expect(values.synthMix).toBe(2)
  })

  it('refuses what is not a number, and what is not a patch', () => {
    expect(checkSet({ noiseIre: '5' }).write.rejected).toEqual(['noiseIre'])
    expect(checkSet({ noiseIre: Number.NaN }).values).toEqual({})
    expect(() => checkSet('noiseIre')).toThrow('controls by key')
    expect(() => checkSet(null)).toThrow('controls by key')
  })

  it('says a control does nothing until its circuit is on', () => {
    const written = { fbZoom: 1.1 }
    const now = { ...DEFAULT_CONTROLS, ...written }
    expect(idleControls(written, now, DEFAULT_CONTROLS)[0]).toContain('fbMix')
    expect(
      idleControls(written, { ...now, fbMix: 0.5 }, DEFAULT_CONTROLS),
    ).toEqual([])
  })
})

describe('routing a control', () => {
  it('says which source a guess meant', () => {
    const { routes, problems } = checkRoutes({
      tbStickNs: { source: 'kick', depth: 0.5 },
    })
    expect(routes).toEqual([])
    expect(problems[0]).toContain('use "hit"')
  })

  it('patches, pulls and clamps', () => {
    const { routes, pulled, problems } = checkRoutes({
      tbStickNs: { source: 'hit', depth: 4 },
      noiseIre: null,
    })
    expect(routes).toEqual([
      { target: 'tbStickNs', source: 'hit', rateHz: 1, depth: 1 },
    ])
    expect(pulled).toEqual(['noiseIre'])
    expect(problems).toHaveLength(1)
  })
})

describe('a link that asks for what is not there', () => {
  it('is quiet about a good one', () => {
    expect(
      linkProblems('preset=vhs&set=noiseIre:9&mod=noiseIre:sine:1:0.4', false),
    ).toEqual([])
    expect(linkProblems('set=&mod=&srcb=none&src=vhs static', false)).toEqual(
      [],
    )
  })

  it('names a preset near one that does not exist', () => {
    const [problem] = linkProblems('preset=vhs-worn', false)
    expect(problem).toContain('No preset "vhs-worn"')
    expect(problem).toContain('vhs')
  })

  it('reports each dropped control, value, routing and source', () => {
    const problems = linkProblems(
      'set=noiseIre:900,tbStickNs:abc&mod=noiseIre:bogus:1:0.4&src=barz&perset=vhs',
      true,
    )
    for (const part of ['900', '"abc"', '"bogus"', '"barz"', '"perset"'])
      expect(problems.join('\n')).toContain(part)
  })

  it('says a bare word is not a link', () => {
    expect(linkProblems('vhs', false)[0]).toContain('went to stock')
  })

  it('says a kick with no sound rests', () => {
    const link = 'mod=tbStickNs:hit:1:0.5'
    expect(linkProblems(link, false)).toHaveLength(1)
    expect(linkProblems(link, true)).toEqual([])
  })

  it('knows every parameter the parser reads', () => {
    const read = [
      ...urlParams.matchAll(/q\.(?:get|has)\('([a-z]+)'\)/g),
      ...urlParams.matchAll(/(?:one|num)\('([a-z]+)'/g),
    ].map(m => m[1]!)
    expect(read.length).toBeGreaterThan(20)
    for (const name of read) expect(LINK_PARAMS).toContain(name)
  })
})
