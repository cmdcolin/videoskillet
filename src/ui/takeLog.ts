import { version } from '../version'
import { putTakeReport } from './cloud'
import { readRecord, readStored, removeStored, writeJSON } from './storage'

// A recording in progress keeps a note of how far it has got, and the next
// page load reports a note it finds to the `takeReports` collection, which
// functions/ emails out hourly. A take that fails, or that the engine sends no
// frames, is reported as it happens. A crashed tab runs no code, so a note left
// behind is the only trace of a take that killed it. /privacy/ says what a
// report carries.
const KEY = 'videoskillet_take'

// The longest each string field may be, which firestore.rules enforces.
const STRINGS: Record<string, number> = {
  page: 64,
  codec: 32,
  hardware: 8,
  stage: 16,
  message: 100,
  error: 32,
  coded: 16,
  canvas: 16,
  model: 64,
  readback: 8,
  clock: 8,
  readError: 100,
  gpu: 100,
  renderError: 100,
  fallback: 16,
  start: 16,
  loop: 16,
}
// The flags, which are reported the same way the numbers are.
const BOOLEANS = new Set(['hidden', 'streamed', 'throttled'])

const NUMBERS = new Set([
  'width',
  'height',
  'fps',
  'seconds',
  'frames',
  'held',
  'deepest',
  'encoded',
  'chunks',
  'bytes',
  'configs',
  'memory',
  'attached',
  'rendered',
  'placed',
  'engineFps',
  'engineFrame',
  'refreshes',
  'renderErrors',
  'failedFrames',
  'failedHeld',
  'failedChunks',
])

// Only the fields the rule admits, at the types and lengths it admits. A note
// is read back from storage, where an older build may have left anything.
function fields(params: Record<string, unknown>) {
  const out: Record<string, string | number | boolean> = {}
  for (const [k, v] of Object.entries(params)) {
    if (k in STRINGS && typeof v === 'string') out[k] = v.slice(0, STRINGS[k])
    else if (NUMBERS.has(k) && typeof v === 'number' && Number.isFinite(v))
      out[k] = v
    else if (BOOLEANS.has(k) && typeof v === 'boolean') out[k] = v
  }
  return out
}

export interface TakeNote {
  page: string
  width: number
  height: number
  fps: number
  codec: string
  // Whether the platform offers a hardware encoder for this config. Chrome on
  // Android falls back to a far slower software encoder where it does not.
  hardware: 'yes' | 'no' | 'unknown'
  seconds: number
  frames: number
  held: number
  deepest: number
  encoded: number
  chunks: number
  // How large the file had got, in bytes.
  bytes: number
  // Whether the take was being written to a file as it encoded. One that was
  // not is one the browser was holding whole, so this is what says whether
  // `bytes` is also what the take was costing the tab.
  streamed: boolean
  // What the encoder coded and what the canvas measured last, as WxH. Either
  // differing from the take's size is a lead.
  coded: string
  canvas: string
  configs: number
  // How a live take's frames reach the recorder: copied off the GPU by the
  // engine, or read from the canvas, which a take falls back to when the
  // engine sends nothing.
  readback: 'engine' | 'canvas'
  // What a live take places its frames by.
  clock: 'audio' | 'wall'
  // Engines the take was attached to, the frames they rendered while it was,
  // and the frames that reached the recorder from them. A take whose engine
  // never attached, never rendered, or rendered without delivering stops at a
  // different one of these.
  attached: number
  rendered: number
  placed: number
  // The first reason a frame failed to come off the GPU.
  readError?: string
  // The rate the first engine presented at when the take attached to it,
  // whether its loop was dropping frames for a GPU that was behind, and the
  // renders that threw since, with the last one's message. These say why an
  // engine rendered nothing: a slow GPU, or a render that fails.
  engineFps?: number
  // The first engine's frame counter when the take attached. The last
  // engine's state, and the refreshes its loop was called for while the take
  // was attached.
  engineFrame?: number
  loop?: 'running' | 'stopped' | 'destroyed'
  refreshes?: number
  throttled?: boolean
  renderErrors?: number
  renderError?: string
  // The GPU adapter the engine runs on, as the console trace names it.
  gpu?: string
  // The setting a take started at, when an earlier take on this device fell
  // back to it.
  start?: string
  fallback?: string
  failedFrames?: number
  failedHeld?: number
  failedChunks?: number
  // The DOMException name of the encoder's error, which Chrome reports when
  // its message says nothing.
  error?: string
  stage: 'recording' | 'finishing'
  // Whether the page was hidden at any point. A phone may kill a hidden tab
  // to reclaim memory, which is not the take's doing.
  hidden: boolean
}

// A tab recording a take holds a lock named after the note's key, shared so
// that two tabs can each record one. The browser drops the lock when the tab
// closes or crashes, so a note found while some tab holds it belongs to a take
// still being recorded.
let release: (() => void) | null = null

const holdLock = () => {
  const nav: Partial<Navigator> = navigator
  if (release !== null || typeof nav.locks?.request !== 'function') return
  const held = new Promise<void>(r => {
    release = r
  })
  void nav.locks.request(KEY, { mode: 'shared' }, () => held).catch(() => {})
}

export const noteTake = (note: TakeNote) => {
  writeJSON(KEY, note)
  holdLock()
}

export const clearTake = () => {
  removeStored(KEY)
  release?.()
  release = null
}

// Whether any open tab is recording a take.
export async function takeLive(): Promise<boolean> {
  const nav: Partial<Navigator> = navigator
  if (typeof nav.locks?.query !== 'function') return false
  const { held = [] } = await nav.locks.query().catch(() => ({ held: [] }))
  return held.some(l => l.name === KEY)
}

interface HighEntropy {
  getHighEntropyValues: (hints: string[]) => Promise<{ model?: string }>
}

// The phone's model and memory, which Chrome gives a page that asks and other
// browsers do not.
export async function device(): Promise<Record<string, string | number>> {
  const nav: Navigator & {
    userAgentData?: HighEntropy
    deviceMemory?: number
  } = navigator
  const model = await nav.userAgentData
    ?.getHighEntropyValues(['model'])
    .then(v => v.model ?? '')
    .catch(() => '')
  return {
    ...(model === undefined || model === '' ? {} : { model }),
    ...(nav.deviceMemory === undefined ? {} : { memory: nav.deviceMemory }),
  }
}

function send(
  kind: 'lost' | 'failed' | 'rescued' | 'retried',
  params: Record<string, unknown>,
) {
  void device().then(d => {
    const report = fields({ ...params, ...d })
    void putTakeReport({
      kind,
      version,
      browser: navigator.userAgent.slice(0, 200),
      ...report,
    })
  })
}

let checking = false

// Reports a note a crashed page left, and clears it. A note another tab is
// still writing stays.
export function reportLostTake() {
  if (checking || readStored(KEY) === null) return
  checking = true
  void takeLive().then(live => {
    checking = false
    if (live || readStored(KEY) === null) return
    const note = readRecord<Partial<TakeNote>>(KEY, {})
    removeStored(KEY)
    send('lost', note)
  })
}

export function reportTakeFailed(message: string, note: TakeNote | null) {
  send('failed', { ...note, message })
}

// A live take the engine sent no frames, which went on by reading the canvas.
// The take is fine, so this is the only word of why the engine was not.
export function reportTakeRescued(note: TakeNote) {
  send('rescued', { ...note })
}

// A take whose encoder failed and then worked at a lesser setting.
// The take is fine, so this report is how we learn which setting it needed.
export function reportTakeRetried(note: TakeNote, message: string) {
  send('retried', { ...note, message })
}
