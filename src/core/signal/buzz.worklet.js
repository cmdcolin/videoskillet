// Audio-thread half of the intercarrier buzz tap (see signal/buzz.ts). Plain
// JS and no imports, because an AudioWorklet module is fetched and evaluated by
// the audio thread rather than bundled with the app.
//
// The render loop delivers one sample per scan line in bursts of a frame, at
// whatever frame rate it sustains: 60 fps, 30 under the auto frame lock, or
// nothing at all while the drive is zero. The read rate follows the arrival
// rate measured over the last second. Messages handled at the same audio time
// count as one arrival, because the audio thread handles them between render
// callbacks rather than as they come. When the median rate of the last few
// arrivals differs from that measurement by more than a third, the frame rate
// has changed, and arrivals older than a quarter second are forgotten. A
// single long frame moves the median by nothing, and so moves the pitch by
// nothing. A small proportional term on the ring's fill holds the delay near
// TARGET, which covers a 70 ms frame at 60 fps. A stream that runs dry waits
// until TARGET samples have arrived before it plays again.

const RING = 16384
const TARGET = 2400
const NOMINAL_HZ = 525 * 60
const WINDOW_S = 1
const RECENT_S = 0.25
const MIN_SPAN_S = 0.1
const MEDIAN_OF = 9
const STEP = 1 / 3
const GAP_S = 0.15

class BuzzProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ring = new Float32Array(RING)
    this.write = 0
    this.read = 0
    this.base = NOMINAL_HZ / sampleRate
    this.last = 0
    this.playing = false
    this.arrivals = []
    this.port.addEventListener('message', e => {
      const s = e.data.samples
      const latest = this.arrivals.at(-1)
      if (latest !== undefined && currentTime - latest.t > GAP_S) {
        this.arrivals = []
      }
      for (let i = 0; i < s.length; i++) {
        this.ring[(this.write + i) % RING] = s[i]
      }
      this.write += s.length
      const newest = this.arrivals.at(-1)
      if (newest !== undefined && newest.t === currentTime) {
        newest.w = this.write
      } else {
        this.arrivals.push({ t: currentTime, w: this.write })
      }
      this.forgetBefore(currentTime - WINDOW_S)
      const recent = this.recentRate()
      if (recent !== null && Math.abs(recent / this.base - 1) > STEP) {
        this.forgetBefore(currentTime - RECENT_S)
      }
      this.measure()
    })
    this.port.start()
  }

  forgetBefore(t) {
    while (this.arrivals.length > 1 && this.arrivals[0].t < t) {
      this.arrivals.shift()
    }
  }

  recentRate() {
    const a = this.arrivals.slice(-MEDIAN_OF - 1)
    const rates = a
      .slice(1)
      .map((x, i) => (x.w - a[i].w) / (x.t - a[i].t) / sampleRate)
      .toSorted((x, y) => x - y)
    return rates.length < 3 ? null : rates[rates.length >> 1]
  }

  measure() {
    const first = this.arrivals[0]
    const latest = this.arrivals.at(-1)
    const span = latest.t - first.t
    if (span >= MIN_SPAN_S) {
      this.base = (latest.w - first.w) / span / sampleRate
    }
  }

  process(_inputs, outputs) {
    const out = outputs[0][0]
    const avail = this.write - this.read
    if (avail > RING - 2048) this.read = this.write - TARGET
    if (avail >= TARGET) this.playing = true
    const err = Math.max(
      -1,
      Math.min(1, (this.write - this.read - TARGET) / TARGET),
    )
    const rate = this.base * (1 + 0.04 * err)
    for (let i = 0; i < out.length; i++) {
      if (this.playing && this.write - this.read > 1) {
        const j = Math.floor(this.read)
        const a = this.ring[j % RING]
        const b = this.ring[(j + 1) % RING]
        this.last = a + (b - a) * (this.read - j)
        this.read += rate
      } else {
        this.playing = false
        this.last *= 0.999
      }
      out[i] = this.last
    }
    return true
  }
}

registerProcessor('buzz', BuzzProcessor)
