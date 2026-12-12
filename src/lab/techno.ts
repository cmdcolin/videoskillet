const RATE = 44100
const BARS = 4
const BREAKS = [0, 6, 10]
const SNARES = [4, 12]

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
  amp.gain.setValueAtTime(0.05, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.06)
  src.connect(filter).connect(amp).connect(ctx.destination)
  src.start(at)
  src.stop(at + 0.08)
}

function snare(ctx: BaseAudioContext, noise: AudioBuffer, at: number) {
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  src.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.value = 1800
  amp.gain.setValueAtTime(0.25, at)
  amp.gain.exponentialRampToValueAtTime(0.001, at + 0.16)
  src.connect(filter).connect(amp).connect(ctx.destination)
  src.start(at)
  src.stop(at + 0.18)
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

function whiteNoise(ctx: BaseAudioContext) {
  const noise = ctx.createBuffer(1, RATE / 5, RATE)
  noise.getChannelData(0).forEach((_, i, d) => {
    d[i] = Math.random() * 2 - 1
  })
  return noise
}

export const technoLoop = () => {
  const beat = 60 / 128
  return render(BARS * 4 * beat, ctx => {
    const noise = whiteNoise(ctx)
    for (let n = 0; n < BARS * 4; n++) {
      kick(ctx, n * beat)
      hat(ctx, noise, n * beat + beat / 2)
    }
  })
}

export const breakbeatLoop = () => {
  const step = 60 / 136 / 4
  return render(BARS * 16 * step, ctx => {
    const noise = whiteNoise(ctx)
    for (let bar = 0; bar < BARS; bar++) {
      const at = (n: number) => (bar * 16 + n) * step
      for (const n of BREAKS) kick(ctx, at(n))
      for (const n of SNARES) snare(ctx, noise, at(n))
      for (let n = 2; n < 16; n += 4) hat(ctx, noise, at(n))
    }
  })
}

export const bassHit = () => render(0.6, ctx => kick(ctx, 0))
