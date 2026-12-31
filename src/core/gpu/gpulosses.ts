import { sessionStore, userAgent } from './env'

// When the browser last took a GPU away from this site, and whether it did so
// while the shaders were compiling. Both outlive the page, because a browser
// goes by the site and a phone that loses its GPU to a compile loses it again
// on the next load.

const LOSSES_KEY = 'ntsc.gpuLosses'
const IN_TURN_KEY = 'ntsc.compileInTurn'

// Chrome allows a site one lost GPU process, and a second inside two minutes
// turns WebGPU off for the site until the first is two minutes old
// (Are3DAPIsBlockedAtTime in Chromium's gpu_data_manager_impl_private.cc). The
// browser's own reload lifts it at once. `location.reload()` does not, even
// from a click, because Chrome ignores a navigation the page began
// (ReadyToCommitNavigation in web_contents_impl.cc).
export const PAUSE_MS = 120_000

// Two tabs that lose the same GPU process each record it, and Chrome counts it
// once. A replacement device takes longer than this to build and lose.
const SAME_LOSS_MS = 250

const read = (key: string) => {
  try {
    return sessionStore()?.getItem(key) ?? null
  } catch {
    return null
  }
}

const write = (key: string, value: string) => {
  try {
    sessionStore()?.setItem(key, value)
  } catch {
    // Quota. The page then behaves as it would on a first loss.
  }
}

const recentLosses = (now: number) =>
  (read(LOSSES_KEY) ?? '')
    .split(',')
    .map(Number)
    .filter(at => at > now - PAUSE_MS && at <= now)

export const recordGpuLoss = (now = Date.now()) => {
  const recent = recentLosses(now)
  if (recent.every(at => now - at > SAME_LOSS_MS))
    write(LOSSES_KEY, [...recent, now].join(','))
}

// Whether Chrome is keeping WebGPU from this site. Only worth asking once
// requestAdapter has returned null.
export const gpuPaused = (now = Date.now()) =>
  userAgent().includes('Chrome/') && recentLosses(now).length > 1

// Whether to compile one shader at a time. Kept with the browser, so a browser
// update tries them all at once again.
export const compilesInTurn = () => read(IN_TURN_KEY) === userAgent()

export const compileInTurnNextTime = () => write(IN_TURN_KEY, userAgent())
