// The audio mixer's long memory (see desk.wgsl for the rest of it).
//
// The mixer's coupling capacitors remember for a frame or more, which no row
// could run up to on its own. They only follow the level of whole lines, so this
// pass averages each line, walks the 525 averages down the frame on one lane,
// and leaves every row the offset to start from. The capacitors' charge carries
// into the next frame.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read> audio: array<f32>;
// Per line, and one more for the end of the last: what the capacitors and the
// sound add to the input, and the level the pedal's output capacitor has taken
// up. Then the charges themselves.
@group(0) @binding(3) var<storage, read_write> slow: array<vec2f>;

const LANES = 256u;
// Five samples apart steps through all four phases of the subcarrier, so colour
// averages out.
const TAP_STEP = 5u;

var<workgroup> means: array<vec2f, NLINES>;
var<workgroup> offsets: array<vec2f, NLINES + 1u>;
var<workgroup> charge: array<vec2f, 2>;

@compute @workgroup_size(LANES, 1, 1)
fn main(@builtin(local_invocation_index) lane: u32) {
  for (var r = lane; r < NLINES; r = r + LANES) {
    var sum = 0.0;
    for (var s = r % TAP_STEP; s < SPL; s = s + TAP_STEP) {
      sum = sum + src[r * SPL + s];
    }
    means[r] = vec2f(sum * f32(TAP_STEP) / f32(SPL), P.deskAudio * audio[r]);
  }
  if (lane < 2u) {
    charge[lane] = slow[DESK_CHARGE + lane];
  }
  workgroupBarrier();
  if (lane == 0u) {
    var ac = charge[0].x;
    var fb = charge[0].y;
    var pedal = charge[1].x;
    if (charge[1].y == 0.0) {
      // A mixer that has just been patched in starts with its input settled.
      var sum = 0.0;
      for (var r = 0u; r < NLINES; r = r + 1u) {
        sum = sum + means[r].x;
      }
      ac = sum / f32(NLINES);
    }
    for (var r = 0u; r < NLINES; r = r + 1u) {
      let m = means[r];
      offsets[r] = vec2f(m.y - ac - P.deskFb * fb / P.deskGain, pedal);
      let level = clamp(
        (P.deskGain * (m.x - ac + m.y) - P.deskFb * fb) / (1.0 - P.deskFb),
        -P.deskRail,
        P.deskRail,
      );
      ac = ac + DESK_AC * (m.x - ac);
      fb = fb + DESK_FB_AC * (level - fb);
      pedal = pedal + DESK_ECHO_AC * (level / P.deskGain - pedal);
    }
    offsets[NLINES] = vec2f(
      means[NLINES - 1u].y - ac - P.deskFb * fb / P.deskGain,
      pedal,
    );
    charge[0] = vec2f(ac, fb);
    charge[1] = vec2f(pedal, 1.0);
  }
  workgroupBarrier();
  for (var r = lane; r <= NLINES; r = r + LANES) {
    slow[r] = offsets[r];
  }
  if (lane < 2u) {
    slow[DESK_CHARGE + lane] = charge[lane];
  }
}
