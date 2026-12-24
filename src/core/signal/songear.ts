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
// A song with a triplet feel repeats as strongly at four beats against three.
// When its kicks keep no grid at the likeliest tempo, the next ones are tried.
const TEMPOS_TRIED = 3
const TEMPOS_APART = 0.05

// Where a kick is told from a bass note: its attack above the bass, which is the
// same each time it plays. Below this band a loud bass hides the kick.
const KICK_LOW = 150
const KICK_HIGH = 2000
// The band ends under half this rate, so kicks are matched on every fourth
// sample of it.
const THIN = 4
const KICK_RATE = EAR_RATE / THIN
const KICK_SECONDS = 0.05
const KICK_LEAD = 0.005
const KICK_MATCH = 0.55
// The kick's low end, which is what a filtered kick keeps, and rings for longer.
const BODY_LOW = 40
const BODY_HIGH = 180
const BODY_SECONDS = 0.09
// The most of the kick's low end a snare has, in match and in size.
const SNARE_MATCH = 0.35
const SNARE_SIZE = 0.2
// The kicks that go into its average, which more would not change.
const MOST_AVERAGED = 150
// The share of the song's kicks that have to fall on the grid for the score to
// be believed. Kicks at random would put about a third of themselves there.
const STEADY = 0.7
const STEADY_BASS = 0.5
const TOGETHER = 0.005
const ON_GRID_SECONDS = 0.02
// How far from its even place a swung sixteenth is looked for, how well a kick
// there has to match, how many there have to be, and how closely and how often
// they have to agree.
const SWING_REACH = 0.06
const SWING_MATCH = 0.65
const SWING_LEAST = 0.01
const SWING_KICKS = 12
const SWING_TOGETHER = 0.006
const SWING_SHARE = 0.7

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

// The tempos a song may have, likeliest first. The sound's own repeats at one,
// two and four beats say how likely each is.
const likelyTempos = (rhythm: Float32Array) => {
  const ac = autocorrelation(rhythm, Math.ceil(beat(SLOWEST) * 4) + 2)
  const at = (lag: number) => {
    const i = Math.floor(lag)
    return ac[i]! + (ac[i + 1]! - ac[i]!) * (lag - i)
  }
  const scored: { bpm: number; score: number }[] = []
  for (let bpm = SLOWEST; bpm <= FASTEST; bpm += 0.25) {
    const lag = beat(bpm)
    const octaves = Math.log2(bpm / LIKELY_BPM) / OCTAVES_WIDE
    const score =
      (at(lag) + at(lag * 2) + at(lag * 4)) * Math.exp(-0.5 * octaves * octaves)
    scored.push({ bpm, score })
  }
  const likely: number[] = []
  for (const { bpm } of scored.toSorted((a, b) => b.score - a.score))
    if (likely.every(other => Math.abs(bpm / other - 1) > TEMPOS_APART))
      likely.push(bpm)
  return likely.slice(0, TEMPOS_TRIED)
}

