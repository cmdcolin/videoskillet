// The live onset detector: hears each kick in a sound as it arrives, with only
// the last few hundredths of a second to go on.
//
// It follows the attack, so a sustained bassline sits still while each kick
// punches. It reads the raw samples over a short window, because an analyser's
// spectrum is smoothed from frame to frame and that blurs the attack away.
// Every attack it takes for a kick strikes at full strength, so a steady kick
// moves the picture the same on every beat.
//
// The settings come from a search over eleven songs whose kicks were known
// from their scores (`songear.ts`), each checked on a song left out of the
// search.

// The kick's body, in Hz.
const TONES = [45, 65, 90, 120, 160]
const WINDOW_SECONDS = 0.026
// Loud beats count for more than quiet ones.
const CURVE = 1.5
// How many frames back an attack is measured from.
const BACK = 5
// An attack is a kick when it is this share of the biggest recent one.
const SHARE = 0.45
const FORGET = 0.998
// Frames after a kick before the next can strike, at 60 frames a second.
const REST = 9
// The quietest attack that counts, as the level of a tone in the kick's band.
// Room noise stays under it.
const QUIETEST = 0.006 ** CURVE

// Frame-to-frame release of the envelope: about a fifth of a second at 60 fps,
// so a kick punches and falls away before the next one.
export const HIT_RELEASE = 0.82

// How loud the kick's band is over the end of `sound`, as the amplitude of a
// tone in it.
export const kickLevel = () => {
  let rate = 0
  let waves: { cos: Float32Array; sin: Float32Array }[] = []
  return (sound: Float32Array, sampleRate: number) => {
    const size = Math.min(sound.length, Math.round(WINDOW_SECONDS * sampleRate))
    if (rate !== sampleRate) {
      rate = sampleRate
      waves = TONES.map(hz => {
        const cos = new Float32Array(size)
        const sin = new Float32Array(size)
        for (let n = 0; n < size; n++) {
          const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * (n + 0.5)) / size)
          const at = (2 * Math.PI * hz * n) / sampleRate
          cos[n] = (4 * hann * Math.cos(at)) / size
          sin[n] = (4 * hann * Math.sin(at)) / size
        }
        return { cos, sin }
      })
    }
    const from = sound.length - size
    let power = 0
    for (const { cos, sin } of waves) {
      let re = 0
      let im = 0
      for (let n = 0; n < size; n++) {
        const v = sound[from + n]!
        re += v * cos[n]!
        im += v * sin[n]!
      }
      power += re * re + im * im
    }
    return Math.sqrt(power)
  }
}

export interface Onset {
  hit: number
  recent: readonly number[]
  biggest: number
  rest: number
}

export const SILENT_ONSET: Onset = { hit: 0, recent: [], biggest: 0, rest: 0 }

// One frame of the detector, on the band's level now.
export const stepOnset = (s: Onset, level: number): Onset => {
  const now = level ** CURVE
  const rise = s.recent.length === 0 ? 0 : now - Math.min(now, ...s.recent)
  const biggest = Math.max(rise, s.biggest * FORGET)
  const kick = s.rest === 0 && rise > QUIETEST && rise > SHARE * biggest
  return {
    hit: kick ? 1 : s.hit * HIT_RELEASE,
    recent: [...s.recent, now].slice(-BACK),
    biggest,
    rest: kick ? REST : Math.max(0, s.rest - 1),
  }
}
