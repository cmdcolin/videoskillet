// The picture through the Eidophor's oil (signal/oilfilm.ts). A slope moves
// what is seen through it, blue further than red, and passes light of the hue
// that belongs to the way it leans.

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
@group(0) @binding(3) var film: texture_2d<f32>;
@group(0) @binding(4) var outTex: texture_storage_2d<rgba8unorm, write>;

fn height(uv: vec2f) -> f32 {
  return textureSampleLevel(film, samp, uv, 0.0).x;
}

@compute @workgroup_size(8, 8, 1)
fn oil_face(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(outTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let size = vec2f(dims);
  let uv = (vec2f(gid.xy) + 0.5) / size;
  let cell = 1.0 / vec2f(textureDimensions(film));
  let slope = vec2f(
    height(uv + vec2f(cell.x, 0.0)) - height(uv - vec2f(cell.x, 0.0)),
    height(uv + vec2f(0.0, cell.y)) - height(uv - vec2f(0.0, cell.y)),
  );
  let bent = slope * O.depth / size;
  let r = textureSampleLevel(srcTex, samp, uv + 0.8 * bent, 0.0).r;
  let g = textureSampleLevel(srcTex, samp, uv + bent, 0.0).g;
  let b = textureSampleLevel(srcTex, samp, uv + 1.25 * bent, 0.0).b;
  let seen = vec3f(r, g, b);
  let steep = length(slope);
  let split = O.tint * steep / (1.0 + 1.6 * steep);
  let y = dot(seen, vec3f(0.299, 0.587, 0.114));
  let through = min(split, 0.7);
  let a = atan2(slope.y, slope.x + 1e-9) + (O.hue + 0.25 * steep) * 6.2831853;
  let lit = y * through + 0.3 * split;
  let chroma = vec2f(cos(a), sin(a)) * split * (0.25 + 0.35 * y);
  let ripple = vec3f(
    lit + 1.14 * chroma.y,
    lit - 0.395 * chroma.x - 0.581 * chroma.y,
    lit + 2.032 * chroma.x,
  );
  let col = seen * (1.0 - through) + ripple;
  textureStore(outTex, vec2i(gid.xy), vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0));
}
