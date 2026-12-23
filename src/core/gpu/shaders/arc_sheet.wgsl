// The sheet the sparks cross, laid out afresh every frame (signal/staticarc.ts).
// A point holds what it costs to reach, which neighbour that way leads to, its
// own resistance and whether it is on an outline of the subject, where the
// charge sits.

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

@group(0) @binding(0) var<uniform> S: Arc;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var<storage, read> key: Key;
@group(0) @binding(4) var sheet: texture_2d<f32>;
@group(0) @binding(5) var next: texture_storage_2d<rgba16float, write>;

const SIZE = vec2f(754.0, 480.0);
const FAR = 20000.0;

// How far the picture stands from its backdrop round a point. Film grain
// averages out over the nine readings, so it leaves no outlines of its own.
fn stands(uv: vec2f) -> f32 {
  let bg = mix(key.left.xyz, key.right.xyz, uv.x);
  var off = 0.0;
  for (var k = 0; k < 9; k++) {
    let at = uv + 6.0 * vec2f(f32(k % 3) - 1.0, f32(k / 3) - 1.0) / SIZE;
    let c = yuv(textureSampleLevel(srcTex, samp, at, 0.0).rgb);
    off += length((c - bg) * vec3f(1.0, 1.6, 1.6)) / 9.0;
  }
  return off;
}

@compute @workgroup_size(8, 8, 1)
fn arc_sheet(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(next);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let q = vec2f(gid.xy);
  let uv = (q + 0.5) / vec2f(dims);
  // The line where the subject starts, one point wide.
  var least = 9.0;
  for (var k = 0; k < 4; k++) {
    let a = f32(k) * TAU / 4.0;
    least = min(least, stands(uv + 4.0 * vec2f(cos(a), sin(a)) / SIZE));
  }
  let outline = stands(uv) >= key.level && least < key.level;
  let s = floor(S.seed);
  let r = mix(hashAt(q, s), hashAt(q, s + 1.0), smoothstep(0.0, 1.0, fract(S.seed)));
  let had = textureLoad(sheet, vec2i(gid.xy), 0).xy;
  let cost = select(select(had.x, FAR, S.fresh > 0.5), 0.0, outline);
  textureStore(next, vec2i(gid.xy), vec4f(cost, had.y, 0.25 + S.crooked * r * r * r, f32(outline)));
}
