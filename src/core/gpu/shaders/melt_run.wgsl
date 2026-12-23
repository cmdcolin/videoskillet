// One step of film running down the picture (signal/melt.ts). A cell holds how
// far above it the emulsion now over it started, in picture pixels.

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
@group(0) @binding(4) var next: texture_storage_2d<rgba16float, write>;

const SIZE = vec2f(754.0, 480.0);

@compute @workgroup_size(8, 8, 1)
fn melt_run(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(next);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let p = (vec2f(gid.xy) + 0.5) / vec2f(dims) * SIZE;
  let came = abs(p.y - textureLoad(film, vec2i(gid.xy), 0).x);
  let light = dot(textureSampleLevel(srcTex, samp, vec2f(p.x, came) / SIZE, 0.0).rgb, LUMA);
  // A thick string, with finer ones down its length.
  let thread = 0.6 * vnoise(vec2f(p.x / M.string, came / 90.0), M.seed)
    + 0.4 * vnoise(vec2f(p.x / 2.5, came / 60.0), M.seed + 1000.0);
  let v = M.fall * 2.6 * pow(thread, 2.2) * (0.37 + 1.33 * light);
  let was = textureSampleLevel(film, samp, (p - vec2f(0.0, v)) / SIZE, 0.0).x;
  textureStore(next, vec2i(gid.xy), vec4f((was + v) * M.keep, 0.0, 0.0, 0.0));
}
