// One step of a burn across film stopped in the gate (signal/filmburn.ts). A
// cell holds how many steps it has left to burn and which print it is burning
// through to. It catches from a neighbour that has burned long enough, and how
// long that takes depends on the film: thin and dark film goes first.

struct Burn {
  print: f32,
  catching: f32,
  speed: f32,
  seeds: f32,
  lip: f32,
  spin: f32,
  frame: f32,
  pad0: f32,
}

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

@group(0) @binding(0) var<uniform> B: Burn;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var<storage, read> key: Key;
@group(0) @binding(4) var film: texture_2d<f32>;
@group(0) @binding(5) var next: texture_storage_2d<rgba16float, write>;

// The steps a cell counts down from when it catches, and the prints there are.
const FULL = 1000.0;
const PRINTS = 64.0;

fn light(uv: vec2f) -> f32 {
  return dot(textureSampleLevel(srcTex, samp, uv, 0.0).rgb, LUMA);
}

// Whether print `a` comes after print `b`, counting round the loop.
fn after(a: f32, b: f32) -> bool {
  let d = fract((a - b) / PRINTS) * PRINTS;
  return d > 0.5 && d < PRINTS * 0.5;
}

@compute @workgroup_size(8, 8, 1)
fn burn_film(@builtin(global_invocation_id) gid: vec3u) {
  let dims = vec2i(textureDimensions(next));
  let q = vec2i(gid.xy);
  if (any(q >= dims)) {
    return;
  }
  var here = textureLoad(film, q, 0).xy;
  here.x = max(here.x - 1.0, 0.0);
  let uv = (vec2f(q) + 0.5) / vec2f(dims);
  let p = vec2f(q) * 2.0;
  let y = light(uv);
  if (B.catching > 0.5 && after(B.print, here.y)) {
    let e = 2.5 / vec2f(dims);
    let edge = abs(y - light(uv + vec2f(e.x, 0.0))) + abs(y - light(uv + vec2f(0.0, e.y)));
    let odds = B.seeds / f32(dims.x * dims.y) * (0.15 + 14.0 * smoothstep(0.1, 0.35, edge));
    if (hashAt(vec2f(q), B.print) < odds) {
      here = vec2f(FULL, B.print);
    }
  }
  // The reach alternates so the front keeps no pattern of the grid.
  let reach = select(1, 2, (i32(B.frame) + q.x + q.y) % 3 != 0);
  var hottest = 0.0;
  var into = here.y;
  for (var k = 0; k < 8; k++) {
    let way = array(
      vec2i(1, 0), vec2i(-1, 0), vec2i(0, 1), vec2i(0, -1),
      vec2i(1, 1), vec2i(-1, 1), vec2i(1, -1), vec2i(-1, -1),
    )[k];
    let n = textureLoad(film, clamp(q + way * reach, vec2i(0), dims - 1), 0).xy;
    let heat = (FULL - n.x) * select(1.0, 0.71, k > 3);
    if (after(n.y, here.y) && heat > hottest) {
      hottest = heat;
      into = n.y;
    }
  }
  // Only the edge of a burn has to know what the film there is like.
  if (hottest > 0.0) {
    let tone = smoothstep(key.low, max(key.high, key.low + 0.05), y);
    let grain = fbm(p / 17.0, B.print);
    let speck = fbm(p / 4.5, B.print + 5.0);
    let need = (0.08 + 3.8 * grain * grain * (0.45 + 1.4 * tone)
      + 9.0 * speck * speck * speck) / max(B.speed, 0.05);
    if (hottest > need) {
      here = vec2f(FULL, into);
    }
  }
  textureStore(next, q, vec4f(here, 0.0, 0.0));
}
