// The picture in the dish (signal/liquid.ts). Every point shows what the liquid
// carried there, and each dye has gone a different distance along the same path.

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
@group(0) @binding(3) var liquid: texture_2d<f32>;
@group(0) @binding(4) var outTex: texture_storage_2d<rgba8unorm, write>;

fn src(p: vec2f, size: vec2f) -> vec3f {
  return textureSampleLevel(srcTex, samp, p / size, 0.0).rgb;
}

@compute @workgroup_size(8, 8, 1)
fn liquid_face(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(outTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let size = vec2f(dims);
  let p = vec2f(gid.xy) + 0.5;
  let way = textureSampleLevel(liquid, samp, p / size, 0.0).xy;
  let seen = yuv(vec3f(
    src(p + way * (1.0 - Q.dyes), size).r,
    src(p + way, size).g,
    src(p + way * (1.0 + Q.dyes), size).b,
  ));
  let gone = length(way);
  let col = rgb(vec3f(seen.x, seen.yz * (1.0 + 1.6 * gone / (gone + 14.0))));
  textureStore(outTex, vec2i(gid.xy), vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0));
}
