// The deck display chip's horizontal sync separator. It clamps each line on
// its sync tip, slices halfway up to blanking, and reports where that line's
// sync edge fell against house timing, to a fraction of a sample. Tape
// time-base error, head-switch skew and noise on the edge all move it, and
// `osd` starts that line's dot clock there. A line with no tip deeper than
// MIN_TIP has no edge to find, and the chip runs on house timing.
//
// It reads the signal before `osd` writes into it, which is why it is a pass of
// its own: a line's edge can sit in the tail of the line above it.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> comp: array<f32>;
@group(0) @binding(2) var<storage, read_write> edges: array<f32>;

const MIN_TIP = -10.0;
const REACH = 160;
const NONE = 0xffffffffu;
const OSD_SYNC_WG = 64u;

var<workgroup> nearest: atomic<u32>;
var<workgroup> tips: array<f32, OSD_SYNC_WG>;

@compute @workgroup_size(OSD_SYNC_WG, 1, 1)
fn main(
  @builtin(workgroup_id) wid: vec3u,
  @builtin(local_invocation_index) lid: u32,
) {
  let row = wid.y;
  if (!osdInBand(row, osdDotRow(row, P.osdY, P.osdSize))) {
    return;
  }
  if (lid == 0u) {
    atomicStore(&nearest, NONE);
  }
  var tip = 0.0;
  for (var k = i32(lid) - REACH; k < REACH; k = k + i32(OSD_SYNC_WG)) {
    tip = min(tip, comp[clampIdx(i32(row * SPL) + k)]);
  }
  tips[lid] = tip;
  workgroupBarrier();
  for (var i = 0u; i < OSD_SYNC_WG; i = i + 1u) {
    tip = min(tip, tips[i]);
  }
  let slice = 0.5 * (tip + IRE_BLANK);
  if (tip < MIN_TIP) {
    for (var k = i32(lid) - REACH; k < REACH; k = k + i32(OSD_SYNC_WG)) {
      let n = i32(row * SPL) + k;
      if (n >= 1 && n < i32(BUF_LEN) && comp[n - 1] > slice && comp[n] <= slice) {
        atomicMin(&nearest, (u32(abs(k)) << 9u) | u32(k + REACH));
      }
    }
  }
  workgroupBarrier();
  if (lid == 0u) {
    let found = atomicLoad(&nearest);
    var edge = 0.0;
    if (found != NONE) {
      let k = i32(found & 511u) - REACH;
      let n = i32(row * SPL) + k;
      let before = comp[n - 1];
      edge = f32(k) - 0.5 + (before - slice) / (before - comp[n]);
    }
    edges[row] = edge;
  }
}
