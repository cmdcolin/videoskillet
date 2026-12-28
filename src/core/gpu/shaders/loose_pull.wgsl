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
// How many frames a line keeps its share of that where the strips differ in place
// or in hue. Drawn afresh every frame, the seam between two of them flashed.
// Strips that wait for the kick keep it until the kick.
const RAGGED_FRAMES = 30.0;
const LOSS = 0.3;
// A track holds its place, then slips to another over the last part of this
// many frames, each on its own time.
const HOLD_FRAMES = 90.0;
const SLIP_FROM = 0.8;
// The share of the tracks that slip on each kick, where they wait for one. The
// others hold, so the picture keeps some of itself across the kick.
const SLIPS = 0.6;
// How many lines the deck's servo takes to swing most of the way onto a track.
const SWING_LINES = 7.0;

// The tracks above the present and below it are different ones.
fn trackId(k: i32, above: bool) -> u32 {
  return pcg(u32(k) * 2654435761u + select(0u, 7919u, above));
}

fn drawn(id: u32, turn: u32) -> f32 {
  return rand01(pcg(id ^ (turn * 40961u)));
}

// Where track k sits on its own, of -0.5 to 0.5. The present stays where it is.
fn placeOf(k: i32, above: bool) -> f32 {
  if (k <= 0) {
    return 0.0;
  }
  let id = trackId(k, above);
  if (P.looseTurn >= 0.0) {
    let own = rand01(id);
    let was = u32(floor(max(P.looseTurn - 1.0, 0.0) * SLIPS + own));
    let now = u32(floor(P.looseTurn * SLIPS + own));
    return mix(drawn(id, was), drawn(id, now), P.looseSlide) - 0.5;
  }
  let t = f32(P.frame) / HOLD_FRAMES + rand01(id);
  let turn = u32(floor(t));
  return mix(drawn(id, turn), drawn(id, turn + 1u), smoothstep(SLIP_FROM, 1.0, fract(t))) - 0.5;
}

// The samples a tinted track starts late by, each a quarter turn of hue. The set
// takes its colour reference from the burst the deck puts on in time, so the
// whole strip keeps one wrong hue. The three take turns down the tape, so two
// tinted strips side by side never share one.
fn tintOf(k: i32, above: bool) -> i32 {
  if (k <= 0 || P.looseTint <= 0.0) {
    return 0;
  }
  let id = pcg(trackId(k, above) ^ 0x7197u);
  return select(0, 1 + (k + select(0, 1, above)) % 3, rand01(id) < P.looseTint);
}

// How late track k starts with the heads `at` tracks out, in whole subcarrier
// cycles so that its hue holds, and past them by its tint. The heads come onto it from the track before,
// and the servo is still where that one had it.
fn startOf(k: i32, at: f32, above: bool) -> i32 {
  var late = f32(max(k, 0)) * P.looseSkew;
  if (P.looseUneven > 0.0) {
    let onto = select(at - f32(k), f32(k) + 1.0 - at, above);
    let lines = max(onto, 0.0) * f32(ACTIVE_H) / P.loosePull;
    let last = placeOf(select(k - 1, k + 1, above), above);
    late = late + P.looseUneven * mix(placeOf(k, above), last, exp(-lines / SWING_LINES));
  }
  return 4 * i32(round(0.25 * late)) + tintOf(k, above);
}

// Sample i as recorded k tracks ago. A track recorded an odd number of frames
// ago has its subcarrier upside down, which two samples puts right.
//
// The deck strips the sync off a track that starts late or early and puts its own
// on in time, so the set keeps its lock and the picture slides under it. What slides
// in from the side is the gap between two lines, with the old burst still in it.
fn track(k: i32, i: i32, start: i32) -> f32 {
  let here = clampIdx(i);
  if (P.looseTracks < 1.0 || (k <= 0 && start == 0)) {
    return src[here];
  }
  let s = here % SPL;
  let row = here / SPL;
  let slides = start != 0 && s >= ACTIVE_START && s < ACTIVE_START + ACTIVE_W && row >= ACTIVE_TOP && row < ACTIVE_TOP + ACTIVE_H;
  let turn = select(0, 2 * i32(P.frame % 2u), k > 0);
  let j = wrapIdx(i - select(0, start, slides) - turn);
  if (slides && (j % SPL < SYNC_LEN || j / SPL < ACTIVE_TOP)) {
    return 0.0;
  }
  if (k <= 0) {
    return src[j];
  }
  let back = min(k, i32(P.looseTracks));
  let slot = (P.frame / 2u + TAPE_TRACKS - u32(back)) % TAPE_TRACKS;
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
  var wander = seed ^ 3u;
  if (P.looseUneven > 0.0 || P.looseTint > 0.0) {
    let own = pcg(row * 7919u);
    let held = select(f32(P.frame) / RAGGED_FRAMES + rand01(own), P.looseTurn, P.looseTurn >= 0.0);
    wander = own ^ pcg(u32(held));
  }
  let edge = RAGGED * (rand01(wander) - 0.5);
  var a = vec2f(0.0);
  var b = vec2f(0.0);
  var ear = earRest();
  var was = -1;
  var startNear = 0;
  var startFar = 0;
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
    if (k != was) {
      let above = y < P.looseAt;
      startNear = startOf(k, at, above);
      startFar = startOf(k + 1, at, above);
    }
    was = k;
    let f = at - f32(k);
    let near = (track(k, i, startNear) - DISH_MID) / DISH_SWING;
    let far = (track(k + 1, i, startFar) - DISH_MID) / DISH_SWING;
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
