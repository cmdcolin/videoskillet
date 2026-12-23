// Works a song's score out from its sound: the tempo, the second its first bar
// starts, and the sixteenths its kick, backbeat and hats play. The engine's
// live detector hears a sound as it arrives and misses kicks under a held
// bassline. A whole file can be read ahead, so the clearest kicks in the song
// become a template that finds the rest.

import { BAR } from './songscore'

import type { SongScore } from './songscore'

// The rate the ear listens at. It carries the hats and halves the work.
export const EAR_RATE = 22050

// One envelope sample is about 5 ms, in whole samples of the sound.
const HOP = 110
const FPS = EAR_RATE / HOP

const SLOWEST = 78
const FASTEST = 176
// The tempo most dance music sits near, which settles a tie between a tempo
// and its half or double.
const LIKELY_BPM = 126
const OCTAVES_WIDE = 0.55

// The kick's band holds nothing above 200 Hz, so kicks are matched on every
// fourth sample of it.
const THIN = 4
const KICK_RATE = EAR_RATE / THIN
const KICK_SECONDS = 0.09
const KICK_LEAD = 0.005
const KICK_MATCH = 0.55
// The share of the song's kicks that have to fall on the grid for the score to
// be believed. Kicks at random would put about a third of themselves there.
const STEADY = 0.7
const STEADY_BASS = 0.5
const TOGETHER = 0.005
const ON_GRID_SECONDS = 0.02
const BEATS = [0, 4, 8, 12]

// A biquad run in place. `pass` picks the RBJ low-pass or high-pass.
const biquad = (
  x: Float32Array,
  pass: 'low' | 'high',
  hz: number,
  q: number,
) => {
  const w = (2 * Math.PI * hz) / EAR_RATE
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  const edge = pass === 'low' ? 1 - cos : 1 + cos
  const b0 = edge / 2 / a0
  const b1 = (pass === 'low' ? edge : -edge) / a0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!
    const y = b0 * (v + x2) + b1 * x1 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = v
    y2 = y1
    y1 = y
    x[i] = y
  }
  return x
}

const band = (x: Float32Array, lo: number, hi: number | null) => {
  const out = biquad(biquad(x.slice(), 'high', lo, 0.54), 'high', lo, 1.31)
  return hi === null
    ? out
    : biquad(biquad(out, 'low', hi, 0.54), 'low', hi, 1.31)
}

const loudness = (x: Float32Array) => {
  const out = new Float32Array(Math.floor(x.length / HOP))
  for (let i = 0; i < out.length; i++) {
    let sum = 0
    for (let k = i * HOP; k < (i + 1) * HOP; k++) sum += x[k]! * x[k]!
    out[i] = Math.sqrt(sum / HOP)
  }
  return out
}

const sorted = (x: ArrayLike<number>) => Float64Array.from(x).toSorted()
const quantile = (x: ArrayLike<number>, q: number) =>
  x.length === 0 ? 0 : sorted(x)[Math.floor(q * (x.length - 1))]!

// How sharply a band gets louder at each envelope sample: its level over the
// next 15 ms against the 25 ms before.
const attacks = (level: Float32Array) => {
  const floor = quantile(level, 0.95) * 0.03 + 1e-7
  const log = level.map(v => Math.log(v + floor))
  const out = new Float32Array(level.length)
  for (let i = 5; i < log.length - 3; i++) {
    const after = Math.max(log[i]!, log[i + 1]!, log[i + 2]!)
    let before = 0
    for (let k = 1; k <= 5; k++) before += log[i - k]!
    out[i] = Math.max(0, after - before / 5)
  }
  return out
}

// The strength of a pulse of `hz` in an envelope.
const pulse = (x: Float32Array, hz: number) => {
  const w = (2 * Math.PI * hz) / FPS
  const cr = Math.cos(w)
  const ci = Math.sin(w)
  let r = 1
  let i = 0
  let re = 0
  let im = 0
  for (let k = 0; k < x.length; k++) {
    re += x[k]! * r
    im += x[k]! * i
    const next = r * cr - i * ci
    i = r * ci + i * cr
    r = next
  }
  return Math.hypot(re, im)
}

const autocorrelation = (x: Float32Array, lags: number) => {
  const mean = x.reduce((a, b) => a + b, 0) / x.length
  return Float64Array.from({ length: lags }, (_, lag) => {
    let sum = 0
    for (let i = lag; i < x.length; i++)
      sum += (x[i]! - mean) * (x[i - lag]! - mean)
    return sum / (x.length - lag)
  })
}

const beat = (bpm: number) => (60 / bpm) * FPS

