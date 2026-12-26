import { deleteApp, initializeApp } from 'firebase-admin/app'
import { Timestamp, getFirestore } from 'firebase-admin/firestore'
import { afterAll, describe, expect, it } from 'vitest'

import { digest, gather, worthMailing } from './digest.js'

const at = iso => Timestamp.fromDate(new Date(iso))

const found = (reports, total) => ({
  reports,
  total,
  scanned: total,
  inHour: total,
})

const report = (over = {}) => ({
  kind: 'lost',
  version: '2.6.0',
  browser: 'Chrome/141',
  page: '/cam/',
  width: 822,
  height: 1096,
  fps: 30,
  codec: 'avc1.64001f',
  hardware: 'no',
  seconds: 7,
  frames: 210,
  held: 40,
  deepest: 3,
  encoded: 170,
  chunks: 168,
  bytes: 21_500_000,
  streamed: true,
  coded: '816x1088',
  canvas: '822x1096',
  configs: 1,
  stage: 'recording',
  hidden: false,
  model: 'XQ-DQ54',
  sat: new Date('2026-09-30T10:15:00Z'),
  ...over,
})

describe('digest', () => {
  it('names the device and how far the take got', () => {
    const { subject, text } = digest(found([report()], 1))
    expect(subject).toBe(
      'videoskillet: 1 recording failed, crashed or fell back',
    )
    expect(text).toContain('XQ-DQ54')
    expect(text).toContain('take lost  /cam/  XQ-DQ54')
    expect(text).toContain('210 frames, 40 held, queue 3')
    expect(text).toContain(
      '170 encoded, 168 chunks back, 22 MB to a file, coded 816x1088 in 1 config, canvas 822x1096',
    )
  })

  // How large the file had got is the first thing to know about a take that
  // killed its tab, and a gigabyte-scale one is not readable in megabytes.
  it('gives a take over a gigabyte its own unit', () => {
    const { text } = digest(found([report({ bytes: 1_957_000_000 })], 1))
    expect(text).toContain('1.96 GB')
  })

  // A take the browser was holding whole is a take whose size was also what it
  // cost the tab, which is the difference that matters in a crash report.
  it('says where a take was being kept', () => {
    expect(digest(found([report({ streamed: false })], 1)).text).toContain(
      '22 MB in memory',
    )
  })

  it('puts the error name in front of the message', () => {
    const { text } = digest(
      found(
        [report({ error: 'OperationError', message: 'Encoding error.' })],
        1,
      ),
    )
    expect(text).toContain('  OperationError: Encoding error.')
  })

  it('counts the reports it leaves out', () => {
    const { subject, text } = digest(found([report(), report()], 7))
    expect(subject).toBe(
      'videoskillet: 7 recordings failed, crashed or fell back',
    )
    expect(text).toContain('…and 5 more')
  })

  it('says how a live take read its frames, and what went wrong', () => {
    const { text } = digest(
      found(
        [
          report({
            kind: 'rescued',
            page: '/app/',
            readback: 'canvas',
            clock: 'audio',
            attached: 1,
            rendered: 62,
            placed: 0,
            readError: 'map: device lost',
            gpu: 'vendor=nvidia arch=ampere',
            engineFps: 12,
            throttled: true,
            renderErrors: 1,
            renderError: 'getCurrentTexture refused',
          }),
        ],
        1,
      ),
    )
    expect(text).toContain('take rescued  /app/')
    expect(text).toContain(
      '  read from the canvas, 1 engine attached, 62 rendered, 0 placed, audio clock',
    )
    expect(text).toContain('  readback: map: device lost')
    expect(text).toContain(
      '  engine at 12 fps when attached, dropping frames for a slow GPU, 1 render error',
    )
    expect(text).toContain('  render: getCurrentTexture refused')
    expect(text).toContain('  vendor=nvidia arch=ampere')
  })

  it('says what state the engine a take attached to was in', () => {
    const { text } = digest(
      found(
        [
          report({
            kind: 'rescued',
            engineFps: 0,
            engineFrame: 4,
            loop: 'destroyed',
            refreshes: 0,
            throttled: false,
            renderErrors: 0,
          }),
        ],
        1,
      ),
    )
    expect(text).toContain(
      '  engine at 0 fps and frame 4 when attached, engine destroyed and called 0 times since, not throttled, 0 render errors',
    )
  })

  it('names the setting a retried take fell back to', () => {
    const { text } = digest(
      found(
        [
          report({
            kind: 'retried',
            fallback: 'constant',
            message: 'Encoding error.',
            error: undefined,
          }),
        ],
        1,
      ),
    )
    expect(text).toContain('take retried')
    expect(text).toContain('  encoder fell back to the constant setting')
    expect(text).toContain('  Encoding error.')
  })

  it('says where the encoder failed and which setting a take started at', () => {
    const { text } = digest(
      found(
        [
          report({
            kind: 'retried',
            start: 'memory',
            fallback: 'baseline',
            failedFrames: 120,
            failedHeld: 40,
            failedChunks: 78,
          }),
        ],
        1,
      ),
    )
    expect(text).toContain(
      '  encoder started at the memory setting an earlier take saved at',
    )
    expect(text).toContain(
      '  encoder fell back to the baseline setting after 120 frames, 40 held, 78 chunks back',
    )
  })

  it('shows a failure message and a sparse report', () => {
    const { text } = digest(
      found(
        [
          {
            kind: 'failed',
            version: '2.6.0',
            browser: 'x',
            message: 'could not start',
            sat: new Date(0),
          },
        ],
        1,
      ),
    )
    expect(text).toContain('could not start')
    expect(text).toContain('model unknown')
  })
})

