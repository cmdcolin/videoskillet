// The colour under each subcarrier cycle of the picture, for the one-line loop
// (line_loop.wgsl). The window is a raised cosine four cycles long, which nulls
// the luma's level and passes about 0.6 MHz of colour. Blanking and burst are
// gated out.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> comp: array<f32>;
@group(0) @binding(2) var<storage, read_write> cells: array<vec2f>;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let k = gid.x;
  let row = gid.y;
  if (k >= LINE_CELLS || row >= NLINES) {
    return;
  }
  var uv = vec2f(0.0);
  if (row >= ACTIVE_TOP && row < ACTIVE_TOP + ACTIVE_H && lineLoopOpen(k)) {
    let first = row * SPL + lineCellAt(k) - 7u;
    for (var j = 0u; j < 15u; j = j + 1u) {
      let w = 0.125 * (1.0 - cos(PI * f32(j + 1u) / 8.0));
      uv = uv + w * comp[first + j] * carrier(first + j, P.frame);
    }
  }
  cells[row * LINE_CELLS + k] = uv;
}