// The song's tempo to about a thousandth of a beat a minute. The sound's own
// repeats at one, two and four beats pick it to the nearest beat or so, and
// the strength of the pulse over the whole song, on the beat and on its
// quarters, picks the rest.
const tempoOf = (rhythm: Float32Array) => {
  const ac = autocorrelation(rhythm, Math.ceil(beat(SLOWEST) * 4) + 2)
  const at = (lag: number) => {
    const i = Math.floor(lag)
    return ac[i]! + (ac[i + 1]! - ac[i]!) * (lag - i)
  }
  let best = -Infinity
  let coarse = LIKELY_BPM
  for (let bpm = SLOWEST; bpm <= FASTEST; bpm += 0.25) {
    const lag = beat(bpm)
    const octaves = Math.log2(bpm / LIKELY_BPM) / OCTAVES_WIDE
    const score =
      (at(lag) + at(lag * 2) + at(lag * 4)) * Math.exp(-0.5 * octaves * octaves)
    if (score > best) {
      best = score
      coarse = bpm
    }
  }
  const strength = (bpm: number) =>
    pulse(rhythm, bpm / 60) + pulse(rhythm, bpm / 15)
  let fine = coarse
  for (const [reach, by] of [
    [1.2, 0.04],
    [0.04, 0.004],
    [0.004, 0.0005],
  ] as const) {
    let top = -Infinity
    const middle = fine
    for (let bpm = middle - reach; bpm <= middle + reach; bpm += by) {
      const s = strength(bpm)
      if (s > top) {
        top = s
        fine = bpm
      }
    }
  }
  return fine
}

const peakNear = (x: Float32Array, at: number, reach: number) => {
  let top = 0
  const from = Math.max(0, Math.round(at - reach))
  const to = Math.min(x.length - 1, Math.round(at + reach))
  for (let i = from; i <= to; i++) top = Math.max(top, x[i]!)
  return top
}

const meanOf = (x: ArrayLike<number>, from: number, to: number) => {
  const a = Math.max(0, Math.round(from))
  const b = Math.min(x.length, Math.round(to))
  let sum = 0
  for (let i = a; i < b; i++) sum += x[i]!
  return b > a ? sum / (b - a) : 0
}

const unit = (x: Float32Array) => {
  const size = Math.sqrt(x.reduce((a, v) => a + v * v, 0)) + 1e-9
  return x.map(v => v / size)
}

// Where the low band's attacks land most in a beat, in envelope samples.
const phaseOf = (hits: Float32Array, length: number) => {
  let phase = 0
  let most = -1
  for (let p = 0; p < length; p += 0.5) {
    let sum = 0
    for (let at = p; at < hits.length - 1; at += length)
      sum += hits[Math.round(at)]!
    if (sum > most) {
      most = sum
      phase = p
    }
  }
  return phase
}

const KICK_WIDTH = Math.round(KICK_SECONDS * KICK_RATE)
const KICK_SLACK = Math.round(0.012 * KICK_RATE)

// How well the low band from `at` on matches the kick, whatever its loudness,
// and how loud the kick in it is.
const matchAt = (low: Float32Array, at: number, kick: Float32Array) => {
  let dot = 0
  let power = 0
  if (at >= 0 && at + KICK_WIDTH < low.length)
    for (let i = 0; i < KICK_WIDTH; i++) {
      const v = low[at + i]!
      dot += v * kick[i]!
      power += v * v
    }
  return { match: dot / (Math.sqrt(power) + 1e-9), size: dot }
}

const bestMatch = (low: Float32Array, near: number, kick: Float32Array) => {
  let best = { match: 0, size: 0, at: near }
  for (let at = near - KICK_SLACK; at <= near + KICK_SLACK; at += 2) {
    const { match, size } = matchAt(low, at, kick)
    if (match > best.match) best = { match, size, at }
  }
  return best
}

// The song's kick: the average of its sharpest beats. Each pass lines the
// beats up on the last pass's kick, so a few milliseconds of slack does not
// blur the attack.
const kickOf = (low: Float32Array, sharpest: readonly number[]) => {
  const piece = (at: number) => unit(low.slice(at, at + KICK_WIDTH))
  let kick = piece(sharpest[0]!)
  for (let pass = 0; pass < 4; pass++) {
    const sum = new Float32Array(KICK_WIDTH)
    for (const near of sharpest) {
      const { match, at } = bestMatch(low, near, kick)
      if (pass === 0 || match > KICK_MATCH)
        piece(at).forEach((v, i) => {
          sum[i]! += v
        })
    }
    kick = unit(sum)
  }
  return kick
}

