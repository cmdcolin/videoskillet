import { renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

import { ReportContext } from './report'
import { useLabEngine } from './useLabEngine'

import type { Supervision } from '../core/gpu/engineSupervisor'
import type { ReactNode } from 'react'

const seen = vi.hoisted((): { s: Supervision | null } => ({ s: null }))
vi.mock('../core/gpu/engineSupervisor', () => ({
  carryOver: () => {},
  superviseEngine: (_: HTMLCanvasElement, s: Supervision) => {
    seen.s = s
    return () => {}
  },
}))

test('a graphics fault in the lab reaches the page that mounted it', () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    },
  )
  const report = vi.fn()
  const canvasRef = { current: document.createElement('canvas') }
  renderHook(() => useLabEngine(canvasRef), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ReportContext value={report}>{children}</ReportContext>
    ),
  })
  seen.s?.report?.('build', 'The signal path failed to build', true)
  expect(report).toHaveBeenCalledWith(
    'build',
    'The signal path failed to build',
    true,
  )
  vi.unstubAllGlobals()
})
