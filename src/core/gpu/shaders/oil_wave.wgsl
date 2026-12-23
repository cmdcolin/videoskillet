// One step of the Eidophor's oil (signal/oilfilm.ts): surface tension pulls
// each cell towards its neighbours, drag slows it, and the beam's charge pulls
// it up or down where the picture has detail.

struct Oil {
  pull: f32,
  drag: f32,
  depth: f32,
  tint: f32,
  hue: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
}

@group(0) @binding(0) var<uniform> O: Oil;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
// Height of the film and how fast it is moving.
@group(0) @binding(3) var film: texture_2d<f32>;
@group(0) @binding(4) var next: texture_storage_2d<rgba16float, write>;

const TENSION = 0.45;

fn light(uv: vec2f) -> f32 {
  return dot(textureSampleLevel(srcTex, samp, uv, 0.0).rgb, vec3f(0.299, 0.587, 0.114));
}

fn height(p: vec2i, last: vec2i) -> f32 {
  return textureLoad(film, clamp(p, vec2i(0), last), 0).x;
}

@compute @workgroup_size(8, 8, 1)
fn oil_wave(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(next);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let p = vec2i(gid.xy);
  let last = vec2i(dims) - 1;
  let here = textureLoad(film, p, 0).xy;
  let around = height(p + vec2i(-1, 0), last) + height(p + vec2i(1, 0), last)
    + height(p + vec2i(0, -1), last) + height(p + vec2i(0, 1), last);
  var speed = (here.y + TENSION * (around - 4.0 * here.x)) * O.drag;
  if (O.pull > 0.0) {
    let uv = (vec2f(p) + 0.5) / vec2f(dims);
    let d = 1.2 / vec2f(dims);
    speed += O.pull * (4.0 * light(uv)
      - light(uv + vec2f(d.x, 0.0)) - light(uv - vec2f(d.x, 0.0))
      - light(uv + vec2f(0.0, d.y)) - light(uv - vec2f(0.0, d.y)));
  }
  textureStore(next, p, vec4f((here.x + speed) * 0.9995, speed, 0.0, 0.0));
}
