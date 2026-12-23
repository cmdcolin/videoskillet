// The copy coming off the glass (signal/copier.ts). A line belongs to the last
// pass of the lamp that crossed it, shows the picture as it was then, and is
// printed in that pass's ink until the ink wears off.

struct Copier {
  count: f32,
  sweep: f32,
  ink: f32,
  grain: f32,
  frame: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
  // Seconds since the pass set off, and the hue of its ink in turns.
  passes: array<vec4f, 4>,
  // The frame of the ring each slice of each pass holds, four to a vector.
  slices: array<vec4f, 32>,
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

@group(0) @binding(0) var<uniform> C: Copier;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var ring: texture_2d_array<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var<storage, read> key: Key;
@group(0) @binding(5) var outTex: texture_storage_2d<rgba8unorm, write>;

const SLICES = 32.0;
// Seconds the lamp lights a line for.
const LAMP = 0.006;

@compute @workgroup_size(8, 8, 1)
fn copier(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(outTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let p = vec2f(gid.xy);
  let uv = (p + 0.5) / vec2f(dims);
  let live = textureSampleLevel(srcTex, samp, uv, 0.0).rgb;
  var col = live;
  var lamp = 0.0;
  var printed = false;
  for (var k = 0u; k < u32(C.count); k++) {
    let since = C.passes[k].x - uv.y * C.sweep;
    let lit = since / LAMP;
    lamp += exp(-lit * lit);
    if (since < 0.0 || printed) {
      continue;
    }
    printed = true;
    let hue = C.passes[k].y;
    // Toner grain belongs to the sheet, so it holds still.
    let toner = hashAt(p, 40.0 * hue) - 0.5;
    let left = 1.0 - smoothstep(0.6 * C.ink, C.ink, since + 0.12 * toner);
    if (left <= 0.0) {
      continue;
    }
    let slice = k * 32u + u32(clamp(uv.y * SLICES, 0.0, SLICES - 1.0));
    let was = textureSampleLevel(ring, samp, uv, i32(C.slices[slice / 4u][slice % 4u]), 0.0).rgb;
    let tone = clamp((dot(was, LUMA) - key.low) / max(key.high - key.low, 0.1), 0.0, 1.0);
    let paper = clamp((tone - 0.5 + C.grain * toner) * 3.0 + 0.5, 0.0, 1.0);
    let copy = mix(dye(hue + 0.45, 0.12, 0.22), dye(hue, 0.62, 0.46), paper);
    col = mix(live, copy, left);
  }
  col += lamp * vec3f(0.75, 0.95, 0.85);
  textureStore(outTex, vec2i(gid.xy), vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0));
}
