// A keyer that sets itself up. It reads the backdrop off the left and right
// edges of the picture, takes for its slicing level the one that best splits
// the picture in two, and finds the middle of what stands out. It also finds
// the dark and light ends of the picture.

struct Key {
  left: vec4f,
  right: vec4f,
  mid: vec2f,
  level: f32,
  held: f32,
  low: f32,
  high: f32,
  pad: vec2f,
}

@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<storage, read_write> key: Key;

const COLS = 40;
const ROWS = 26;
const BINS = 32;
// The colour distance the top bin stands for.
const SPAN = 0.8;

fn at(uv: vec2f) -> vec3f {
  return yuv(textureSampleLevel(srcTex, samp, uv, 0.0).rgb);
}

@compute @workgroup_size(1)
fn subject_key() {
  var left = vec3f(0.0);
  var right = vec3f(0.0);
  for (var y = 0; y < ROWS; y++) {
    // The bottom of a picture is mostly floor and shoulders.
    let v = (f32(y) + 0.5) / f32(ROWS) * 0.65;
    for (var x = 0; x < 3; x++) {
      let h = 0.01 + 0.02 * f32(x);
      left += at(vec2f(h, v));
      right += at(vec2f(1.0 - h, v));
    }
  }
  left /= f32(ROWS * 3);
  right /= f32(ROWS * 3);
  // The clamp follows the backdrop slowly, and starts again at a cut.
  let jump = max(distance(left, key.left.xyz), distance(right, key.right.xyz));
  let follow = select(0.1, 1.0, key.held < 0.5 || jump > 0.25);
  left = mix(key.left.xyz, left, follow);
  right = mix(key.right.xyz, right, follow);

  var bins: array<f32, BINS>;
  var lights: array<f32, BINS>;
  var far: array<f32, COLS * ROWS>;
  for (var y = 0; y < ROWS; y++) {
    for (var x = 0; x < COLS; x++) {
      let uv = (vec2f(f32(x), f32(y)) + 0.5) / vec2f(f32(COLS), f32(ROWS));
      let c = at(uv);
      let off = (c - mix(left, right, uv.x)) * vec3f(1.0, 1.6, 1.6);
      let d = length(off);
      lights[clamp(i32(c.x * f32(BINS)), 0, BINS - 1)] += 1.0;
      far[y * COLS + x] = d;
      bins[clamp(i32(d / SPAN * f32(BINS)), 0, BINS - 1)] += 1.0;
    }
  }
  // Otsu's split: the level that leaves the two sides furthest apart.
  let all = f32(COLS * ROWS);
  var total = 0.0;
  for (var i = 0; i < BINS; i++) {
    total += bins[i] * f32(i);
  }
  var under = 0.0;
  var sum = 0.0;
  var best = 0.0;
  var level = 0.2;
  for (var i = 0; i < BINS - 1; i++) {
    under += bins[i];
    sum += bins[i] * f32(i);
    if (under > 0.0 && under < all) {
      let gap = sum / under - (total - sum) / (all - under);
      let apart = under * (all - under) * gap * gap;
      if (apart > best) {
        best = apart;
        level = f32(i + 1) / f32(BINS) * SPAN;
      }
    }
  }
  level = clamp(level, 0.08, 0.5);

  var mid = vec2f(0.0);
  var weight = 0.0;
  for (var y = 0; y < ROWS; y++) {
    for (var x = 0; x < COLS; x++) {
      if (far[y * COLS + x] > level) {
        mid += (vec2f(f32(x), f32(y)) + 0.5) / vec2f(f32(COLS), f32(ROWS));
        weight += 1.0;
      }
    }
  }
  mid = select(vec2f(0.5), mid / max(weight, 1.0), weight > 0.0);
  mid = clamp(mid, vec2f(0.2), vec2f(0.8));

  // A tenth of the picture is darker than the low end, and an eighth is lighter
  // than the high one.
  var passed = 0.0;
  var low = 0.0;
  var high = 1.0;
  for (var i = 0; i < BINS; i++) {
    let before = passed;
    passed += lights[i];
    let edge = (f32(i) + 0.5) / f32(BINS);
    if (before <= 0.1 * all && passed > 0.1 * all) {
      low = edge;
    }
    if (before <= 0.87 * all && passed > 0.87 * all) {
      high = edge;
    }
  }

  key.left = vec4f(left, 0.0);
  key.right = vec4f(right, 0.0);
  key.level = mix(key.level, level, follow);
  key.mid = mix(key.mid, mid, follow);
  key.low = mix(key.low, low, follow);
  key.high = mix(key.high, high, follow);
  key.held = 1.0;
}
