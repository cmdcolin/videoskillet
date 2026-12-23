// Melted film on the screen (signal/melt.ts). Each dye has run a different way
// down the same string.

struct Melt {
  fall: f32,
  keep: f32,
  seed: f32,
  string: f32,
  dyes: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
}

@group(0) @binding(0) var<uniform> M: Melt;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var film: texture_2d<f32>;
@group(0) @binding(4) var outTex: texture_storage_2d<rgba8unorm, write>;

@compute @workgroup_size(8, 8, 1)
fn melt_face(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(outTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let size = vec2f(dims);
  let p = vec2f(gid.xy) + 0.5;
  var ran = vec3f(0.0);
  var seen = vec3f(0.0);
  for (var i = 0; i < 3; i++) {
    // The layers do not sit exactly on top of each other.
    let at = p + vec2f(f32(i), 0.0);
    ran[i] = textureSampleLevel(film, samp, at / size, 0.0).x * (1.0 - f32(i) * M.dyes);
    // Film from above the gate runs in at the top, and it is the same scene.
    seen[i] = textureSampleLevel(srcTex, samp, vec2f(p.x, abs(p.y - ran[i])) / size, 0.0)[i];
  }
  let k = yuv(seen);
  let col = rgb(vec3f(k.x, k.yz * (1.0 + 1.6 * ran.x / (ran.x + 20.0))));
  textureStore(outTex, vec2i(gid.xy), vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0));
}
