// The one-line loop's colour, put on the subcarrier in place of the colour that
// went in. Detail finer than the loop carries stays as it was.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> cells: array<vec2f>;
@group(0) @binding(2) var<storage, read_write> comp: array<f32>;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let s = gid.x;
  let row = gid.y;
  if (s < ACTIVE_START || s >= ACTIVE_START + ACTIVE_W
    || row < ACTIVE_TOP || row >= ACTIVE_TOP + ACTIVE_H) {
    return;
  }
  let at = 0.25 * f32(s - lineCellAt(0u));
  let i = row * LINE_CELLS + u32(at);
  let n = row * SPL + s;
  comp[n] = comp[n] + dot(mix(cells[i], cells[i + 1u], fract(at)), carrier(n, P.frame));
}
