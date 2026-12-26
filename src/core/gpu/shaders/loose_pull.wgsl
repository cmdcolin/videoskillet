// The tape pulled past the drum (signal/loosetape.ts).
//
// One sweep of the heads crosses many tracks, and each track is another moment.
// While a head straddles two of them it hears both FM carriers. The limiter
// keeps the stronger, and where they are level it slips from one to the other,
// which comes out as clicks and fringes along the tear.
//
// One thread a line, walking at twice the raster's rate. It starts in the line
// before so that its filters have settled by the first sample, which is why it
// reads a copy.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;
@group(0) @binding(3) var<storage, read> tape: array<u32>;

const LEAD = 48u;
// How far the head's sense of where it is wanders from line to line, tracks.
const RAGGED = 1.0;
const LOSS = 0.3;

// Sample i as recorded k tracks ago. A track recorded an odd number of frames
// ago has its subcarrier upside down, which two samples puts right.
//
// The deck strips the sync off a track that starts late and puts its own on in
// time, so the set keeps its lock and the picture slides under it. What slides
// in from the side is the gap between two lines, with the old burst still in it.
fn track(k: i32, i: i32) -> f32 {
  if (k <= 0 || P.looseTracks < 1.0) {
    return src[clampIdx(i)];
  }
  let back = min(k, i32(P.looseTracks));
  let slot = (P.frame / 2u + TAPE_TRACKS - u32(back)) % TAPE_TRACKS;
  let here = clampIdx(i);
  let s = here % SPL;
  let row = here / SPL;
  let slides = P.looseSkew > 0.0 && s >= ACTIVE_START && s < ACTIVE_START + ACTIVE_W && row >= ACTIVE_TOP && row < ACTIVE_TOP + ACTIVE_H;
  let j = wrapIdx(i - select(0, k * i32(P.looseSkew), slides) - 2 * i32(P.frame % 2u));
  if (slides && (j % SPL < SYNC_LEN || j / SPL < ACTIVE_TOP)) {
    return 0.0;
  }
  return offTape(tape[slot * TAPE_WORDS + j / 4u], j);
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let row = gid.x;
  if (row >= NLINES) {
    return;
  }
  let seed = pcg(P.frame * 2654435761u + row * 7919u + 0x7a31u);
  let start = i32(row * SPL) - i32(LEAD);
  let edge = RAGGED * (rand01(seed ^ 3u) - 0.5);
  var a = vec2f(0.0);
  var b = vec2f(0.0);
  var ear = earRest();
  var was = -1;
  for (var j = 0u; j < SPL + LEAD; j = j + 1u) {
    let i = start + i32(j);
    let y = (f32(row) + f32(j) / f32(SPL) - f32(ACTIVE_TOP)) / f32(ACTIVE_H);
    let at = max(P.loosePull * abs(y - P.looseAt) + edge, 0.0);
    let k = i32(floor(at));
    // The head has moved on a track, so the carrier it was coming to is the one
    // it is on, and goes on from where it was.
    if (was >= 0 && k > was) {
      a = b;
    } else if (k < was) {
      b = a;
    }
    was = k;
    let f = at - f32(k);
    let near = (track(k, i) - DISH_MID) / DISH_SWING;
    let far = (track(k + 1, i) - DISH_MID) / DISH_SWING;
    var sum = 0.0;
    for (var half = 0u; half < 2u; half = half + 1u) {
      a = tapeStep(a, near);
      b = tapeStep(b, far);
      let r = pcg(seed ^ (2u * j + half));
      let z = (1.0 - f) * exp(-LOSS * a.x) * cis(a.y) + f * exp(-LOSS * b.x) * cis(b.y);
      ear = earStep(ear, z + TAPE_HISS * vec2f(gauss(r), gauss(r ^ 0x5bd1u)));
      sum = sum + 0.5 * ear.heard;
    }
    if (j >= LEAD) {
      dst[row * SPL + j - LEAD] = clamp(DISH_MID + DISH_SWING * sum, TAPE_LO, TAPE_HI);
    }
  }
}
