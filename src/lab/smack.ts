import take from './sounds/smack.mp3?url'

let room: AudioContext | null = null
let decoded: Promise<AudioBuffer> | null = null

const vary = (spread: number) => 1 + (Math.random() * 2 - 1) * spread

const load = async (ctx: AudioContext) => {
  const r = await fetch(take)
  return ctx.decodeAudioData(await r.arrayBuffer())
}

export function primeSmack() {
  room ??= new AudioContext()
  void room.resume().catch(() => {})
  decoded ??= load(room)
  return { ctx: room, decoded }
}

export function smack() {
  const { ctx, decoded: ready } = primeSmack()
  ready.then(
    buffer => {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = vary(0.06)
      const gain = ctx.createGain()
      gain.gain.value = vary(0.15)
      source.connect(gain).connect(ctx.destination)
      source.start()
    },
    () => {
      decoded = null
    },
  )
}
