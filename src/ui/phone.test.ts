import { afterEach, describe, expect, test, vi } from 'vitest'

import {
  PHONE,
  cameraLink,
  desktopSiteSwitch,
  isPhone,
  showsDesktopSite,
} from './phone'

import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'

interface Device {
  screen: [number, number]
  layoutWidth: number
  coarse?: boolean
  portrait?: boolean
  userAgent?: string
  touchPoints?: number
}

function holding(device: Device) {
  const { coarse = true, portrait = true } = device
  vi.stubGlobal('screen', {
    width: device.screen[0],
    height: device.screen[1],
  })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches:
      query === '(pointer: coarse)'
        ? coarse
        : query === '(orientation: portrait)'
          ? portrait
          : query === PHONE
            ? coarse && device.layoutWidth <= 900
            : false,
  }))
  const classes = new Set<string>()
  vi.stubGlobal('document', {
    documentElement: { clientWidth: device.layoutWidth, classList: classes },
  })
  vi.stubGlobal('navigator', {
    userAgent: device.userAgent ?? 'Mozilla/5.0 (Linux; Android 14) Mobile',
    maxTouchPoints: device.touchPoints ?? 5,
  })
  return classes
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('showsDesktopSite', () => {
  test('catches a phone laid out at the desktop width', () => {
    holding({ screen: [412, 915], layoutWidth: 980 })
    expect(showsDesktopSite()).toBe(true)
  })

  test('catches Samsung Internet at 1024 on a narrow phone', () => {
    holding({ screen: [360, 780], layoutWidth: 1024 })
    expect(showsDesktopSite()).toBe(true)
  })

  test('leaves a phone at its own width alone', () => {
    holding({ screen: [412, 915], layoutWidth: 412 })
    expect(showsDesktopSite()).toBe(false)
  })

  test('leaves a phone zoomed out to 50% alone', () => {
    holding({ screen: [412, 915], layoutWidth: 824 })
    expect(showsDesktopSite()).toBe(false)
  })

  test('leaves a phone held sideways alone', () => {
    holding({ screen: [412, 915], layoutWidth: 980, portrait: false })
    expect(showsDesktopSite()).toBe(false)
  })

  test('leaves an iPad showing the desktop site alone', () => {
    holding({ screen: [820, 1180], layoutWidth: 980 })
    expect(showsDesktopSite()).toBe(false)
  })

  test('leaves a desktop with a mouse alone', () => {
    holding({ screen: [400, 900], layoutWidth: 980, coarse: false })
    expect(showsDesktopSite()).toBe(false)
  })
})

test('a phone at its own width counts as a phone', () => {
  holding({ screen: [412, 915], layoutWidth: 412 })
  expect(isPhone()).toBe(true)
})

test('a desktop does not count as a phone', () => {
  holding({ screen: [1920, 1080], layoutWidth: 1600, coarse: false })
  expect(isPhone()).toBe(false)
})

test('a phone showing the desktop site still counts as a phone', () => {
  holding({ screen: [412, 915], layoutWidth: 980 })
  expect(isPhone()).toBe(true)
})

test('landing.css writes PHONE the same way', () => {
  const css = readFileSync(
    new URL('../../site/styles/landing.css', import.meta.url),
    'utf8',
  )
  expect(css.replaceAll(/\s+/g, ' ')).toContain(PHONE)
})

test.each<Device>([
  { screen: [412, 915], layoutWidth: 980 },
  { screen: [360, 780], layoutWidth: 1024 },
  { screen: [412, 915], layoutWidth: 412 },
  { screen: [412, 915], layoutWidth: 824 },
  { screen: [412, 915], layoutWidth: 980, portrait: false },
  { screen: [820, 1180], layoutWidth: 980 },
  { screen: [400, 900], layoutWidth: 980, coarse: false },
])('landingHead.js marks a phone as showsDesktopSite does: %o', device => {
  const classes = holding(device)
  const script = readFileSync(
    new URL('../../site/scripts/landingHead.js', import.meta.url),
    'utf8',
  )
  runInThisContext(script)
  expect(classes.has('phone')).toBe(showsDesktopSite())
})

describe('desktopSiteSwitch', () => {
  test('sends an iPhone posing as a Mac to the page menu', () => {
    holding({
      screen: [390, 844],
      layoutWidth: 980,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari',
    })
    expect(desktopSiteSwitch()).toContain('Request Mobile Website')
  })

  test('sends a Mac with no touch screen to the Desktop site switch', () => {
    holding({
      screen: [390, 844],
      layoutWidth: 980,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari',
      touchPoints: 0,
    })
    expect(desktopSiteSwitch()).toContain('Desktop site')
  })

  test('sends Chrome on Android to the Desktop site switch', () => {
    holding({ screen: [412, 915], layoutWidth: 980 })
    expect(desktopSiteSwitch()).toContain('Desktop site')
  })
})

test('cameraLink carries the board and names it', () => {
  expect(cameraLink('set=abc&mod=x', 'Night bus')).toBe(
    '/cam/#set=abc&mod=x&name=Night%20bus',
  )
})
