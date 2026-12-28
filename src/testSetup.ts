import { afterAll, beforeEach } from 'vitest'

// Most of the suite runs on bare node, so `localStorage` gets a shim rather
// than the whole suite getting a DOM. Only the four methods storage.ts calls.
// Without it any code path that persists writes a ReferenceError through
// storage.ts's guard, which is noise a passing test should not print. The
// `*.dom.test.tsx` files run in jsdom and get the same shim in place of
// jsdom's own, so both kinds start each test with nothing stored.
const map = new Map<string, string>()

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  },
})

// Cleared between tests so nothing a persisting call site wrote leaks into the
// next one — the shim is one store for the whole file, where the real thing is
// one per page load.
beforeEach(() => {
  map.clear()
})

// jsdom lays nothing out and has no `scrollIntoView`, which BoxRows calls when
// a press opens a box.
if (
  typeof Element !== 'undefined' &&
  typeof Element.prototype.scrollIntoView !== 'function'
)
  Element.prototype.scrollIntoView = () => {}

// jsdom plays no animations and has no `animate`, which the lab's static calls.
if (
  typeof Element !== 'undefined' &&
  typeof Element.prototype.animate !== 'function'
)
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: () => ({ cancel: () => {} }),
  })

// A test file's page goes away at the end, and says so as a browser's does, so
// a write still waiting on a timer lands before its page is gone.
afterAll(() => {
  if (typeof document !== 'undefined')
    window.dispatchEvent(new Event('pagehide'))
})

// jsdom has no `matchMedia` either. Every query answers no, as a wide window
// with a mouse does, and a test that needs another answer puts its own in.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function')
  window.matchMedia = media =>
    Object.assign(new EventTarget(), {
      media,
      matches: false,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
    })