// The share of the song's kicks that fall on the grid, with the kicks found
// anywhere in the sound, on the grid or off it.
const onGrid = (
  low: Float32Array,
  kick: Float32Array,
  least: { match: number; size: number },
  start: number,
  step: number,
) => {
  const every = 2
  const found = Array.from(
    { length: Math.floor((low.length - KICK_WIDTH) / every) },
    (_, i) => matchAt(low, i * every, kick),
  )
  const apart = Math.round((0.06 * KICK_RATE) / every)
  let kicks = 0
  let fits = 0
  found.forEach(({ match, size }, i) => {
    if (match < least.match || size < least.size) return
    for (let k = Math.max(0, i - apart); k <= i + apart; k++)
      if ((found[k]?.size ?? 0) > size) return
    kicks++
    const at = ((i * every) / KICK_RATE + KICK_LEAD - start) / step
    if (Math.abs(at - Math.round(at)) * step < ON_GRID_SECONDS) fits++
  })
  return kicks === 0 ? 0 : fits / kicks
}

// The kick's attack, in seconds from where the grid has it: the steepest rise
// in the sound averaged over the kicks, to the millisecond.
const attackOffset = (sound: Float32Array, kicks: readonly number[]) => {
  const ms = Math.round(EAR_RATE / 1000)
  const back = 45
  const ahead = 12
  const power = new Float64Array(back + ahead + 10)
  for (const at of kicks)
    for (let i = 0; i < power.length; i++) {
      const from = Math.round(at * EAR_RATE) + (i - back - 5) * ms
      for (let k = from; k < from + ms; k++) power[i]! += (sound[k] ?? 0) ** 2
    }
  let steepest = 0
  let offset = 0
  for (let i = 5; i < power.length - 5; i++) {
    const rise = meanOf(power, i, i + 5) / (meanOf(power, i - 5, i) + 1e-9)
    if (rise > steepest) {
      steepest = rise
      offset = ((i - back - 5) * ms) / EAR_RATE
    }
  }
  return offset
}

// Songs change on the first beat of a phrase, so the beat out of each sixteen
// on which the song changes most starts its four bars. `beats` holds what each
// beat sounds like.
const phraseStart = (beats: readonly (readonly number[])[]) => {
  const around = 16
  const change = new Float64Array(around)
  const mean = (from: number, k: number) => {
    let sum = 0
    for (let b = from; b < from + around; b++) sum += beats[b]![k]!
    return sum / around
  }
  for (let b = around; b + around <= beats.length; b++)
    change[b % around]! += beats[b]!.reduce(
      (sum, _, k) => sum + (mean(b, k) - mean(b - around, k)) ** 2,
      0,
    )
  return change.indexOf(Math.max(...change))
}

