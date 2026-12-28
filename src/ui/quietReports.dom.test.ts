import { beforeEach, describe, expect, it } from 'vitest'

import { rememberQuiet, reportsQuiet } from './quietReports'

const SITE = 'videoskillet.example'

describe('reportsQuiet', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('lets a visitor report', () => {
    rememberQuiet('?preset=vhs')
    expect(reportsQuiet(SITE, false)).toBe(false)
  })

  it('is quiet in an automated browser and on this machine', () => {
    expect(reportsQuiet(SITE, true)).toBe(true)
    expect(reportsQuiet('localhost', false)).toBe(true)
  })

  it('remembers ?noreports=1 until ?noreports=0', () => {
    rememberQuiet('?noreports=1')
    rememberQuiet('')
    expect(reportsQuiet(SITE, false)).toBe(true)
    rememberQuiet('?noreports=0')
    expect(reportsQuiet(SITE, false)).toBe(false)
  })
})
