import { describe, expect, it } from 'vitest'

import { trace } from '../core/gpu/trace'
import { errorReport, isNoise, reporter } from './errorLog'

describe('errorReport', () => {
  it('keeps a link out of a message and a stack, but not its path', () => {
    const r = errorReport(
      'script',
      'failed to load https://example.com/clip.mp4?token=abc#t=3',
      false,
      'Error\n    at f (http://localhost/assets/app.js?v=2:1:5)',
    )
    expect(r.message).toBe('failed to load https://example.com/clip.mp4')
    expect(r.stack).toBe('Error\n    at f (http://localhost/assets/app.js:1:5)')
  })

  it('carries the end of the session trace and caps each field', () => {
    trace.add('gpuError', 'invalid pipeline')
    const r = errorReport('build', 'x'.repeat(600), true)
    expect(r.trace).toMatch(/gpuError\|invalid pipeline$/)
    expect(r.message).toHaveLength(500)
    expect(r).toMatchObject({ kind: 'build', fatal: true })
    expect(r).not.toHaveProperty('stack')
  })
})

describe('reporter', () => {
  it('sends each distinct error once, and five in all', () => {
    const sent: string[] = []
    const report = reporter((kind, message) => sent.push(`${kind} ${message}`))
    report('gpu', 'invalid pipeline', false)
    report('gpu', 'invalid pipeline', false)
    report('script', 'invalid pipeline', false)
    for (const n of [1, 2, 3, 4, 5]) report('script', `error ${n}`, false)
    expect(sent).toEqual([
      'gpu invalid pipeline',
      'script invalid pipeline',
      'script error 1',
      'script error 2',
      'script error 3',
    ])
  })

  it('sends a fatal error after the five, once', () => {
    const sent: string[] = []
    const report = reporter((kind, message) => sent.push(`${kind} ${message}`))
    for (const n of [1, 2, 3, 4, 5, 6]) report('script', `error ${n}`, false)
    report('lost', 'device lost', true)
    report('lost', 'device lost', true)
    expect(sent).toHaveLength(6)
    expect(sent.at(-1)).toBe('lost device lost')
  })
})

describe('isNoise', () => {
  const ext =
    'at render (chrome-extension://lpdfdheclggihifl/assets/js/t.js:15:2)'
  const ours = `at draw (${location.origin}/assets/app.js:1:5)`

  it('drops an error thrown wholly inside an extension', () => {
    const message = "Uncaught SyntaxError: 'motion' has already been declared"
    expect(isNoise(message, `SyntaxError\n    ${ext}`)).toBe(true)
    expect(isNoise(message, `SyntaxError\n    ${ours}`)).toBe(false)
  })

  it('keeps an error whose stack passes through this site', () => {
    expect(isNoise('TypeError: x', `${ext}\n    ${ours}`)).toBe(false)
  })

  it("drops reCAPTCHA's own timeout", () => {
    expect(
      isNoise(
        'Error: reCAPTCHA Timeout (23)',
        'at https://www.gstatic.com/recaptcha/releases/x/recaptcha__pt_br.js:231:188',
      ),
    ).toBe(true)
  })
})
