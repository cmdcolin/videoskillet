// Intercarrier buzz, measurement half: what the sound detector picks up off the
// picture. `channel.wgsl`'s soundIre is this leak seen from the video side — the
// 4.5 MHz carrier arriving where the trap should have stopped it, drawn as a
// herringbone. The same leak read from the other end is the sound you hear: the
// audio detector recovers the 4.5 MHz beat between the picture and sound
// carriers, and AM-to-PM conversion in the IF folds the picture's own amplitude
// onto it, so video crosstalk arrives on the audio line.
//
// One thread per line, and what it measures is a *sound* channel's view of that
// line, which is why its numbers are scalars rather than a waveform:
//
// - `mean` is the whole line averaged, sync tip and blanking included, because
//   the detector sees the composite and not just the active picture. Averaging
//   910 samples is the anti-alias filter that decimation to line rate needs,
//   and line rate is 31.5 kHz here — a real audio sample rate whose Nyquist
//   lands right at the top of the audio band. So the stream of means *is* the
//   buzz, at the correct bandwidth, with no resampling anywhere.
// - `dev` is the RMS deviation within the line, which the mean has just thrown
//   away. Snow, and detail on a busy picture, live above line rate; the boxcar
//   above keeps only the ~15.75 kHz of it that fits, while the real sound
//   channel is a ~50 kHz slice around 4.5 MHz and FM detection weights the top
//   of that slice hardest. The CPU side folds `dev` back in as noise to cover
//   the difference (`signal/buzz.ts`); without it a snowy channel goes nearly
//   silent, which is the one thing a listener would notice as wrong.
//
// Reads compA where the receiver does — after the enhancer has had the signal,
// so the sound hears the same waveform sync locks to.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> comp: array<f32>;
@group(0) @binding(2) var<storage, read_write> buzz: array<vec4f>;

// The third number: how much of this line the frame's impulse hits occupy,
// as the integral of each hit's decaying envelope over the line, in IRE
// samples. A hit as big as the sound carrier captures the FM limiter and
// clicks through on a set whose picture buzz is quiet, so the sound side plays
// this on its own path. Read from the same draws the channel pass made, rather
// than off comp, where the picture would bury it. Every dub generation's
// channel pass adds its own hits, so the load sums them all.
fn impulseLoad(a: f32) -> f32 {
  var load = 0.0;
  if (P.impulseRate > 0.0) {
    let want = clamp(P.impulseRate, 0.0, 24.0);
    let b = a + f32(SPL);
    for (var g = 0u; g <= P.lastGen; g = g + 1u) {
      let fh0 = impulseSeed(P.frame, g);
      for (var i = 0u; i < u32(ceil(want)); i = i + 1u) {
        let hit = impulseHit(i, fh0, want, P.impulseMains, P.frame);
        let lo = max(a, hit.s0);
        let hi = min(b, hit.s0 + hit.dur);
        if (hit.live && hi > lo) {
          let tau = 0.35 * hit.dur;
          load = load + abs(impulsePeak(hit.eh, P.impulseIre, P.impulseMains))
            * tau * (exp(-(lo - hit.s0) / tau) - exp(-(hi - hit.s0) / tau));
        }
      }
    }
  }
  return load;
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let row = gid.x;
  if (row >= NLINES) {
    return;
  }
  let base = row * SPL;
  var sum = 0.0;
  var sq = 0.0;
  for (var s = 0u; s < SPL; s = s + 1u) {
    let v = comp[base + s];
    sum = sum + v;
    sq = sq + v * v;
  }
  let n = f32(SPL);
  let mean = sum / n;
  // max() because the two-pass identity is only exact in exact arithmetic, and
  // a flat line lands a hair below zero here.
  let variance = max(0.0, sq / n - mean * mean);
  buzz[row] = vec4f(mean, sqrt(variance), impulseLoad(f32(base)) / n, 0.0);
}
