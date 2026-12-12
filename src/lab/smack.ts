let room: AudioContext | null = null

const vary = (spread: number) => 1 + (Math.random() * 2 - 1) * spread

const decay = (
  ctx: AudioContext,
  peak: number,
  at: number,
  seconds: number,
) => {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(peak, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
  return gain
}

const slapNoise = (ctx: AudioContext, seconds: number) => {
  const buffer = ctx.createBuffer(
    1,
    Math.ceil(ctx.sampleRate * seconds),
    ctx.sampleRate,
  )
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  return source
}

export function smack() {
  room ??= new AudioContext()
  const ctx = room
  void ctx.resume().catch(() => {})
  const t = ctx.currentTime + 0.005
  const out = ctx.createGain()
  out.gain.value = 0.6 * vary(0.2)
  out.connect(ctx.destination)

  const thump = ctx.createOscillator()
  thump.frequency.setValueAtTime(170 * vary(0.1), t)
  thump.frequency.exponentialRampToValueAtTime(58, t + 0.1)
  thump.connect(decay(ctx, 0.45, t, 0.12)).connect(out)

  const panel = ctx.createOscillator()
  panel.type = 'triangle'
  panel.frequency.value = 410 * vary(0.08)
  panel.connect(decay(ctx, 0.18, t, 0.09)).connect(out)

  const slap = slapNoise(ctx, 0.12)
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1900 * vary(0.15)
  band.Q.value = 0.8
  const clap = ctx.createGain()
  clap.gain.setValueAtTime(0, t)
  for (const at of [0, 0.009, 0.019]) {
    clap.gain.setValueAtTime(1.6, t + at)
    clap.gain.exponentialRampToValueAtTime(0.15, t + at + 0.008)
  }
  clap.gain.setValueAtTime(1.1, t + 0.028)
  clap.gain.exponentialRampToValueAtTime(0.0001, t + 0.11)
  slap.connect(band).connect(clap).connect(out)

  for (const voice of [thump, panel, slap]) {
    voice.start(t)
    voice.stop(t + 0.25)
  }
}
