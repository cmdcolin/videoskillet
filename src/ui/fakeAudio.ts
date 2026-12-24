// A Web Audio graph for tests: every node remembers what it feeds, so a test
// can ask how much delay lies on the way from one node to another.

export class FakeNode {
  readonly edges: FakeNode[] = []
  readonly gain = { value: 1, setTargetAtTime: () => {} }
  readonly delayTime = { value: 0 }
  readonly frequency = { value: 0 }
  type = ''
  normalize = true
  buffer: unknown = null
  fftSize = 2048
  frequencyBinCount = 1024

  connect<T>(next: T): T {
    if (next instanceof FakeNode) this.edges.push(next)
    return next
  }

  disconnect(next?: unknown): void {
    const keep = this.edges.filter(n => next !== undefined && n !== next)
    this.edges.length = 0
    this.edges.push(...keep)
  }

  getFloatTimeDomainData = () => {}
  getFloatFrequencyData = () => {}
}

// The shortest delay on any path from `from` to `to`, in seconds, or null
// when `to` cannot be reached.
export const delayBetween = (from: FakeNode, to: FakeNode): number | null => {
  const here = from.delayTime.value
  const onward = from.edges
    .map(n => (n === to ? 0 : delayBetween(n, to)))
    .filter(d => d !== null)
  return onward.length === 0 ? null : here + Math.min(...onward)
}

export class FakeAudioContext {
  static made: FakeAudioContext[] = []
  sampleRate = 48000
  currentTime = 0
  outputLatency = 0
  baseLatency = 0
  state = 'running'
  readonly destination = new FakeNode()
  readonly audioWorklet = { addModule: () => Promise.resolve() }
  readonly streamSources: FakeNode[] = []
  readonly elementSources: FakeNode[] = []

  constructor() {
    FakeAudioContext.made.push(this)
  }

  createAnalyser = () => new FakeNode()
  createGain = () => new FakeNode()
  createDelay = () => new FakeNode()
  createBiquadFilter = () => new FakeNode()
  createConvolver = () => new FakeNode()
  createBuffer = (_channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
    copyToChannel: () => {},
  })
  createMediaStreamSource = () => {
    const src = new FakeNode()
    this.streamSources.push(src)
    return src
  }
  createMediaElementSource = () => {
    const src = new FakeNode()
    this.elementSources.push(src)
    return src
  }
  resume = () => Promise.resolve()
  close = () => Promise.resolve()
}

// A captured audio track and the stream around it.
export const fakeStream = (deviceId = 'usb-mic') => {
  const track = Object.assign(new EventTarget(), {
    kind: 'audio',
    readyState: 'live',
    stop: () => {
      track.readyState = 'ended'
    },
    getSettings: () => ({ deviceId }),
  })
  return {
    track,
    stream: {
      getAudioTracks: () => [track],
      getVideoTracks: () => [],
      getTracks: () => [track],
    },
  }
}
