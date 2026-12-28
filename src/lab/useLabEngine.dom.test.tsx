import { expect, test, vi } from 'vitest'

import { watchPageLife } from './useLabEngine'

const show = (persisted: boolean) =>
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }))

test('reloads only a page restored from the back/forward cache', () => {
  const reload = vi.fn()
  const stop = watchPageLife(reload)
  show(false)
  expect(reload).not.toHaveBeenCalled()
  show(true)
  expect(reload).toHaveBeenCalledTimes(1)
  stop()
  show(true)
  expect(reload).toHaveBeenCalledTimes(1)
})
