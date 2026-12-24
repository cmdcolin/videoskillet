// A switch thrown by the picture, with its own output on its second input
// (signal/loosetape.ts).
//
// The box is meant to count sync pulses. Its slicer is set too high up the
// signal, so every edge in the picture counts as one and throws the switch over
// to what the switch put out a lap ago. The outlines of the subject are inside
// that already, so they nest. With tripSelf up the slicer hears its own output
// as well, and the edges it makes throw it again.
//
// One thread a line, because where the switch is depends on every edge before.
// It reads a copy, which leaves the slicer's trailing aperture unswitched.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> comp: array<f32>;
@group(0) @binding(3) var<storage, read> laps: array<u32>;

// The slicer's aperture, two subcarrier cycles, which holds no colour.
const APERTURE = 8u;
// The least the switch rests between throws, samples.
const REST = 12u;
const SLACK = 3.0;
// Two decks' FM carriers never meet in phase, so the discriminator clicks at
// every throw. The click's height in IRE and what is left of it a sample later.
const CLICK = 84.0;
const CLICK_LEFT = 0.72;

fn own(i: u32) -> f32 {
  let n = wrapIdx(i32(i) - i32(P.tripBack));
  return offTape(laps[u32(P.tripSlot) * TAPE_WORDS + n / 4u], n);
}

fn hear(i: u32) -> f32 {
  if (P.tripSelf <= 0.0) {
    return src[i];
  }
  return mix(src[i], own(i), P.tripSelf);
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= ACTIVE_H) {
    return;
  }
  let row = ACTIVE_TOP + gid.x;
  let start = row * SPL + ACTIVE_START;
  let seed = pcg(row * 7919u + P.frame * 104729u);
  let level = P.tripLevel + 0.5 * P.tripNoise * gauss(seed);
  var sum = 0.0;
  for (var s = 0u; s < APERTURE; s = s + 1u) {
    sum = sum + hear(start + s);
  }
  var up = sum > level * f32(APERTURE);
  var thrown = false;
  var last = 0u;
  var click = 0.0;
  var hiss = 0.0;
  // The noise changes in dashes, which start somewhere of their own on each
  // line so that they stand in no columns.
  var dash = 0xffffffffu;
  for (var s = 0u; s < ACTIVE_W; s = s + 1u) {
    let n = start + s;
    if (s >= APERTURE) {
      sum = sum + hear(n) - hear(n - APERTURE);
      let d = (s + seed % 97u) / 12u;
      if (d != dash) {
        dash = d;
        hiss = P.tripNoise * gauss(seed ^ (d * 2654435761u));
      }
      let over = sum / f32(APERTURE) + hiss - level;
      if ((over > select(SLACK, -SLACK, up)) != up) {
        up = !up;
        if (s - last >= REST) {
          last = s;
          thrown = !thrown;
          click = CLICK * (2.0 * rand01(pcg(seed ^ s)) - 1.0);
        }
      }
    }
    let y = select(src[n], own(n), thrown);
    comp[n] = clamp(y + click, -20.0, 140.0);
    click = click * CLICK_LEFT;
  }
}
