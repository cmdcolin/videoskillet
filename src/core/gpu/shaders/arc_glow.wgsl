// The light the sparks throw round them (signal/staticarc.ts), on the sheet's
// own grid.

@group(0) @binding(0) var<storage, read> crossed: array<u32>;
@group(0) @binding(1) var glow: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8, 1)
fn arc_glow(@builtin(global_invocation_id) gid: vec3u) {
  let dims = vec2i(textureDimensions(glow));
  let q = vec2i(gid.xy);
  if (any(q >= dims)) {
    return;
  }
  var light = 0.0;
  for (var y = -3; y < 4; y++) {
    for (var x = -3; x < 4; x++) {
      let c = clamp(q + vec2i(x, y), vec2i(0), dims - 1);
      let n = f32(crossed[c.y * dims.x + c.x]);
      if (n > 0.0) {
        let near = exp(-length(vec2f(f32(x), f32(y))) / (0.6 + 0.16 * pow(n, 0.45)));
        light = max(light, near * min(1.0, 0.1 + 0.05 * n));
      }
    }
  }
  textureStore(glow, q, vec4f(light, 0.0, 0.0, 0.0));
}