// A tempo to about a thousandth of a beat a minute, by the strength of its pulse
// over the whole song, on the beat and on its quarters.
const fineTempo = (rhythm: Float32Array, coarse: number) => {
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

const peakAt = (x: Float32Array, at: number, reach: number) => {
  let top = Math.max(0, Math.round(at - reach))
  const to = Math.min(x.length - 1, Math.round(at + reach))
  for (let i = top; i <= to; i++) if (x[i]! > x[top]!) top = i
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

// Where the attacks land most in a beat, in envelope samples.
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
const BODY_WIDTH = Math.round(BODY_SECONDS * KICK_RATE)
const BODY_STRIDE = 2
const KICK_SLACK = Math.round(0.012 * KICK_RATE)

// A band to match kicks in, with its energy summed up to each sample, so that
// of any piece is one subtraction.
interface Track {
  samples: Float32Array
  energy: Float64Array
}

const thinned = (x: Float32Array): Track => {
  const samples = new Float32Array(Math.floor(x.length / THIN))
  const energy = new Float64Array(samples.length + 1)
  for (let i = 0; i < samples.length; i++) {
    const v = x[i * THIN]!
    samples[i] = v
    energy[i + 1] = energy[i]! + v * v
  }
  return { samples, energy }
}

const powerAt = ({ energy }: Track, at: number, width: number) =>
  Math.sqrt(energy[at + width]! - energy[at]!)

// How well the sound from `at` on matches the kick, whatever its loudness,
// and how loud the kick in it is.
const matchAt = (sound: Track, at: number, kick: Float32Array) => {
  const { samples } = sound
  if (at < 0 || at + kick.length >= samples.length) return { match: 0, size: 0 }
  let size = 0
  for (let i = 0; i < kick.length; i++) size += samples[at + i]! * kick[i]!
  return { match: size / (powerAt(sound, at, kick.length) + 1e-9), size }
}

const bestMatch = (
  sound: Track,
  near: number,
  kick: Float32Array,
  stride: number,
) => {
  let best = { match: 0, size: 0, at: near }
  for (let at = near - KICK_SLACK; at <= near + KICK_SLACK; at += stride) {
    const { match, size } = matchAt(sound, at, kick)
    if (match > best.match) best = { match, size, at }
  }
  return best
}

// The song's kick: the average of its sharpest beats. Each pass lines the
// beats up on the last pass's kick, so a few milliseconds of slack does not
// blur the attack.
const kickOf = (
  sound: Track,
  sharpest: readonly number[],
  width: number,
  stride: number,
) => {
  const piece = (at: number) => unit(sound.samples.slice(at, at + width))
  let kick = piece(sharpest[0]!)
  for (let pass = 0; pass < 4; pass++) {
    const sum = new Float32Array(width)
    for (const near of sharpest) {
      const { match, at } = bestMatch(sound, near, kick, stride)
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
// anywhere in the sound, on the grid or off it. `loudens` says whether to look
// for one near an envelope sample.
const onGrid = (
  sound: Track,
  kick: Float32Array,
  stride: number,
  loudens: (hop: number) => boolean,
  least: { match: number; size: number },
  start: number,
  step: number,
  swing: readonly number[],
) => {
  const { length } = sound.samples
  const last = length - kick.length
  const sizes = new Float32Array(length)
  const perHop = HOP / THIN
  for (let hop = 0; hop * perHop < last; hop++)
    if (loudens(hop))
      for (
        let i = Math.ceil(hop * perHop);
        i < Math.min(last, (hop + 1) * perHop);
        i += stride
      ) {
        // The kick in a piece is never louder than the piece.
        if (powerAt(sound, i, kick.length) < least.size) continue
        const { match, size } = matchAt(sound, i, kick)
        if (match >= least.match && size >= least.size) sizes[i] = size
      }
  const apart = Math.round(0.06 * KICK_RATE)
  let kicks = 0
  let fits = 0
  sizes.forEach((size, i) => {
    if (size === 0) return
    for (let k = Math.max(0, i - apart); k <= i + apart; k++)
      if ((sizes[k] ?? 0) > size) return
    kicks++
    const at = i / KICK_RATE + KICK_LEAD - start
    const n = Math.round(at / step)
    if (
      [n - 1, n, n + 1].some(
        s => Math.abs(at - s * step - swing[(s + 4) % 4]!) < ON_GRID_SECONDS,
      )
    )
      fits++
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

// The attacks of a band, each counted for as much as the sound it brings in: an
// attack out of silence is sharp however soft it is.
const strikesOf = (hits: Float32Array, level: Float32Array) =>
  hits.map((v, i) => v * peakNear(level, i + 2, 2))

// What the finder listens to for a kick, and how close a sixteenth has to come
// to the song's kick, in match and in size, to be one.
interface Listening {
  sound: Track
  hits: Float32Array
  strikes: Float32Array
  width: number
  // The samples from one place a kick is tried at to the next.
  stride: number
  // The least attack, against the kick's, at which a kick is looked for off the
  // grid. A held bass note matches the kick's low end without attacking, and it
  // counts against a song with no kick, so the bottom is looked at everywhere.
  seek: number
  onBeat: { off: number; size: number }
  // Between the beats a kick has to look more like the song's kick, because
  // that is where the bass and the other drums play.
  between: { off: number; size: number; attack: number }
}

// The kicks heard in one band: where the beat falls, in envelope samples, where
// the first sixteenth is, in seconds, which sixteenths have a kick, and whether
// the kicks keep to the grid. Null when there are none to speak of.
const kicksIn = (
  { sound, hits, strikes, width, stride, seek, onBeat, between }: Listening,
  step: number,
) => {
  const hops = step * FPS
  const phase = phaseOf(strikes, hops * 4)
  const all = Array.from(
    { length: Math.floor((hits.length - phase) / hops) },
    (_, s) => s,
  )
  let swing: readonly number[] = [0, 0, 0, 0]
  const hopAt = (s: number) => phase + s * hops + swing[s % 4]! * FPS
  const lead = Math.round(KICK_LEAD * KICK_RATE)
  const sampleAt = (hop: number) => Math.round((hop * HOP) / THIN) - lead
  const near = (s: number) => sampleAt(hopAt(s))
  const beatSteps = all.filter(
    s => s % 4 === 0 && near(s) >= 0 && near(s) + width < sound.samples.length,
  )
  if (beatSteps.length < 8) return null
  const template = kickOf(
    sound,
    beatSteps
      .map(s => ({ s, attack: peakNear(hits, hopAt(s), 3) }))
      .toSorted((a, b) => b.attack - a.attack)
      .slice(0, Math.max(8, Math.floor(beatSteps.length / 4)))
      .map(({ s }) => near(s)),
    width,
    stride,
  )
  const fitOf = (s: number) => bestMatch(sound, near(s), template, stride)
  const attackOf = (s: number) => peakNear(hits, hopAt(s), 3)
  const beats = beatSteps
    .map(s => ({ s, ...fitOf(s) }))
    .filter(b => b.match > KICK_MATCH)
  if (beats.length < 8) return null
  const clear = beats.map(b => b.s)
  const usualMatch = quantile(
    beats.map(b => b.match),
    0.5,
  )
  const usualSize = quantile(
    beats.map(b => b.size),
    0.5,
  )
  const usualAttack = quantile(clear.map(attackOf), 0.5)
  const usualLate = quantile(
    beats.map(b => b.at - near(b.s)),
    0.5,
  )

  // A swung song plays some of its sixteenths off their even places, by the
  // same amount each time. Each of the beat's four is timed on its own: a
  // shuffle moves the second and fourth one way, and a triplet moves them
  // toward each other.
  const swingAt = (quarter: number) => {
    const reach = Math.min(SWING_REACH, step * 0.4) * FPS
    const lates = all
      .filter(s => s % 4 === quarter)
      .flatMap(s => {
        const hop = peakAt(hits, hopAt(s), reach)
        if (hits[hop]! < usualAttack * between.attack) return []
        const { match, size, at } = bestMatch(
          sound,
          sampleAt(hop),
          template,
          stride,
        )
        return match > Math.max(SWING_MATCH, usualMatch - between.off) &&
          size > usualSize * between.size
          ? [(at - near(s) - usualLate) / KICK_RATE]
          : []
      })
    if (lates.length < SWING_KICKS) return null
    const late = quantile(lates, 0.5)
    const together = lates.filter(l => Math.abs(l - late) < SWING_TOGETHER)
    return together.length > lates.length * SWING_SHARE &&
      Math.abs(late) > SWING_LEAST
      ? late
      : 0
  }
  const [second, third, fourth] = [1, 2, 3].map(swingAt)
  // The second and fourth swing together, so one with few kicks goes by the
  // other.
  swing = [
    0,
    second ?? Math.max(0, fourth ?? 0),
    third ?? 0,
    fourth ?? Math.max(0, second ?? 0),
  ]

  const attack = all.map(attackOf)
  const fits = all.map(fitOf)
  const struck = all.map(s => {
    const { match, size } = fits[s]!
    const rule = s % 4 === 0 ? onBeat : between
    return (
      match > Math.max(KICK_MATCH, usualMatch - rule.off) &&
      size > usualSize * rule.size &&
      (s % 4 === 0 || attack[s]! > usualAttack * between.attack)
    )
  })

  const first = phase / FPS
  // How late the kick falls against the grid, in samples.
  const late = (s: number) => fits[s]!.at - near(s)
  const keepsTime = () => {
    const steady = onGrid(
      sound,
      template,
      stride,
      hop => peakNear(hits, hop, 4) >= usualAttack * seek,
      { match: Math.max(KICK_MATCH, usualMatch - 0.12), size: usualSize * 0.6 },
      first + usualLate / KICK_RATE,
      step,
      swing,
    )
    // A rolling bass can sound like the kick and pull the share down. A song
    // whose beats all strike at the same place against the grid is steady too.
    const together =
      clear.filter(s => Math.abs(late(s) - usualLate) <= TOGETHER * KICK_RATE)
        .length / clear.length
    return steady >= STEADY || (steady > STEADY_BASS && together > 0.9)
  }
  const at = fits.map(f => f.at)
  // The kicks that fall where the grid has them, to a few milliseconds. The grid
  // of one song meets another's kicks by chance, early and late.
  const firm = () =>
    all.filter(
      s => struck[s] && Math.abs(late(s) - usualLate) <= TOGETHER * KICK_RATE,
    )
  const loud = (s: number) => fits[s]!.size > usualSize * 0.9
  return {
    firm,
    loud,
    first,
    swing,
    hopAt,
    struck,
    clear,
    beatSteps,
    near,
    at,
    keepsTime,
  }
}
type Kicks = NonNullable<ReturnType<typeof kicksIn>>

// How every beat matches the low end of the beats in `known`, in match and in
// size against theirs.
const bodiesLike = (
  low: Track,
  { beatSteps, near, at }: Kicks,
  known: readonly number[],
) => {
  const every = Math.ceil(known.length / MOST_AVERAGED)
  const body = kickOf(
    low,
    known.filter((_, i) => i % every === 0).map(s => at[s]!),
    BODY_WIDTH,
    BODY_STRIDE,
  )
  const bodies = beatSteps.map(s => bestMatch(low, near(s), body, BODY_STRIDE))
  const among = new Set(known)
  const theirs = bodies.filter((_, i) => among.has(beatSteps[i]!))
  const usual = (of: (fit: { match: number; size: number }) => number) =>
    quantile(theirs.map(of), 0.5)
  const usualMatch = usual(b => b.match)
  const usualSize = usual(b => b.size)
  return bodies.map(({ match, size }, i) => ({
    s: beatSteps[i]!,
    match,
    size: size / usualSize,
    usualMatch,
  }))
}

// Above the bass a snare can match the kick, and is as loud there, but it has
// next to none of the kick's low end. Half the beats may be snares, so the low
// end is learned from the half that strike hardest at the bottom.
const dropSnares = (low: Track, below: Float32Array, kicks: Kicks) => {
  const { struck, beatSteps, hopAt, loud } = kicks
  const hit = beatSteps.filter(s => struck[s])
  const strike = new Map(hit.map(s => [s, peakNear(below, hopAt(s), 3)]))
  const middling = quantile([...strike.values()], 0.5)
  const known = hit.filter(s => strike.get(s)! >= middling)
  for (const { s, match, size } of bodiesLike(low, kicks, known))
    if (match < SNARE_MATCH && size < SNARE_SIZE && loud(s)) struck[s] = false
}

// A song that sweeps a filter over its drums takes the kick's attack away and
// leaves its low end, so a beat with no kick is matched against that too. The
// bass plays there as well, and a bass note rings unlike the kick.
const addFiltered = (low: Track, kicks: Kicks) => {
  const { struck, beatSteps } = kicks
  const known = beatSteps.filter(s => struck[s])
  for (const { s, match, size, usualMatch } of bodiesLike(low, kicks, known))
    if (match > Math.max(KICK_MATCH, usualMatch - 0.25) && size > 0.5)
      struck[s] = true
}

const mean = (x: readonly number[]) => meanOf(x, 0, x.length)

// How well a set of kicks agrees with the sound: the correlation, over the
// sixteenths, of a kick being there with the sound attacking as a kick does.
const agreementOf = (kickLike: Float32Array, kicks: Kicks) => {
  const { hopAt, struck } = kicks
  const like = struck.map((_, s) => Math.sqrt(peakNear(kickLike, hopAt(s), 3)))
  const usual = mean(like)
  const spread = Math.sqrt(mean(like.map(v => (v - usual) ** 2))) + 1e-9
  const share = mean(struck.map(k => (k ? 1 : 0)))
  const apart =
    mean(like.filter((_, s) => struck[s])) -
    mean(like.filter((_, s) => !struck[s]))
  return (apart / spread) * Math.sqrt(share * (1 - share))
}

// Hears a sound with one tempo from end to end. `firm` has the kicks that keep
// closest to it.
const hearOne = (
  sound: Float32Array,
  tempos = TEMPOS_TRIED,
): { score: SongScore; firm: number[] } | null => {
  if (sound.length < EAR_RATE * 8) return null
  const lowBand = band(sound, BODY_LOW, BODY_HIGH)
  const low = loudness(lowBand)
  const lowHit = attacks(low)
  const mid = loudness(band(sound, 1200, 5000))
  const midHit = attacks(mid)
  const high = loudness(band(sound, 7000, null))
  const highHit = attacks(high)
  if (quantile(lowHit, 0.99) < 0.1) return null

  // Above the bass, a snare can pass for the kick. At the bottom, a bass note
  // can. A kick attacks at both ends, so the song is heard both ways, and the
  // kicks that fall where it does so are kept.
  const kickBand = band(sound, KICK_LOW, KICK_HIGH)
  const kickLevel = loudness(kickBand)
  const kickHit = attacks(kickLevel)
  const above = strikesOf(kickHit, kickLevel)
  const below = strikesOf(lowHit, low)
  const kickLike = above.map((v, i) => Math.sqrt(v * peakNear(below, i, 3)))
  const thinLow = thinned(lowBand)
  const kickBandThin = thinned(kickBand)
  const kicksAt = (step: number) => {
    const overBass = kicksIn(
      {
        sound: kickBandThin,
        hits: kickHit,
        strikes: above,
        width: KICK_WIDTH,
        stride: 1,
        seek: 0.2,
        onBeat: { off: 0.3, size: 0.25 },
        between: { off: 0.25, size: 0.35, attack: 0.4 },
      },
      step,
    )
    if (overBass !== null) {
      dropSnares(thinLow, below, overBass)
      addFiltered(thinLow, overBass)
    }
    const atBottom = kicksIn(
      {
        sound: thinLow,
        hits: lowHit,
        strikes: below,
        width: BODY_WIDTH,
        stride: BODY_STRIDE,
        seek: 0,
        onBeat: { off: 0.25, size: 0.4 },
        between: { off: 0.12, size: 0.6, attack: 0.5 },
      },
      step,
    )
    return [overBass, atBottom]
      .filter(k => k !== null)
      .map(k => ({ k, agrees: agreementOf(kickLike, k) }))
      .toSorted((a, b) => b.agrees - a.agrees)
      .find(({ k }) => k.keepsTime())?.k
  }
  const rhythm = lowHit.map((v, i) => v + 0.5 * midHit[i]! + 0.25 * highHit[i]!)
  let bpm = 0
  let kicks: Kicks | undefined
  for (const coarse of likelyTempos(rhythm).slice(0, tempos)) {
    bpm = fineTempo(rhythm, coarse)
    kicks = kicksAt(15 / bpm)
    if (kicks !== undefined) break
  }
  if (kicks === undefined) return null
  const step = 15 / bpm
  const { first, swing, hopAt, struck, clear } = kicks
  const steps = struck.length
  const all = struck.map((_, s) => s)
  // Timed on the kicks of the grid's own beat, before the bars are known.
  const start =
    first +
    attackOffset(
      kickBand,
      clear.filter(s => struck[s]).map(s => first + s * step),
    )

  // Each band's level against its loudest, over a beat, for finding the bars.
  const levels = [low, mid, high].map(level => {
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
  const score = {
    bpm: Math.round(bpm * 1000) / 1000,
    start: Math.round((start - pad * step) * 10000) / 10000,
    steps: total,
    ...(swing.some(late => late !== 0) && {
      swing: swing.map(late => Math.round(late * 10000) / 10000),
    }),
    kick: placed(all.filter(s => struck[s])),
    backbeat: placed(answers),
    hat: placed(hat),
  }
  return { score, firm: placed(kicks.firm()) }
}

// Four bars, over which the kicks of a score are counted.
const AROUND = BAR * 4
const THINNER = 0.5
// The shortest stretch that is listened to again: enough bars to find a tempo.
const STRETCH_SECONDS = 14
// The shortest that is heard again in halves. A song in a mix plays for half a
// minute or more.
const HALVED_SECONDS = 60
// How much of a song is heard again in all, so that a long one with no steady
// beat in it does not keep the picture waiting.
const AGAIN_SECONDS = 480
// How much of the song's usual share of kicks a stretch needs to have a beat of
// its own.
const BUSY = 0.3
// How far a part's tempo is from the song's, as a share of it, when the part
// keeps a beat of its own. A bassline in a break can sound like a kick. It keeps
// the song's tempo, or a simple ratio of it.
const APART = 0.005
const RATIOS = [1 / 2, 2 / 3, 3 / 4, 1, 4 / 3, 3 / 2, 2]
const sameTempo = (a: number, b: number) =>
  RATIOS.some(ratio => Math.abs(a / b / ratio - 1) < APART)

type Heard = NonNullable<ReturnType<typeof hearOne>>

// How many kicks a second the song usually has, and the stretches with few of
// them, in seconds: its breaks, and any part that keeps another beat.
const countKicks = ({ score: { bpm, start = 0, steps }, firm }: Heard) => {
  const counted = new Int32Array(steps + 1)
  for (const s of firm) counted[s + 1] = 1
  counted.forEach((v, s) => {
    counted[s] = v + (counted[s - 1] ?? 0)
  })
  const near = (s: number) =>
    counted[Math.min(steps, s + AROUND / 2)]! -
    counted[Math.max(0, s - AROUND / 2)]!
  const usual = quantile(firm.map(near), 0.5)
  const step = 15 / bpm
  const quiet: { from: number; to: number }[] = []
  let from: number | null = null
  for (let s = 0; s <= steps; s++)
    if (s < steps && near(s) < usual * THINNER) from ??= s
    else if (from !== null) {
      // The sound can run on for part of a sixteenth after the last one.
      const end = s === steps ? s + 1 : s
      quiet.push({ from: start + from * step, to: start + end * step })
      from = null
    }
  return { usual: usual / (AROUND * step), quiet }
}

type Part = NonNullable<SongScore['stretches']>[number]

// A score without what it plays inside the parts that have their own.
const outside = (score: SongScore, parts: readonly Part[]): SongScore => {
  const { bpm, start = 0, swing } = score
  const kept = (steps: readonly number[] = []) =>
    steps.filter(s => {
      const at = start + (s * 15) / bpm + (swing?.[s % 4] ?? 0)
      return !parts.some(({ from, to }) => at >= from && at < to)
    })
  return {
    ...score,
    kick: kept(score.kick),
    backbeat: kept(score.backbeat),
    hat: kept(score.hat),
  }
}

// The parts of a song's quiet stretches that keep a beat of their own, shortest
// first, so one inside another comes before it. A stretch with no beat from end
// to end may hold two, so its halves are heard too. The longest are heard first,
// for as long as `AGAIN_SECONDS` lasts.
const partsOf = (sound: Float32Array, { score, firm }: Heard): Part[] => {
  const { usual, quiet } = countKicks({ score, firm })
  const parts: Part[] = []
  const waiting = quiet.map(q => ({ ...q, song: score }))
  let left = AGAIN_SECONDS
  while (waiting.length > 0) {
    waiting.sort((a, b) => b.to - b.from - (a.to - a.from))
    const { from, to, song } = waiting.shift()!
    const seconds = to - from
    if (seconds < STRETCH_SECONDS) break
    const first = Math.max(0, Math.round(from * EAR_RATE))
    // With more tempos to try, a bassline in a short break can keep one of them.
    const own =
      seconds > left
        ? null
        : hearOne(
            sound.slice(first, Math.round(to * EAR_RATE)),
            seconds < HALVED_SECONDS ? 1 : TEMPOS_TRIED,
          )
    if (seconds <= left) left -= seconds
    const same = own !== null && sameTempo(own.score.bpm, song.bpm)
    const few = own === null || own.score.kick.length < BUSY * usual * seconds
    if (own === null || (few && !same)) {
      const middle = from + seconds / 2
      if (seconds >= HALVED_SECONDS)
        waiting.push({ from, to: middle, song }, { from: middle, to, song })
    } else {
      const start = (own.score.start ?? 0) + first / EAR_RATE
      const part = { ...own.score, start }
      for (const q of countKicks({ ...own, score: part }).quiet)
        waiting.push({
          from: Math.max(from, q.from),
          to: Math.min(to, q.to),
          song: part,
        })
      if (!same) parts.push({ from, to, score: part })
    }
  }
  return parts
    .toSorted((a, b) => a.to - a.from - (b.to - b.from))
    .map((part, i, all) => ({
      ...part,
      score: outside(part.score, all.slice(0, i)),
    }))
}

// Hears a mono sound at EAR_RATE. Null when its kicks keep no steady grid, as
// in speech, or in a song played loosely, and the detector is left to follow
// those. One tempo cannot fit a song that changes it, so the parts the score has
// few kicks in are heard again on their own.
export const hear = (sound: Float32Array): SongScore | null => {
  const heard = hearOne(sound)
  if (heard === null) return null
  const stretches = partsOf(sound, heard)
  return stretches.length === 0
    ? heard.score
    : { ...outside(heard.score, stretches), stretches }
}