// Hears a mono sound at EAR_RATE. Null when its kicks keep no steady grid, as
// in speech, or in a song played loosely, and the detector is left to follow
// those.
export const hear = (sound: Float32Array): SongScore | null => {
  if (sound.length < EAR_RATE * 8) return null
  const lowBand = band(sound, 40, 180)
  const lowLevel = loudness(lowBand)
  const lowHit = attacks(lowLevel)
  const mid = loudness(band(sound, 1200, 5000))
  const midHit = attacks(mid)
  const high = loudness(band(sound, 7000, null))
  const highHit = attacks(high)
  if (quantile(lowHit, 0.99) < 0.1) return null

  const bpm = tempoOf(
    lowHit.map((v, i) => v + 0.5 * midHit[i]! + 0.25 * highHit[i]!),
  )
  const step = 15 / bpm
  const hops = step * FPS
  // An attack out of silence is sharp however soft it is, so each counts for as
  // much as the sound it brings in. A bass note between the kicks is as sharp
  // as they are and softer.
  const phase = phaseOf(
    lowHit.map((v, i) => v * peakNear(lowLevel, i + 2, 2)),
    hops * 4,
  )
  const steps = Math.floor((lowHit.length - phase) / hops)
  const all = Array.from({ length: steps }, (_, s) => s)
  const hopAt = (s: number) => phase + s * hops
  const attack = all.map(s => peakNear(lowHit, hopAt(s), 3))

  const low = Float32Array.from(
    { length: Math.floor(lowBand.length / THIN) },
    (_, i) => lowBand[i * THIN]!,
  )
  const lead = Math.round(KICK_LEAD * KICK_RATE)
  const near = (s: number) => Math.round((hopAt(s) * HOP) / THIN) - lead
  const beatSteps = all.filter(
    s => s % 4 === 0 && near(s) >= 0 && near(s) + KICK_WIDTH < low.length,
  )
  const template = kickOf(
    low,
    beatSteps
      .toSorted((a, b) => attack[b]! - attack[a]!)
      .slice(0, Math.max(8, Math.floor(beatSteps.length / 4)))
      .map(near),
  )
  const fits = all.map(s => bestMatch(low, near(s), template))
  const clear = beatSteps.filter(s => fits[s]!.match > KICK_MATCH)
  if (clear.length < 8) return null
  const usual = (of: (s: number) => number) => quantile(clear.map(of), 0.5)
  const usualMatch = usual(s => fits[s]!.match)
  const usualSize = usual(s => fits[s]!.size)
  const usualAttack = usual(s => attack[s]!)

  // Between the beats a kick has to look more like the song's kick, because
  // that is where a bassline plays.
  const struck = all.map(s => {
    const { match, size } = fits[s]!
    return s % 4 === 0
      ? match > Math.max(KICK_MATCH, usualMatch - 0.25) &&
          size > usualSize * 0.4
      : match > Math.max(KICK_MATCH, usualMatch - 0.12) &&
          size > usualSize * 0.6 &&
          attack[s]! > usualAttack * 0.5
  })

  // Kicks on the grid's own beat, before the bars are known.
  const first = phase / FPS
  const kicksAt = clear.filter(s => struck[s]).map(s => first + s * step)
  const start = first + attackOffset(sound, kicksAt)
  // How late the kick falls against the grid, in samples of the low band.
  const late = (s: number) => fits[s]!.at - near(s)
  const usualLate = usual(late)
  const steady = onGrid(
    low,
    template,
    { match: Math.max(KICK_MATCH, usualMatch - 0.12), size: usualSize * 0.6 },
    first + usualLate / KICK_RATE,
    step,
  )
  // A rolling bass can sound like the kick and pull the share down. A song
  // whose beats all strike at the same place against the grid is steady too.
  const together =
    clear.filter(s => Math.abs(late(s) - usualLate) <= TOGETHER * KICK_RATE)
      .length / clear.length
  if (steady < STEADY && !(steady > STEADY_BASS && together > 0.9)) return null

  // Each band's level against its loudest, over a beat, for finding the bars.
  const levels = [loudness(lowBand), mid, high].map(level => {
    const top = quantile(level, 0.95) + 1e-7
    return (s: number) => meanOf(level, hopAt(s), hopAt(s + 4)) / top
  })
  const lateBeats = phraseStart(
    all
      .filter(s => s % 4 === 0 && s + 4 <= steps)
      .map(s => [struck[s] ? 1 : 0, ...levels.map(level => level(s))]),
  )
  // The score starts on a phrase, so one that starts with a pickup starts
  // before the sound does.
  const pad = lateBeats === 0 ? 0 : (16 - lateBeats) * 4
  const total = Math.ceil((steps + pad) / BAR) * BAR
  const bars = total / BAR
  const at = (bar: number, n: number) => bar * BAR + n - pad
  const everyBar = Array.from({ length: bars }, (_, bar) => bar)

  // In a song with a kick on every beat, a low note that keeps falling at the
  // same place between the beats is the bassline.
  const full = everyBar.filter(bar => BEATS.every(n => struck[at(bar, n)]))
  if (full.length > bars * 0.3)
    for (let n = 0; n < BAR; n++)
      if (
        n % 4 !== 0 &&
        full.filter(bar => struck[at(bar, n)]).length > full.length * 0.2
      )
        for (const bar of everyBar) struck[at(bar, n)] = false

  // Over four bars, the second and fourth beats are louder in the middle band
  // than the first and third where a clap or a snare plays, whatever else plays
  // on every beat.
  const snap = all.map(s => meanOf(mid, hopAt(s), hopAt(s) + 10))
  const floor = quantile(snap, 0.9) * 0.25
  const backbeat = everyBar.flatMap(bar => {
    const four = everyBar.slice(bar - (bar % 4), bar - (bar % 4) + 4)
    const loud = (beats: readonly number[]) =>
      quantile(
        four.flatMap(b => beats.map(n => snap[at(b, n)] ?? 0)),
        0.5,
      )
    const claps = loud([4, 12])
    return claps > floor && claps > 1.2 * loud([0, 8])
      ? [4, 12].map(n => at(bar, n)).filter(s => (snap[s] ?? 0) > claps * 0.6)
      : []
  })
  const hatLevel = all.map(s => peakNear(high, hopAt(s) + 2, 3))
  const loudHat = quantile(hatLevel, 0.9) * 0.35
  const hat = all.filter(
    s => hatLevel[s]! > loudHat && peakNear(highHit, hopAt(s), 3) > 0.7,
  )
  // A bar with no clap takes its offbeat hats as the backbeat, as the lab's
  // own loops do.
  const claps = new Set(backbeat)
  const hats = new Set(hat)
  const answers = everyBar.flatMap(bar => {
    const own = [4, 12].map(n => at(bar, n)).filter(s => claps.has(s))
    return own.length > 0
      ? own
      : [2, 6, 10, 14].map(n => at(bar, n)).filter(s => hats.has(s))
  })
  const placed = (list: readonly number[]) => list.map(s => s + pad)
  return {
    bpm: Math.round(bpm * 1000) / 1000,
    start: Math.round((start - pad * step) * 10000) / 10000,
    steps: total,
    kick: placed(all.filter(s => struck[s])),
    backbeat: placed(answers),
    hat: placed(hat),
  }
}
