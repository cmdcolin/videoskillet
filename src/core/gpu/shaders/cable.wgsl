// The program bus's cable to the set: the loose plug (prelude `connectorAt`),
// the swapped pair and the termination. It is the last run before the set's
// terminator, so it carries everything ahead of it, the deck's display and the
// outboard enhancer included.
//
// The termination's echo is the cable's own output five samples back. A
// workgroup's first samples reach into the one before it, so the pass reads a
// copy of the line rather than the buffer it writes.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;

// The flip negates the whole waveform, sync tips and burst included, unlike the
// encoder's invert, which reflects the active picture alone. The set's sync
// separator latches onto the wrong level, so the picture tears and rolls while
// the colours invert.
fn cableAt(n: u32) -> f32 {
  let v = connectorAt(src[n], n / SPL, n, P.frame, P.lastGen, P.connectorGlitch, P.connectorMode);
  return mix(v, -v, P.polarityFlip);
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let s = gid.x;
  let row = gid.y;
  if (s < SPL && row < NLINES) {
    let n = row * SPL + s;
    var echo = 0.0;
    if (P.termination > 0.0) {
      echo = cableAt(clampIdx(i32(n) - 5));
    }
    dst[n] = terminate(cableAt(n), P.termination, echo);
  }
}
