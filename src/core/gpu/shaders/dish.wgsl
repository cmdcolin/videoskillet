// The whole composite, sync and burst included, over a satellite link. It is
// pre-emphasized, frequency modulated, passed through the receiver's IF filter,
// limited, demodulated and de-emphasized (signal/dish.ts).
//
// An FM receiver hears one level per frequency. Tuned to one side, its filter
// cuts off the frequencies that carry one end of the picture. The carrier dies
// there, the discriminator follows the noise instead, and every turn the noise
// makes about zero comes out as a full-scale click with a de-emphasis tail.
// Everything on the other side of the edge is untouched, because a limiter
// throws away the strength of a carrier that is still above the noise.
//
// One thread a line, walking at twice the raster's rate. It starts in the line
// before so that its filters have settled by the first sample, which is why it
// reads a copy.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;

const LEAD = 48u;
const PRE_C = DISH_PRE_HI - DISH_PRE_LO;
// The two sections' damping: 1/Q of a four-pole Butterworth.
const DAMP_A = 1.8478;
const DAMP_B = 0.7654;
const LO = -60.0;
const HI = 150.0;

fn cis(turns: f32) -> vec2f {
  return vec2f(cos(2.0 * PI * turns), sin(2.0 * PI * turns));
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let row = gid.x;
  if (row >= NLINES) {
    return;
  }
  let k = P.dishCorner;
  let na = 1.0 / (1.0 + DAMP_A * k + k * k);
  let nb = 1.0 / (1.0 + DAMP_B * k + k * k);
  let ga = k * k * na;
  let gb = k * k * nb;
  let turn = 2.0 * (k * k - 1.0);
  let da = (1.0 - DAMP_A * k + k * k) * na;
  let db = (1.0 - DAMP_B * k + k * k) * nb;
  var a1 = vec2f(0.0);
  var a2 = vec2f(0.0);
  var b1 = vec2f(0.0);
  var b2 = vec2f(0.0);
  var last = vec2f(1.0, 0.0);
  let blank = (IRE_BLANK - DISH_MID) / DISH_SWING;
  var pre = blank;
  var post = blank;
  var phase = 0.0;
  let seed = pcg(P.frame * 2654435761u + row * 7919u + 0x7a31u);

  let start = i32(row * SPL) - i32(LEAD);
  var x0 = src[clampIdx(start - 1)];
  var x1 = src[clampIdx(start)];
  var x2 = src[clampIdx(start + 1)];
  for (var j = 0u; j < SPL + LEAD; j = j + 1u) {
    let x3 = src[clampIdx(start + i32(j) + 2)];
    var sum = 0.0;
    for (var half = 0u; half < 2u; half = half + 1u) {
      let x = select(catmull(x0, x1, x2, x3, 0.5), x1, half == 0u);
      let v = (x - DISH_MID) / DISH_SWING;
      pre = pre + DISH_PRE_POLE * (v - pre);
      phase = fract(phase + P.dishDev * (DISH_PRE_HI * v - PRE_C * pre) + P.dishOff);
      var z = cis(phase);
      if (P.dishSnow > 0.0) {
        let q = pcg(seed ^ (2u * j + half));
        z = z + P.dishSnow * sqrt(-2.0 * log(max(rand01(q), 1e-7))) * cis(rand01(pcg(q)));
      }
      let y = ga * z + a1;
      a1 = 2.0 * ga * z - turn * na * y + a2;
      a2 = ga * z - da * y;
      let w = gb * y + b1;
      b1 = 2.0 * gb * y - turn * nb * w + b2;
      b2 = gb * y - db * w;
      let step = atan2(w.y * last.x - w.x * last.y, dot(w, last) + 1e-12) / (2.0 * PI);
      last = w;
      let heard = (step - P.dishOff) / P.dishDev;
      let flat = (heard + PRE_C * (1.0 - DISH_PRE_POLE) * post) / (DISH_PRE_HI - PRE_C * DISH_PRE_POLE);
      post = post + DISH_PRE_POLE * (flat - post);
      sum = sum + 0.5 * flat;
    }
    if (j >= LEAD) {
      dst[row * SPL + j - LEAD] = clamp(DISH_MID + DISH_SWING * sum, LO, HI);
    }
    x0 = x1;
    x1 = x2;
    x2 = x3;
  }
}
