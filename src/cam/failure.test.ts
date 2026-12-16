import { describe, expect, it } from 'vitest'

import { CAMERA_ENDED, failureMessage, MIC_ENDED } from './failure'

describe('a failure on the camera page', () => {
  it('asks for a permission that was turned down', () => {
    const refused = new DOMException('no', 'NotAllowedError')
    expect(failureMessage({ during: 'sound', error: refused })).toMatch(
      /^Microphone access was turned down/,
    )
    expect(
      failureMessage({ during: 'captions', error: 'not-allowed' }),
    ).toMatch(/^Captions need the microphone/)
    expect(failureMessage({ during: 'tilt', error: null })).toMatch(
      /^Motion access was turned down/,
    )
  })

  it('words a person key that stopped and a browser with no speech service', () => {
    expect(failureMessage({ during: 'person key', error: null })).toMatch(
      /^The person key stopped working/,
    )
    expect(
      failureMessage({ during: 'captions', error: 'service-not-allowed' }),
    ).toMatch(/speech recognition/)
  })

  it('names what the page was doing, and the reason', () => {
    expect(
      failureMessage({ during: 'tape', error: new Error('encoder gone') }),
    ).toBe('tape: encoder gone')
    expect(failureMessage({ during: 'sound', error: new Error('busy') })).toBe(
      'sound: busy',
    )
    expect(
      failureMessage({ during: 'shutter', error: 'recording failed: full' }),
    ).toBe('recording failed: full')
  })
})

it('says the microphone stopped for a call', () => {
  expect(failureMessage({ during: 'sound', error: MIC_ENDED })).toMatch(
    /^The microphone stopped/,
  )
})

it('says the camera on B stopped', () => {
  expect(
    failureMessage({ during: 'camera on B', error: CAMERA_ENDED }),
  ).toMatch(/^The camera on B stopped/)
})
