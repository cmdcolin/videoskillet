import { expect, test } from 'vitest'

import { readFileSync } from 'node:fs'

const source = readFileSync('src/core/gpu/pipeline.ts', 'utf8')

// Decode reads the phosphor state out of one buffer and writes it into the
// other, so each decode has to read what the one before it wrote. `endTake`
// rewinds `frame` by the length of the take, and a pick keyed off its parity
// read the state from two frames back after any take of odd length.

test('the phosphor ping-pong is picked off its own flip, not the frame counter', () => {
  const picks = [...source.matchAll(/this\.decodeBgs\[([^\]]+)\]/g)]
    .map(m => m[1])
    .filter(i => i !== '0')
  expect(picks).toEqual(['this.phosphorSide'])
  expect(source).not.toMatch(/this\.frame\s*(?:%\s*2|&\s*1)\b/)
})

test('the flip turns over once per submitted frame, right after the submit', () => {
  const turns = [...source.matchAll(/this\.phosphorSide = (.+)$/gm)].map(
    m => m[1],
  )
  expect(turns).toHaveLength(2)
  expect(turns).toEqual(
    expect.arrayContaining(['0', 'this.phosphorSide === 0 ? 1 : 0']),
  )
  expect(source).toMatch(
    /d\.queue\.submit\(\[enc\.finish\(\)\]\)\n\s*this\.phosphorSide = this\.phosphorSide === 0 \? 1 : 0\n/,
  )
})

test('the pickup tube is cleared once as it goes idle, and compose writes it only while it is on', () => {
  const compose = readFileSync('src/core/gpu/shaders/compose.wgsl', 'utf8')
  const writes = (wgsl: string) =>
    [...wgsl.matchAll(/tube\[[^\]]+\] = /g)].length
  const between = (from: string, to: string) => {
    const start = compose.indexOf(from)
    expect(start).toBeGreaterThan(-1)
    return compose.slice(start, compose.indexOf(to, start))
  }
  // Two in the reading beam, two emptying its half while only the glass is in
  // use, and one in the glass. All of them sit behind their own controls.
  expect(writes(between('fn tubeRead(', '\n}\n'))).toBe(2)
  expect(writes(between('} else if (sticks) {', '\n  }\n'))).toBe(2)
  expect(writes(between('fn stick(', '\n}\n'))).toBe(1)
  expect(writes(compose)).toBe(5)
  expect(compose).toMatch(/if \(tubeOn\) \{\n\s*fb = pow\(tubeRead\(/)
  expect(compose).toMatch(/if \(sticks\) \{\n\s*fb = stick\(/)
  expect(source).toMatch(
    /const tubeOn = vals\.fbLag > 0 \|\| vals\.fbComet > 0 \|\| vals\.fbStick > 0\n\s*if \(this\.tubeCharged && !tubeOn\) enc\.clearBuffer\(this\.targetBuf\)\n\s*this\.tubeCharged = tubeOn\n/,
  )
})
