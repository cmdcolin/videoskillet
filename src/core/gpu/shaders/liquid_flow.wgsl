// Which way the liquid turns (signal/liquid.ts). It runs round the light and
// dark parts of the picture and round swirls of its own, and it runs along
// their contours, so it neither piles up nor thins out anywhere.

struct Liquid {
  push: f32,
  keep: f32,
  seed: f32,
  swirl: f32,
  dyes: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
}

@group(0) @binding(0) var<uniform> Q: Liquid;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var flow: texture_storage_2d<rgba16float, write>;

const SIZE = vec2f(754.0, 480.0);

fn hill(p: vec2f) -> f32 {
  var y = 0.0;
  for (var j = -1; j < 2; j++) {
    for (var i = -1; i < 2; i++) {
      let uv = (p + 8.0 * vec2f(f32(i), f32(j))) / SIZE;
      y += dot(textureSampleLevel(srcTex, samp, uv, 0.0).rgb, LUMA) / 9.0;
    }
  }
  let t = fract(Q.seed);
  let s = floor(Q.seed);
  let q = p / Q.swirl;
  let own = mix(fbm(q, 7.0 * s), fbm(q, 7.0 * s + 7.0), t * t * (3.0 - 2.0 * t));
  return 1.5 * y + 2.0 * (own - 0.5);
}

@compute @workgroup_size(8, 8, 1)
fn liquid_flow(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(flow);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let p = (vec2f(gid.xy) + 0.5) / vec2f(dims) * SIZE;
  let e = 6.0;
  let c = vec2f(
    hill(p + vec2f(0.0, e)) - hill(p - vec2f(0.0, e)),
    hill(p - vec2f(e, 0.0)) - hill(p + vec2f(e, 0.0)),
  );
  // Thick liquid: a steep slope gains little on a gentle one.
  textureStore(flow, vec2i(gid.xy), vec4f(c * 6.0 / (1.0 + 2.0 * length(c)), 0.0, 0.0));
}
