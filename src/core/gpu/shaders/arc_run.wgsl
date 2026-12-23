// The sparks run home (signal/staticarc.ts). Each starts at a point of its own
// and follows the cheapest way back to an outline, and every point counts the
// sparks that crossed it.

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
@group(0) @binding(1) var sheet: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> crossed: array<atomic<u32>>;

// What the longest spark can cost.
const LONGEST = 60.0;

@compute @workgroup_size(64)
fn arc_run(@builtin(global_invocation_id) gid: vec3u) {
  let dims = vec2i(textureDimensions(sheet));
  let n = vec2f(f32(gid.x), 1.0);
  var q = vec2i(vec2f(hashAt(n, 1.0), hashAt(n, 2.0)) * vec2f(dims - 1));
  if (textureLoad(sheet, q, 0).x > LONGEST * S.reach) {
    return;
  }
  // While the sheet is changing two points can each lead to the other, so a
  // spark stops where the way home stops getting cheaper.
  var left = LONGEST + 1.0;
  for (var k = 0; k < 220; k++) {
    let here = textureLoad(sheet, q, 0);
    if (here.w > 0.5 || here.x >= left) {
      break;
    }
    left = here.x;
    atomicAdd(&crossed[q.y * dims.x + q.x], 1u);
    let way = i32(here.y);
    q = clamp(q + vec2i(way % 3, way / 3) - 1, vec2i(0), dims - 1);
  }
}