const error = (over = {}) => ({
  kind: 'build',
  fatal: true,
  message: 'The signal path failed to build: smoothstep low not less than high',
  stack: 'Error: build\n    at create (pipeline.ts:700)',
  page: '/cam/',
  seconds: 4,
  trace: '120|boot|\n340|gpuError|invalid pipeline',
  gpu: 'vendor=arm arch=valhall',
  version: '2.25.13',
  browser: 'Chrome/131',
  model: 'SM-A546U',
  memory: 8,
  sat: new Date('2026-12-06T17:05:50Z'),
  ...over,
})

describe('digest of errors', () => {
  it('counts errors beside recordings in the subject', () => {
    expect(digest(found([report()], 1), found([error()], 2)).subject).toBe(
      'videoskillet: 1 recording failed, crashed or fell back, 2 errors',
    )
    expect(digest(found([], 0), found([error()], 1)).subject).toBe(
      'videoskillet: 1 error',
    )
  })

  it('gives an error its message, stack and trace', () => {
    const { text } = digest(found([], 0), found([error()], 3))
    expect(text).toContain('error build (fatal)  /cam/  SM-A546U')
    expect(text).toContain('  The signal path failed to build')
    expect(text).toContain('  stack:\n    Error: build\n        at create')
    expect(text).toContain(
      '  trace:\n    120|boot|\n    340|gpuError|invalid pipeline',
    )
    expect(text).toContain('vendor=arm arch=valhall')
    expect(text).toContain('…and 2 more in the errorReports collection.')
  })
})

describe('worthMailing', () => {
  it('drops a device loss or hang the engine replaced', () => {
    expect(worthMailing(error({ kind: 'lost', fatal: false }))).toBe(false)
    expect(worthMailing(error({ kind: 'hung', fatal: false }))).toBe(false)
  })

  it('keeps fatal faults and other errors', () => {
    expect(worthMailing(error({ kind: 'lost', fatal: true }))).toBe(true)
    expect(worthMailing(error({ kind: 'script', fatal: false }))).toBe(true)
  })
})

const busyHour = rows => {
  const reads = []
  const query = (from, size) => ({
    where: () => query(from, size),
    orderBy: () => query(from, size),
    startAfter: doc => query(rows.indexOf(doc.row) + 1, size),
    limit: n => query(from, n),
    count: () => ({
      get: () => Promise.resolve({ data: () => ({ count: rows.length }) }),
    }),
    get: () => {
      const page = rows.slice(from, from + size)
      reads.push(page.length)
      return Promise.resolve({
        docs: page.map(row => ({ row, data: () => row })),
      })
    },
  })
  return { db: { collection: () => query(0, Infinity) }, reads }
}

