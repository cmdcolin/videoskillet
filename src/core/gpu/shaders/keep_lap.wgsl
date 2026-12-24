// What a box put out this frame, kept for the lap that plays it back into the
// box (loose_old.wgsl, trip.wgsl).

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> laps: array<u32>;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= TAPE_WORDS) {
    return;
  }
  let n = i32(gid.x * 4u);
  let v = vec4f(src[clampIdx(n)], src[clampIdx(n + 1)], src[clampIdx(n + 2)], src[clampIdx(n + 3)]);
  laps[(P.frame % LAP_FRAMES) * TAPE_WORDS + gid.x] = toTape(v);
}
