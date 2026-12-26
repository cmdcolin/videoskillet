// A timebase corrector that takes an edge in the picture for sync
// (signal/misfire.ts).
//
// Each line is looked at from its start for the first place the brightness
// crosses the level, and the corrector moves the line so that place comes home.
// The outline it locks to is drawn straight and the rest of the picture tears
// along it. A line with no edge stays where it was. The corrector's memory is
// clocked by the subcarrier, so a line moves by whole cycles and keeps its hue. The
// picture is half a cycle over a whole number of them, so the part that goes
// round the end comes back in the opposite hue. That is kept for its looks.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> comp: array<f32>;

// The separator's aperture, four subcarrier cycles, which holds no colour.
const APERTURE = 16u;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= ACTIVE_H) {
    return;
  }
  let row = ACTIVE_TOP + gid.x;
  let start = row * SPL + ACTIVE_START;
  let level = P.relockLevel + P.relockNoise * gauss(pcg(row * 7919u + P.frame * 104729u));
  var sum = 0.0;
  for (var s = 0u; s < APERTURE; s = s + 1u) {
    sum = sum + src[start + s];
  }
  let bright = sum > level * f32(APERTURE);
  var edge = 0u;
  for (var s = APERTURE; s < ACTIVE_W; s = s + 1u) {
    sum = sum + src[start + s] - src[start + s - APERTURE];
    if ((sum > level * f32(APERTURE)) != bright) {
      edge = s;
      break;
    }
  }
  if (edge == 0u) {
    return;
  }
  let width = i32(ACTIVE_W);
  let cycles = i32(round(P.relockPull * (f32(edge) - RELOCK_HOME) * 0.25));
  for (var s = 0; s < width; s = s + 1) {
    comp[start + u32(s)] = src[start + u32((s + 4 * cycles + 2 * width) % width)];
  }
}
