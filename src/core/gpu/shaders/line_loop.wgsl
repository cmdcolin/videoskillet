// A one-line colour delay patched back into itself (signal/lineloop.ts).
//
// Every lap happens inside the frame, a line at a time, so colour runs down the
// picture from wherever it starts. A trim of the delay turns the hue by 90
// degrees a line for every 70 ns and steps the colour sideways with it. The
// glass wanders by a nanosecond or two with temperature, and a couple of
// degrees a line adds up to a full turn of hue by the bottom of the picture.
//
// Each line needs the one before it, so the pass is a single workgroup with a
// lane to a subcarrier cycle. It leaves the difference between what the loop
// put out and what the picture held, for line_loop_out.wgsl to add. The glass
// is still full at the end of a frame, and the next frame starts from it.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read_write> cells: array<vec2f>;
@group(0) @binding(2) var<storage, read_write> glass: array<vec2f>;

var<workgroup> held: array<array<vec2f, LINE_CELLS>, 2>;

// Smooth noise in -1..1, one new value a unit of t.
fn drift(t: f32, seed: u32) -> f32 {
  let i = i32(floor(t));
  let f = t - floor(t);
  let a = rand01(pcg(bitcast<u32>(i) ^ seed));
  let b = rand01(pcg(bitcast<u32>(i + 1) ^ seed));
  return 2.0 * mix(a, b, f * f * (3.0 - 2.0 * f)) - 1.0;
}

fn glassAt(side: u32, i: i32) -> vec2f {
  if (i < 0 || i >= i32(LINE_CELLS)) {
    return vec2f(0.0);
  }
  return held[side][i];
}

@compute @workgroup_size(LINE_CELLS, 1, 1)
fn main(@builtin(local_invocation_index) k: u32) {
  held[0][k] = glass[k];
  workgroupBarrier();
  let t = f32(P.frame) / 60.0;
  let open = lineLoopOpen(k);
  var side = 0u;
  for (var row = 0u; row < NLINES; row = row + 1u) {
    let y = f32(row);
    let wander = 0.7 * drift(y / 70.0 + t * 0.6, 5u)
      + 0.3 * drift(y / 19.0 - t * 1.1, 77u)
      + 0.3 * drift(t * 0.5, 991u);
    let late = P.lineLoopDelay + P.lineLoopDrift * wander;
    let at = f32(k) - 0.25 * late;
    let i = i32(floor(at));
    let f = at - floor(at);
    let left = glassAt(side, i);
    let right = glassAt(side, i + 1);
    let beside = mix(glassAt(side, i - 1), left, f) + mix(right, glassAt(side, i + 2), f);
    let out = mix(mix(left, right, f), 0.5 * beside, LINE_LOOP_SPREAD);
    let turn = 0.5 * PI * late;
    let cs = cos(turn);
    let sn = sin(turn);
    let live = cells[row * LINE_CELLS + k];
    var sum = P.lineLoopFeed * live
      + P.lineLoopGain * vec2f(out.x * cs + out.y * sn, out.y * cs - out.x * sn);
    let level = length(sum) / LINE_LOOP_RAIL;
    if (level > 1e-4) {
      sum = sum * tanh(level) / level;
    }
    if (!open) {
      sum = vec2f(0.0);
    }
    side = 1u - side;
    held[side][k] = sum;
    cells[row * LINE_CELLS + k] = sum - live;
    workgroupBarrier();
  }
  glass[k] = held[side][k];
}
