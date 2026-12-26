import { Timestamp } from 'firebase-admin/firestore'

const HOUR = 60 * 60 * 1000
const SHOWN = 50

const PAGE = 500
const CEILING = 5000

const toReport = d => ({ ...d.data(), sat: d.data().sat.toDate() })

const scan = async (ordered, keep, after, scanned, kept) => {
  const page = await (after === undefined ? ordered : ordered.startAfter(after))
    .limit(PAGE)
    .get()
  const seen = scanned + page.docs.length
  const more = [...kept, ...page.docs.map(toReport).filter(keep)]
  return page.docs.length < PAGE || seen >= CEILING
    ? { kept: more, scanned: seen }
    : scan(ordered, keep, page.docs.at(-1), seen, more)
}

// The reports in `collection` from the hour before `end`, oldest first: the
// first SHOWN of them, how many there were in all, how many the hour held and
// how many of those were read. With `keep`, the whole hour is read a page at a
// time, up to CEILING reports, so that a report it accepts late in a busy hour
// still counts, and fatal ones come first, so one device repeating a lesser
// error cannot crowd them out of the email.
export async function gather(db, end, collection = 'takeReports', keep) {
  const hour = db
    .collection(collection)
    .where('sat', '>=', Timestamp.fromMillis(end.getTime() - HOUR))
    .where('sat', '<', Timestamp.fromDate(end))
  const inHour = (await hour.count().get()).data().count
  const ordered = hour.orderBy('sat')
  if (inHour === 0 || keep === undefined) {
    const shown =
      inHour === 0 ? [] : (await ordered.limit(SHOWN).get()).docs.map(toReport)
    return { reports: shown, total: inHour, scanned: inHour, inHour }
  } else {
    const { kept, scanned } = await scan(ordered, keep, undefined, 0, [])
    return {
      reports: [
        ...kept.filter(r => r.fatal === true),
        ...kept.filter(r => r.fatal !== true),
      ].slice(0, SHOWN),
      total: kept.length,
      scanned,
      inHour,
    }
  }
}

// A device loss or hang the engine replaced on its own is the app working as
// designed, most often a phone reclaiming the GPU from a hidden tab. It stays
// in the errorReports collection and stays out of the email.
export const worthMailing = r =>
  r.fatal === true || (r.kind !== 'lost' && r.kind !== 'hung')

// The email: one block per report, and a count of any past the ones it lists.
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// A file size at the precision worth reading. A take's own size is the first
// thing a crash report is read for, so it is spelled rather than left in bytes.
const size = n =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : `${Math.round(n / 1e6)} MB`

// `lost` is a take whose note outlived its tab, `failed` one the encoder
// declined, `rescued` a live take the engine sent no frames, which went on
// by reading the canvas, and `retried` one whose encoder failed and worked at
// a lesser setting; the model is only ever there on Chrome. Spelled out because
// `lost  unknown device` read as a lost GPU device, which is a different fault
// with its own page of documentation.
const head = r =>
  [r.sat.toISOString(), `take ${r.kind}`, r.page, r.model ?? 'model unknown']
    .filter(Boolean)
    .join('  ')

