// Copies one texture into another of a different size, for the frame ring
// (framering.ts): slot A's picture is stored at half its staged resolution, so
// two seconds of frames fit in the memory a few full-size ones would take.

@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var dstTex: texture_storage_2d<rgba8unorm, write>;

@compute @workgroup_size(8, 8, 1)
fn blit_tex(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(dstTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let uv = (vec2f(gid.xy) + 0.5) / vec2f(dims);
  textureStore(dstTex, vec2i(gid.xy), textureSampleLevel(srcTex, samp, uv, 0.0));
}
