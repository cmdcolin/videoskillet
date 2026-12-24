// What the deck plays, laid down on the tape every other frame for
// loose_pull.wgsl.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> tape: array<u32>;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= TAPE_WORDS) {
    return;
  }
  let n = i32(gid.x * 4u);
  let v = vec4f(src[clampIdx(n)], src[clampIdx(n + 1)], src[clampIdx(n + 2)], src[clampIdx(n + 3)]);
  tape[((P.frame / 2u) % TAPE_TRACKS) * TAPE_WORDS + gid.x] = toTape(v);
}
