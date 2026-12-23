// One step of finding the easiest way across the sheet (signal/staticarc.ts):
// a point is reached through whichever neighbour makes it cheapest. The cost is
// worked out from the neighbours alone, so it can rise as the sheet changes.

@group(0) @binding(0) var sheet: texture_2d<f32>;
@group(0) @binding(1) var next: texture_storage_2d<rgba16float, write>;

const FAR = 20000.0;

@compute @workgroup_size(8, 8, 1)
fn arc_path(@builtin(global_invocation_id) gid: vec3u) {
  let dims = vec2i(textureDimensions(next));
  let q = vec2i(gid.xy);
  if (any(q >= dims)) {
    return;
  }
  let here = textureLoad(sheet, q, 0);
  if (here.w > 0.5) {
    textureStore(next, q, vec4f(0.0, 4.0, here.zw));
    return;
  }
  var best = vec2f(FAR, 4.0);
  for (var k = 0; k < 9; k++) {
    let way = vec2i(k % 3, k / 3) - 1;
    let n = q + way;
    if (k == 4 || any(n < vec2i(0)) || any(n >= dims)) {
      continue;
    }
    let cost = textureLoad(sheet, n, 0).x + here.z * length(vec2f(way));
    if (cost < best.x) {
      best = vec2f(cost, f32(k));
    }
  }
  textureStore(next, q, vec4f(best, here.zw));
}
