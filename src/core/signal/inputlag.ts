// How long after the room hears a sound a captured one reaches the page.
//
// No browser says. Firefox on Linux hands over the machine's own output 40 to
// 230 ms after the speakers play it, and the delay is new each time an input is
// picked and grows over the first ten seconds or so. Chrome takes about 40 ms.
// So the page plays a faint sweep, too high and too quiet to notice under music,
// and times it coming back in. A microphone hears the speakers too, if they are
// up. An input that never hears the sweep, such as another tab's sound, is taken
// to be as late as Chrome's.

// The sweep, in Hz and seconds. Little music reaches this high, and speakers and
// loopbacks pass it.
const LOW = 15000
const HIGH = 19000
const SWEEP_SECONDS = 0.25
const LEVEL = 0.0045
// The longest round trip looked for.
const LONGEST = 0.42
// A window this long takes in the whole trip with a late frame to spare.
const WINDOW = 32768
// How far the sweep stands out of the matched sound when it is there. Noise
// reaches 5.
const CLEAR = 8
// The delay is timed often as it settles, and then now and again. Each reading is
// the middle of the last few, and an input that misses this many is let be.
const SETTLING = 8
const SETTLING_SECONDS = 3
const SETTLED_SECONDS = 30
const READINGS = 3
const USUAL_LAG = 0.04
// How long another tab's sound takes from leaving that tab. The speakers are
// still to play it, and headphones over Bluetooth take longer than this.
const USUAL_TRIP = 0.08

const samplesOf = (sampleRate: number) => Math.round(SWEEP_SECONDS * sampleRate)

export const sweepOf = (sampleRate: number): Float32Array<ArrayBuffer> => {
  const size = samplesOf(sampleRate)
  return Float32Array.from({ length: size }, (_, n) => {
    const t = n / sampleRate
    const fade = Math.sin((Math.PI * n) / size)
    const turns = LOW * t + ((HIGH - LOW) * t * t) / (2 * SWEEP_SECONDS)
    return LEVEL * fade * Math.sin(2 * Math.PI * turns)
  })
}

// The sweep backwards. A sound put through it peaks as a sweep in it ends.
export const matchOf = (sampleRate: number): Float32Array<ArrayBuffer> => {
  const sweep = sweepOf(sampleRate)
  const energy = sweep.reduce((sum, v) => sum + v * v, 0)
  return sweep.toReversed().map(v => v / energy)
}

// How long the sweep took to come back, from the matched sound up to `since`
// seconds after it was played, or null when it is not there.
export const tripOf = (
  matched: Float32Array,
  sampleRate: number,
  since: number,
): number | null => {
  let peak = 0
  let at = 0
  let sum = 0
  matched.forEach((v, n) => {
    sum += v * v
    if (Math.abs(v) > peak) {
      peak = Math.abs(v)
      at = n
    }
  })
  const trip = since - (matched.length - at) / sampleRate - SWEEP_SECONDS
  const clear = peak > CLEAR * Math.sqrt(sum / matched.length)
  return clear && trip >= 0 && trip <= LONGEST ? trip : null
}

const bufferOf = (ctx: AudioContext, sound: Float32Array<ArrayBuffer>) => {
  const buffer = ctx.createBuffer(1, sound.length, ctx.sampleRate)
  buffer.copyToChannel(sound, 0)
  return buffer
}

// `shared` is a sound the machine is playing, caught on its way to the speakers.
export const inputLag = (
  ctx: AudioContext,
  input: AudioNode,
  shared: boolean,
) => {
  const sweep = bufferOf(ctx, sweepOf(ctx.sampleRate))
  const match = ctx.createConvolver()
  match.normalize = false
  match.buffer = bufferOf(ctx, matchOf(ctx.sampleRate))
  const heard = ctx.createAnalyser()
  heard.fftSize = WINDOW
  input.connect(match).connect(heard)
  const matched = new Float32Array(WINDOW)
  let playedAt: number | null = null
  let nextAt = 0
  let tries = 0
  let trips: number[] = []

  const play = (at: number) => {
    const source = ctx.createBufferSource()
    source.buffer = sweep
    source.connect(ctx.destination)
    source.start(at)
    playedAt = at
    nextAt = at + (tries < SETTLING ? SETTLING_SECONDS : SETTLED_SECONDS)
    tries++
  }

  return {
    // Called on each frame the input is heard on.
    time: () => {
      const now = ctx.currentTime
      if (playedAt !== null && now > playedAt + SWEEP_SECONDS + LONGEST) {
        heard.getFloatTimeDomainData(matched)
        const trip = tripOf(matched, ctx.sampleRate, now - playedAt)
        if (trip !== null) trips = [...trips, trip].slice(-READINGS)
        playedAt = null
      }
      const lost = trips.length === 0 && tries >= READINGS
      if (playedAt === null && now >= nextAt && !lost) play(now)
    },
    // The delay, given how long the speakers take. It is under 0 for a loopback
    // of headphones that take longer to play a sound than the page to get it.
    lag: (outputLatency: number) => {
      const trip =
        trips.toSorted((a, b) => a - b)[Math.floor(trips.length / 2)] ??
        (shared ? USUAL_TRIP : null)
      return trip === null ? USUAL_LAG : trip - outputLatency
    },
    close: () => {
      input.disconnect(match)
      match.disconnect()
    },
  }
}

export type InputLag = ReturnType<typeof inputLag>
