// The sparks on the film (signal/staticarc.ts). A spark exposes the emulsion
// white, the light round it burns the picture to its negative, and the rest of
// the picture darkens beside it.

struct Arc {
  reach: f32,
  light: f32,
  seed: f32,
  hue: f32,
  fresh: f32,
  crooked: f32,
  thick: f32,
  frame: f32,
}

@group(0) @binding(0) var<uniform> S: Arc;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var sheet: texture_2d<f32>;
@group(0) @binding(4) var glow: texture_2d<f32>;
@group(0) @binding(5) var<storage, read> crossed: array<u32>;
@group(0) @binding(6) var outTex: texture_storage_2d<rgba8unorm, write>;

// Where a point of the sheet lies, off the grid a little, in picture pixels.
fn spot(q: vec2i) -> vec2f {
  let c = vec2f(q);
  return (c + 0.15 + 0.7 * vec2f(hashAt(c, 11.0), hashAt(c, 12.0))) * 3.0;
}

fn toLine(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let d = b - a;
  return length(p - a - d * clamp(dot(p - a, d) / max(dot(d, d), 0.001), 0.0, 1.0));
}

@compute @workgroup_size(8, 8, 1)
fn arc_face(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(outTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let p = vec2f(gid.xy) + 0.5;
  let grid = vec2i(textureDimensions(sheet));
  let uv = p / vec2f(dims);
  let live = textureSampleLevel(srcTex, samp, uv, 0.0).rgb;
  let round = textureSampleLevel(glow, samp, p / 3.0 / vec2f(grid), 0.0).x * S.light;
  var core = 0.0;
  if (round > 0.02) {
    let q = vec2i(p / 3.0);
    // A trunk can be wider than a cell. A twig never is.
    let span = select(1, 2, round * S.thick > 0.35);
    for (var y = -span; y <= span; y++) {
      for (var x = -span; x <= span; x++) {
        let c = q + vec2i(x, y);
        if (any(c < vec2i(0)) || any(c >= grid)) {
          continue;
        }
        let n = f32(crossed[c.y * grid.x + c.x]);
        if (n < 1.0) {
          continue;
        }
        let way = i32(textureLoad(sheet, c, 0).y);
        let wide = (0.35 + 0.25 * pow(n, 0.45)) * S.thick;
        let off = toLine(p, spot(c), spot(c + vec2i(way % 3, way / 3) - 1));
        core = max(core, smoothstep(wide + 0.8, wide - 0.2, off) * min(1.0, 0.35 + 0.18 * wide));
      }
    }
  }
  core *= S.light;
  let burnt = mix(live, 1.0 - live, clamp(0.6 * round, 0.0, 1.0));
  let lit = burnt * (1.0 - 0.2 * S.light) + dye(S.hue, 0.35, 0.45) * round * 1.4;
  let col = mix(lit, dye(S.hue + 0.05, 0.92, 0.12), core);
  textureStore(outTex, vec2i(gid.xy), vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0));
}
