import { heldAdapter } from '../core/gpu/context'
import { trace } from '../core/gpu/trace'
import { version } from '../version'
import { putErrorReport } from './cloud'
import { device } from './takeLog'

// Errors a visitor saw go to the `errorReports` collection, which functions/
// emails out hourly with the take reports. A report carries the browser's own
// words and the last lines of the session's trace, so a question about a fault
// is answered from reports already sent. /privacy/ says what a report carries.

// firestore.rules lists the same kinds and refuses any other, and a refused
// report is lost without a trace. `pnpm test:rules` sends one of each.
export const ERROR_KINDS = [
  'build',
  'unavailable',
  'software',
  'lost',
  'hung',
  'budget',
  'gpu',
  'script',
] as const

export type ErrorKind = (typeof ERROR_KINDS)[number]

export type ErrorReport = Record<string, string | number | boolean>

const MESSAGE = 500
const STACK = 1000
const TRACE = 1500
const TRACE_LINES = 20
const PER_PAGE = 5

const withoutQueries = (text: string) =>
  text.replace(/(\w+:\/\/[^\s?#)]*)[?#][^\s):]*/g, '$1')

export const errorReport = (
  kind: ErrorKind,
  message: string,
  fatal: boolean,
  stack = '',
): ErrorReport => ({
  kind,
  fatal,
  message: withoutQueries(message).slice(0, MESSAGE),
  ...(stack === '' ? {} : { stack: withoutQueries(stack).slice(0, STACK) }),
  page: location.pathname.slice(0, 64),
  seconds: Math.round(performance.now() / 1000),
  trace: trace.live().slice(-TRACE_LINES).join('\n').slice(-TRACE),
  ...(heldAdapter() === '' ? {} : { gpu: heldAdapter().slice(0, 100) }),
  version,
  browser: navigator.userAgent.slice(0, 200),
})

// Each distinct error once a page load, and a few in all, so an error a
// render loop repeats every frame sends one report. A fatal error is sent
// however many came before it.
type Report = (
  kind: ErrorKind,
  message: string,
  fatal: boolean,
  stack?: string,
) => void

export const reporter = (send: Report): Report => {
  const seen = new Set<string>()
  return (kind, message, fatal, stack) => {
    const key = `${kind}|${message}`
    if (!seen.has(key) && (fatal || seen.size < PER_PAGE)) {
      seen.add(key)
      send(kind, message, fatal, stack)
    }
  }
}

export const reportError = reporter((kind, message, fatal, stack) => {
  if (import.meta.env.PROD) {
    const report = errorReport(kind, message, fatal, stack)
    void device().then(d => putErrorReport({ ...report, ...d }))
  }
})

const describe = (e: unknown) =>
  e instanceof Error
    ? { message: `${e.name}: ${e.message}`, stack: e.stack ?? '' }
    : { message: String(e), stack: '' }

// A script error from another origin reaches the page as "Script error." with
// nothing else, and ResizeObserver's loop warning is not a fault. Firebase
// Auth's popup-closed timer fires after the sign-in has already settled and
// trips its own assertion, which the person never sees. reCAPTCHA rejects a
// promise of its own when a slow phone keeps App Check waiting, and App Check
// asks again.
const NOISE = [
  'Script error.',
  'ResizeObserver loop',
  'INTERNAL ASSERTION FAILED: Pending promise was never set',
  'reCAPTCHA Timeout',
]

// An extension's own script failing inside the page. A stack that also passes
// through this site is kept, since our call may be what went wrong.
const fromExtension = (stack: string) =>
  /\b[\w-]+-extension:\/\//.test(stack) && !stack.includes(location.origin)

export const isNoise = (message: string, stack: string) =>
  NOISE.some(n => message.includes(n)) || fromExtension(stack)

let watching = false

export function watchErrors() {
  if (!watching) {
    watching = true
    window.addEventListener('error', e => {
      const { stack } = describe(e.error)
      if (!isNoise(e.message, stack))
        reportError('script', e.message, false, stack)
    })
    window.addEventListener('unhandledrejection', e => {
      const { message, stack } = describe(e.reason)
      if (!isNoise(message, stack)) reportError('script', message, false, stack)
    })
  }
}
