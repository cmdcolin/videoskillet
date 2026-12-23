// The outlines a camera loop throws out of the picture while its fader is open
// (signal/burst.ts says which are on screen). Youngest first, each is cut out
// of the frame it left on by the loop's keyer, and the first one a pixel falls
// inside is the one it shows. The keyer's slicer is noisy, so an outline's edge
// is ragged and it goes to grain as it wears out.

struct Burst {
  count: u32,
  keyTrim: f32,
  grain: f32,
  detail: f32,
  frame: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
  // zoom, the grain it takes to show, hue in turns, ring layer
  laps: array<vec4f, 64>,
  // the camera's turn as a sine and a cosine
  turns: array<vec4f, 64>,
}

struct Key {
  left: vec4f,
  right: vec4f,
  mid: vec2f,
  level: f32,
  held: f32,
}

@group(0) @binding(0) var<uniform> B: Burst;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var ring: texture_2d_array<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var<storage, read> key: Key;
@group(0) @binding(5) var outTex: texture_storage_2d<rgba8unorm, write>;

const LUMA = vec3f(0.299, 0.587, 0.114);

fn yuv(c: vec3f) -> vec3f {
  let y = dot(c, LUMA);
  return vec3f(y, 0.492 * (c.b - y), 0.877 * (c.r - y));
}

fn rgb(c: vec3f) -> vec3f {
  return vec3f(c.x + 1.14 * c.z, c.x - 0.395 * c.y - 0.581 * c.z, c.x + 2.032 * c.y);
}

fn hash(a: vec3u) -> f32 {
  var v = a * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v = v ^ (v >> vec3u(16u));
  v.x += v.y * v.z;
  return f32(v.x) / 4294967295.0;
}

// How far a colour stands from the backdrop at that point across the picture.
fn standsOff(c: vec3f, x: f32) -> f32 {
  let bg = mix(key.left.xyz, key.right.xyz, clamp(x, 0.0, 1.0));
  return length((yuv(c) - bg) * vec3f(1.0, 1.6, 1.6));
}

fn was(uv: vec2f, layer: i32) -> vec3f {
  return textureSampleLevel(ring, samp, uv, layer, 0.0).rgb;
}

// Grain drawn out along the line the way tape noise is, over finer grain.
fn grainAt(p: vec2u) -> f32 {
  let f = u32(B.frame);
  let along = f32(p.x) / 2.4;
  let i = u32(along);
  let t = smoothstep(0.0, 1.0, fract(along));
  let streak = mix(hash(vec3u(i, p.y, f)), hash(vec3u(i + 1u, p.y, f)), t);
  return 0.55 * streak + 0.45 * hash(vec3u(p.x, p.y, f + 7919u));
}

@compute @workgroup_size(8, 8, 1)
fn burst(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(outTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let size = vec2f(dims);
  let uv = (vec2f(gid.xy) + 0.5) / size;
  let shape = vec2f(4.0 / 3.0, 1.0);
  let live = textureSampleLevel(srcTex, samp, uv, 0.0).rgb;
  let grain = grainAt(gid.xy);
  let level = key.level + B.keyTrim;
  var col = live;
  if (standsOff(live, uv.x) + (grain - 0.5) * 0.06 < level) {
    for (var k = 0u; k < B.count; k++) {
      let lap = B.laps[k];
      let turn = B.turns[k];
      let d = (uv - key.mid) * shape;
      let r = vec2f(d.x * turn.y - d.y * turn.x, d.x * turn.x + d.y * turn.y);
      let q = key.mid + r / shape / lap.x;
      if (any(q < vec2f(0.0)) || any(q > vec2f(1.0))) {
        continue;
      }
      let layer = i32(lap.w);
      let c = was(q, layer);
      let rough = (grain - 0.5) * B.grain * (0.25 + clamp(lap.y, 0.0, 1.0));
      if (standsOff(c, q.x) + rough < level) {
        continue;
      }
      if (grain < lap.y) {
        break;
      }
      // The keyer passes the subject's own light and shade, sharpened, and the
      // colorizer paints it.
      let y = dot(c, LUMA);
      let e = 2.5 / size;
      let edge = 2.0 * y
        - dot(was(q - vec2f(e.x, 0.0), layer), LUMA)
        - dot(was(q - vec2f(0.0, e.y), layer), LUMA);
      let lit = clamp(
        mix(0.2, 0.8, y) + B.detail * edge + (grain - 0.5) * 0.25 * B.grain,
        0.05,
        1.0,
      );
      let a = lap.z * 6.2831853;
      col = rgb(vec3f(lit, vec2f(cos(a), sin(a)) * (0.22 + 0.25 * lit)));
      break;
    }
  }
  textureStore(outTex, vec2i(gid.xy), vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0));
}
