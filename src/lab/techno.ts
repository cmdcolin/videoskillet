const RATE = 44100
const BPM = 128
const BEAT = 60 / BPM
const BARS = 4
const BASS_NOTES = [43.65, 43.65, 51.91, 38.89]

function kick(ctx: BaseAudioContext, at: number) {
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.frequency.setValueAtTime(150, at)
  osc.frequency.exponentialRampToValueAtTime(42, at + 0.12)
  amp.gain.setValueAtTime(1, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.45)
  osc.connect(amp).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + 0.5)
}

function hat(ctx: BaseAudioContext, noise: AudioBuffer, at: number) {
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  src.buffer = noise
  filter.type = 'highpass'
  filter.frequency.value = 7000
  amp.gain.setValueAtTime(0.18, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.06)
  src.connect(filter).connect(amp).connect(ctx.destination)
  src.start(at)
  src.stop(at + 0.08)
}

function bass(ctx: BaseAudioContext, hz: number, at: number) {
  const osc = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  osc.type = 'sawtooth'
  osc.frequency.value = hz
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(600, at)
  filter.frequency.exponentialRampToValueAtTime(120, at + BEAT / 2)
  amp.gain.setValueAtTime(0.35, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + BEAT / 2)
  osc.connect(filter).connect(amp).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + BEAT / 2)
}

function wav(buffer: AudioBuffer) {
  const channel = buffer.getChannelData(0)
  const bytes = new DataView(new ArrayBuffer(44 + channel.length * 2))
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes.setUint8(at + i, s.charCodeAt(i))
  }
  text(0, 'RIFF')
  bytes.setUint32(4, 36 + channel.length * 2, true)
  text(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, RATE, true)
  bytes.setUint32(28, RATE * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  text(36, 'data')
  bytes.setUint32(40, channel.length * 2, true)
  channel.forEach((v, i) =>
    bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true),
  )
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
}

async function render(seconds: number, draw: (ctx: BaseAudioContext) => void) {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE)
  draw(ctx)
  return wav(await ctx.startRendering())
}

export const technoLoop = () =>
  render(BARS * 4 * BEAT, ctx => {
    const noise = ctx.createBuffer(1, RATE / 10, RATE)
    noise.getChannelData(0).forEach((_, i, d) => {
      d[i] = Math.random() * 2 - 1
    })
    for (let beat = 0; beat < BARS * 4; beat++) {
      const at = beat * BEAT
      kick(ctx, at)
      hat(ctx, noise, at + BEAT / 2)
      bass(ctx, BASS_NOTES[Math.floor(beat / 4)] ?? 43.65, at + BEAT / 2)
    }
  })

export const bassHit = () => render(0.6, ctx => kick(ctx, 0))