const block = r =>
  [
    head(r),
    `  ${r.width ?? '?'}x${r.height ?? '?'} @${r.fps ?? '?'}fps ${r.codec ?? ''}, hardware encoder ${r.hardware ?? '?'}`,
    `  ${r.seconds ?? '?'}s, ${r.frames ?? '?'} frames, ${r.held ?? '?'} held, queue ${r.deepest ?? '?'}, ${r.stage ?? '?'}${r.hidden === true ? ', page was hidden' : ''}`,
    ...(r.encoded === undefined
      ? []
      : [
          `  ${r.encoded} encoded, ${r.chunks ?? '?'} chunks back${r.bytes === undefined ? '' : `, ${size(r.bytes)} ${r.streamed === true ? 'to a file' : 'in memory'}`}, coded ${r.coded || '?'} in ${plural(r.configs ?? 0, 'config')}, canvas ${r.canvas || '?'}`,
        ]),
    ...(r.readback === undefined
      ? []
      : [
          `  read from the ${r.readback}, ${plural(r.attached ?? 0, 'engine')} attached, ${r.rendered ?? '?'} rendered, ${r.placed ?? '?'} placed, ${r.clock ?? '?'} clock`,
        ]),
    ...(r.readError === undefined ? [] : [`  readback: ${r.readError}`]),
    ...(r.engineFps === undefined
      ? []
      : [
          `  engine at ${r.engineFps} fps${r.engineFrame === undefined ? '' : ` and frame ${r.engineFrame}`} when attached, ${r.loop === undefined ? '' : `${r.loop === 'destroyed' ? 'engine destroyed' : `loop ${r.loop}`} and called ${plural(r.refreshes ?? 0, 'time')} since, `}${r.throttled === true ? 'dropping frames for a slow GPU' : 'not throttled'}, ${plural(r.renderErrors ?? 0, 'render error')}`,
        ]),
    ...(r.renderError === undefined ? [] : [`  render: ${r.renderError}`]),
    ...(r.start === undefined
      ? []
      : [
          `  encoder started at the ${r.start} setting an earlier take saved at`,
        ]),
    ...(r.fallback === undefined
      ? []
      : [
          `  encoder fell back to the ${r.fallback} setting${r.failedFrames === undefined ? '' : ` after ${r.failedFrames} frames, ${r.failedHeld ?? '?'} held, ${r.failedChunks ?? '?'} chunks back`}`,
        ]),
    ...(r.message === undefined
      ? []
      : [`  ${r.error === undefined ? '' : `${r.error}: `}${r.message}`]),
    ...(r.memory === undefined ? [] : [`  ${r.memory} GB memory`]),
    ...(r.gpu === undefined ? [] : [`  ${r.gpu}`]),
    `  ${r.browser} (v${r.version})`,
  ].join('\n')

// An error a visitor saw (src/ui/errorLog.ts), in the browser's own words,
// with the end of the session's trace under it.
const indent = text => text.split('\n').map(l => `    ${l}`)

const errorBlock = r =>
  [
    [
      r.sat.toISOString(),
      `error ${r.kind}${r.fatal === true ? ' (fatal)' : ''}`,
      r.page,
      r.model ?? 'model unknown',
    ]
      .filter(Boolean)
      .join('  '),
    `  ${r.message}`,
    ...(r.stack === undefined ? [] : ['  stack:', ...indent(r.stack)]),
    ...(r.trace === undefined || r.trace === ''
      ? []
      : ['  trace:', ...indent(r.trace)]),
    ...(r.seconds === undefined
      ? []
      : [`  ${r.seconds}s after the page loaded`]),
    ...(r.memory === undefined ? [] : [`  ${r.memory} GB memory`]),
    ...(r.gpu === undefined ? [] : [`  ${r.gpu}`]),
    `  ${r.browser} (v${r.version})`,
  ].join('\n')

const rest = ({ reports, total, scanned, inHour }, collection) => [
  ...(total > reports.length
    ? [`…and ${total - reports.length} more in the ${collection} collection.`]
    : []),
  ...(scanned < inHour
    ? [
        `Only the first ${scanned} of the hour's ${inHour} reports in the ${collection} collection were read, so the count above leaves out the rest.`,
      ]
    : []),
]

const NONE = { reports: [], total: 0, scanned: 0, inHour: 0 }

export function digest(takes, errors = NONE) {
  const counts = [
    ...(takes.total > 0
      ? [`${plural(takes.total, 'recording')} failed, crashed or fell back`]
      : []),
    ...(errors.total > 0 ? [plural(errors.total, 'error')] : []),
  ]
  return {
    subject: `videoskillet: ${counts.join(', ')}`,
    text: [
      ...errors.reports.map(errorBlock),
      ...rest(errors, 'errorReports'),
      ...takes.reports.map(block),
      ...rest(takes, 'takeReports'),
    ].join('\n\n'),
  }
}
