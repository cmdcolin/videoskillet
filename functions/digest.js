import { Timestamp } from 'firebase-admin/firestore'

const HOUR = 60 * 60 * 1000
const SHOWN = 50

const SCANNED = 500

// The reports in `collection` from the hour before `end`, oldest first, the
// first SHOWN of them, and how many there were in all. With `keep`, only the
// reports it accepts count, out of the first SCANNED of the hour.
export async function gather(
  db,
  end,
  collection = 'takeReports',
  keep = () => true,
) {
  const hour = db
    .collection(collection)
    .where('sat', '>=', Timestamp.fromMillis(end.getTime() - HOUR))
    .where('sat', '<', Timestamp.fromDate(end))
  const total = (await hour.count().get()).data().count
  if (total === 0) return { reports: [], total }
  const scanned = await hour.orderBy('sat').limit(SCANNED).get()
  const kept = scanned.docs
    .map(d => ({ ...d.data(), sat: d.data().sat.toDate() }))
    .filter(keep)
  return { reports: kept.slice(0, SHOWN), total: kept.length }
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

const rest = (shown, total, collection) =>
  total > shown
    ? [`…and ${total - shown} more in the ${collection} collection.`]
    : []

export function digest(reports, total, errors = [], errorTotal = 0) {
  const counts = [
    ...(total > 0
      ? [`${plural(total, 'recording')} failed, crashed or fell back`]
      : []),
    ...(errorTotal > 0 ? [plural(errorTotal, 'error')] : []),
  ]
  return {
    subject: `videoskillet: ${counts.join(', ')}`,
    text: [
      ...errors.map(errorBlock),
      ...rest(errors.length, errorTotal, 'errorReports'),
      ...reports.map(block),
      ...rest(reports.length, total, 'takeReports'),
    ].join('\n\n'),
  }
}
