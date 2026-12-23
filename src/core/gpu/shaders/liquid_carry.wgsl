// One step of the liquid (signal/liquid.ts). A cell holds the way back to where
// the liquid now over it started, in picture pixels, and `keep` below 1 runs it
// home.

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
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var flow: texture_2d<f32>;
@group(0) @binding(3) var liquid: texture_2d<f32>;
@group(0) @binding(4) var next: texture_storage_2d<rgba16float, write>;

const SIZE = vec2f(754.0, 480.0);

@compute @workgroup_size(8, 8, 1)
fn liquid_carry(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(next);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let uv = (vec2f(gid.xy) + 0.5) / vec2f(dims);
  let v = textureSampleLevel(flow, samp, uv, 0.0).xy * Q.push;
  let was = textureSampleLevel(liquid, samp, uv - v / SIZE, 0.0).xy;
  textureStore(next, vec2i(gid.xy), vec4f((was - v) * Q.keep, 0.0, 0.0));
}
