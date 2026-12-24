// A tape recorded over with its erase head off (signal/loosetape.ts).
//
// The head hears the new recording and what was already there, both of them FM,
// and the limiter keeps the stronger. Bright picture magnetises the tape harder
// here, so light beats dark whichever is older. What comes out is recorded over
// the same stretch, so every lap leaves the light standing where it was.
//
// One thread a line, from the line before, reading a copy like loose_pull.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;
@group(0) @binding(3) var<storage, read> laps: array<u32>;

const LEAD = 48u;
const BRIGHT_WINS = 1.5;
// What each lap loses, and the level it fades toward.
const WORN = 0.1;
const DARK = 7.5;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let row = gid.x;
  if (row >= NLINES) {
    return;
  }
  let seed = pcg(P.frame * 2654435761u + row * 7919u + 0x7a31u);
  let base = u32(P.looseSlot) * TAPE_WORDS;
  let start = i32(row * SPL) - i32(LEAD);
  let lit = row >= ACTIVE_TOP && row < ACTIVE_TOP + ACTIVE_H;
  var a = vec2f(0.0);
  var b = vec2f(0.0);
  var ear = earRest();
  for (var j = 0u; j < SPL + LEAD; j = j + 1u) {
    let i = start + i32(j);
    let n = wrapIdx(i - i32(P.looseBack));
    let shown = j >= LEAD + ACTIVE_START && j < LEAD + ACTIVE_START + ACTIVE_W;
    let old = offTape(laps[base + n / 4u], n);
    let fresh = (src[clampIdx(i)] - DISH_MID) / DISH_SWING;
    let worn = (select(old, mix(old, DARK, WORN), shown) - DISH_MID) / DISH_SWING;
    var sum = 0.0;
    for (var half = 0u; half < 2u; half = half + 1u) {
      a = tapeStep(a, fresh);
      b = tapeStep(b, worn);
      let r = pcg(seed ^ (2u * j + half));
      let z = exp(BRIGHT_WINS * a.x) * cis(a.y) + P.looseOld * exp(BRIGHT_WINS * b.x) * cis(b.y);
      ear = earStep(ear, z + TAPE_HISS * vec2f(gauss(r), gauss(r ^ 0x5bd1u)));
      sum = sum + 0.5 * ear.heard;
    }
    if (j >= LEAD) {
      let out = row * SPL + j - LEAD;
      // Sync and burst are wiped with a head of their own, until that goes too.
      let wiped = P.looseRoll < 0.5 && !(shown && lit);
      dst[out] = select(clamp(DISH_MID + DISH_SWING * sum, TAPE_LO, TAPE_HI), src[out], wiped);
    }
  }
}
