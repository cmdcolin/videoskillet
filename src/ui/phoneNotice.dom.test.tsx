import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const phone = vi.hoisted(() => ({ desktopSite: false, phone: true }))

vi.mock('./phone', () => ({
  showsDesktopSite: () => phone.desktopSite,
  isPhone: () => phone.phone,
  layoutShrink: () => 1,
  desktopSiteSwitch: () => 'Turn off Desktop site in the browser’s menu.',
}))

async function show(cameraHref?: () => string) {
  vi.resetModules()
  const { showPhoneNotes } = await import('./phoneNotice')
  showPhoneNotes(cameraHref)
  const bar = document.querySelector<HTMLElement>('[role=status]')
  if (bar === null) throw new Error('no bar')
  return bar
}

const close = (bar: HTMLElement) => {
  bar.querySelector('button')?.click()
}

const referrer = (value: string) => {
  Object.defineProperty(document, 'referrer', { value, configurable: true })
}

beforeEach(() => {
  phone.desktopSite = false
  phone.phone = true
  referrer('')
  localStorage.clear()
  document.body.replaceChildren()
})

afterEach(() => {
  vi.restoreAllMocks()
})

test('the desktop-site note comes before the camera note', async () => {
  phone.desktopSite = true
  const bar = await show(() => '/cam/#set=a')
  expect(bar.textContent).toContain('desktop version')
})

test('closing the desktop-site note brings up the camera note', async () => {
  phone.desktopSite = true
  const bar = await show(() => '/cam/#set=a')
  close(bar)
  expect(bar.hidden).toBe(false)
  expect(bar.textContent).toContain('Open this look in the camera')
})

test('a closed note stays closed on the next visit', async () => {
  close(await show(() => '/cam/'))
  document.body.replaceChildren()
  expect((await show(() => '/cam/')).hidden).toBe(true)
})

test('a page with no camera link shows only the desktop-site note', async () => {
  expect((await show()).hidden).toBe(true)
  document.body.replaceChildren()
  phone.desktopSite = true
  const bar = await show()
  expect(bar.textContent).toContain('desktop version')
  expect(bar.querySelector('a')).toBeNull()
})

test('a visitor who came from this site gets no camera note', async () => {
  referrer(`${location.origin}/`)
  expect((await show(() => '/cam/')).hidden).toBe(true)
})

test('a visitor from elsewhere gets the camera note', async () => {
  referrer('https://example.com/')
  expect((await show(() => '/cam/')).hidden).toBe(false)
})

test('the camera link is read again when pressed', async () => {
  let look = 'a'
  const bar = await show(() => `/cam/#set=${look}`)
  look = 'b'
  const go = bar.querySelector('a')
  go?.addEventListener('click', e => {
    e.preventDefault()
  })
  go?.dispatchEvent(new MouseEvent('click', { cancelable: true }))
  expect(go?.getAttribute('href')).toBe('/cam/#set=b')
})

test('the close button works without storage', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  const bar = await show(() => '/cam/')
  expect(bar.hidden).toBe(false)
  close(bar)
  expect(bar.hidden).toBe(true)
})