const recovered = (n, sat = at('2026-12-06T17:05:50Z')) =>
  Array.from({ length: n }, () => error({ kind: 'lost', fatal: false, sat }))

describe('gather over a busy hour', () => {
  const end = new Date('2026-12-06T18:00:00Z')
  const sat = at('2026-12-06T17:05:50Z')

  it('mails a fatal report that comes after 550 recovered losses', async () => {
    const rows = recovered(600)
    rows[550] = error({ kind: 'lost', fatal: true, sat: rows[550].sat })
    const { db } = busyHour(rows)
    const errors = await gather(db, end, 'errorReports', worthMailing)
    expect(errors.total).toBe(1)
    expect(errors.reports[0].fatal).toBe(true)
    expect(digest(found([], 0), errors).subject).toBe('videoskillet: 1 error')
  })

  it('lists a fatal report ahead of 60 lesser ones before it', async () => {
    const rows = Array.from({ length: 61 }, (_, i) =>
      error({ kind: i === 60 ? 'build' : 'gpu', fatal: i === 60, sat }),
    )
    const { db } = busyHour(rows)
    const errors = await gather(db, end, 'errorReports', worthMailing)
    expect(errors.total).toBe(61)
    expect(errors.reports).toHaveLength(50)
    expect(errors.reports[0].kind).toBe('build')
  })

  it('counts every take in the hour and reads only the ones it shows', async () => {
    const { db, reads } = busyHour(recovered(600))
    const takes = await gather(db, end)
    expect(takes.total).toBe(600)
    expect(takes.reports).toHaveLength(50)
    expect(reads).toEqual([50])
    expect(digest(takes).text).toContain('…and 550 more')
  })

  it('says how much of the hour it read when the hour is past the ceiling', async () => {
    const rows = recovered(5200)
    rows[100] = error({ kind: 'script', fatal: false, sat: rows[100].sat })
    const { db } = busyHour(rows)
    const errors = await gather(db, end, 'errorReports', worthMailing)
    expect(errors).toMatchObject({ total: 1, scanned: 5000, inHour: 5200 })
    expect(digest(found([], 0), errors).text).toContain(
      "Only the first 5000 of the hour's 5200 reports in the errorReports collection were read",
    )
  })
})

// Against the emulator, under `pnpm test:rules`.
const EMULATOR = process.env.FIRESTORE_EMULATOR_HOST

describe.skipIf(EMULATOR === undefined)('gather', () => {
  const app = initializeApp({ projectId: 'ntscjs-rules-test' }, 'digest-test')
  const db = getFirestore(app)
  afterAll(() => deleteApp(app))

  it('takes the hour before the run, oldest first', async () => {
    const end = new Date('2026-09-30T11:00:00Z')
    const col = db.collection('takeReports')
    await Promise.all([
      col.add(report({ model: 'early', sat: at('2026-09-30T09:59:59Z') })),
      col.add(report({ model: 'second', sat: at('2026-09-30T10:30:00Z') })),
      col.add(report({ model: 'first', sat: at('2026-09-30T10:00:00Z') })),
      col.add(report({ model: 'late', sat: at('2026-09-30T11:00:00Z') })),
    ])
    const { reports, total } = await gather(db, end)
    expect(total).toBe(2)
    expect(reports.map(r => r.model)).toEqual(['first', 'second'])
    expect(reports[0].sat).toBeInstanceOf(Date)
  })

  it('reads another collection when asked', async () => {
    const end = new Date('2026-09-30T13:00:00Z')
    await db
      .collection('errorReports')
      .add({ kind: 'script', sat: at('2026-09-30T12:30:00Z') })
    const { reports, total } = await gather(db, end, 'errorReports')
    expect(total).toBe(1)
    expect(reports[0].kind).toBe('script')
  })
})
