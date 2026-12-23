// A dropout compensator that fires on the picture (signal/misfire.ts).
//
// Wherever the detector is tripped the deck plays its delay line in place of the
// tape, and records what it plays, so the last good line is held for as long as
// the detector stays tripped. The boundary is a hard switch at full bandwidth,
// moved about by noise, and it follows whatever in the picture is near the level.
//
// The tape and the delay line do not agree about how long a line is. Tape wander
// lands each repeat a little to one side of the last, which is what bends the
// held lines, and since 70 ns is a quarter turn of the subcarrier it also turns
// their hue.
//
// Wander is the same for the whole of a line, so each thread can follow one
// column of the delay line down the frame by itself.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> comp: array<f32>;

// Smooth noise in -1..1, one new value a unit of t.
fn wobble(t: f32, seed: u32) -> f32 {
  let i = i32(floor(t));
  let f = t - floor(t);
  let a = rand01(pcg(bitcast<u32>(i) ^ seed));
  let b = rand01(pcg(bitcast<u32>(i + 1) ^ seed));
  return 2.0 * mix(a, b, f * f * (3.0 - 2.0 * f)) - 1.0;
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= ACTIVE_W) {
    return;
  }
  let width = i32(ACTIVE_W);
  let t = f32(P.frame) / 60.0;
  var held = 0.0;
  var full = false;
  var was = 0;
  for (var line = 0u; line < ACTIVE_H; line = line + 1u) {
    let y = f32(line);
    let wander = 0.6 * wobble(y / 31.0 + t * 7.0, 11u)
      + 0.3 * wobble(y / 9.0 - t * 13.0, 23u)
      + 0.12 * wobble(y / 2.3 + t * 31.0, 37u);
    let s = (i32(gid.x) + i32(round(P.misfireWander * wander)) + 4 * width) % width;
    if (abs(s - was) > width / 2) {
      full = false;
    }
    was = s;
    let n = (ACTIVE_TOP + line) * SPL + ACTIVE_START + u32(s);
    let level = 0.25 * (0.5 * (src[n - 2u] + src[n + 2u]) + src[n - 1u] + src[n] + src[n + 1u]);
    // Once tripped the detector stays so for a moment, so its noise comes in
    // dashes. Each line's start somewhere of their own.
    let seed = pcg((ACTIVE_TOP + line) * 7919u + P.frame * 104729u);
    let dash = u32(f32(s) / P.misfireDash + rand01(seed));
    let trip = level + P.misfireNoise * gauss(seed ^ (dash * 2654435761u)) - P.misfireLevel;
    if (full && P.misfireSide * trip > 0.0) {
      comp[n] = held;
    } else {
      held = src[n];
      full = true;
    }
  }
}
