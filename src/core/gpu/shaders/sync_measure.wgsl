// Sync separator, measurement half: one workgroup per line hunts the falling
// sync edge near the expected line start and samples the gated sync depth
// (tip vs back porch) and the mid-line level (broad-pulse detection for
// vertical lock). The flywheel PLL in sync.wgsl consumes these per-line
// measurements; only that tiny recurrence stays serial.
//
// The 64 lanes of a line's workgroup share its two long scans, the edge hunt
// and the deepest excursion, and lane 0 reduces what they found and takes the
// few short measurements. One lane walking a whole line costs about 300 ns a
// step on a GCN card, however little the step does.
//
// Two vec4 per line:
// measure[2*row]     = (edge sample or -1000 if not found, porch - tip depth
//                       at the found edge, or for the AC-coupled separator
//                       the level ahead of the IF gain at the AGC's key,
//                       mean active-picture level (beam load), the fraction
//                       of the line the separator passes as sync)
// measure[2*row + 1] = (deepest excursion inside active video, separated
//                       sync's first harmonic re and im, separated sync's
//                       total width in samples) — the first is
//                       what the peak detector in sync.wgsl charges to,
//                       post-IF-gain, and the harmonic is what the flywheel's
//                       phase comparator integrates
//
// The slicer sits halfway down to the peak the separator has been charging to,
// the way a peak-detecting separator's does, rather than at a fixed level.
// With the fixed slicer, nominal sync is the floor of that peak, so on any line
// whose picture stays above blanking the slice is the -20 IRE it always was. A
// line arriving negated has its old peak whites as the deepest thing on it, and
// the slice follows them down into the picture, where the set then finds its
// "sync". The peak slicer (syncSlicer 1) has no floor and charges to the whole
// line, sync interval included, so it follows a tip a scrambler has lifted
// toward blanking and locks to it. Its reference never rises above blanking,
// so a tip the carrier scrambler has lifted above picture black is out of its
// reach. Its gate is the narrow window round the expected line start while the
// flywheel is locked, and the whole line once it has lost the pulses.
//
// The AC-coupled separator (syncSlicer 2) clips a fixed 10 IRE above the level
// its coupling capacitor has charged to, with no ceiling on that level, so it
// slices at -30 IRE on a clean line. Its edge hunt only counts pulses for the
// gate. What moves the oscillator is the flywheel's phase
// comparator, which multiplies the whole separated line by a reference at the
// oscillator's phase, so a pulse anywhere on the line pulls according to how
// far it sits from the oscillator. The comparator's reference is a sinusoid at
// line rate, so all it needs from a line is the first harmonic of the
// separated waveform and its width. On a carrier-scrambled line the deepest
// thing is dark picture, so the separator passes the picture's dark areas and
// the oscillator is dragged toward them. 20 IRE above the charged level passed
// every shadow on the carnival clip and tore the picture past recognition.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> comp: array<f32>;
@group(0) @binding(2) var<storage, read> timing: array<f32>;
@group(0) @binding(3) var<storage, read_write> measure: array<vec4f>;

const SLICE = -20.0; // IRE slicing level on nominal sync
const AC_SLICE_ABOVE_PEAK = 10.0;
// half the clipped transistor's turn-on, in IRE, so noise on a dark area
// dithers the separated output instead of flipping it
const AC_SLICE_SOFT = 3.0;

// The separator taps video after the IF stage, inside the AGC loop — so the
// receiver's gain reaches sync stability, not just brightness. A dim
// double-terminated feed relocks as the gain ramps; hum-mod gain pumping
// genuinely breathes the horizontal lock. Last frame's gain, which is the lag
// a real AGC's time constant gives; identity while the agc control is 0.
fn separatorGain() -> f32 {
  return ifGain(timing[AGC_GAIN], P.agc);
}

fn levelAt(n: i32) -> f32 {
  // small boxcar lowpass, the sync separator's RC filter
  var acc = 0.0;
  for (var k = -2; k <= 2; k = k + 1) {
    acc = acc + comp[clampIdx(n + k)];
  }
  return acc / 5.0 * separatorGain();
}

const LANES = 64u;
const NO_EDGE = 100000;
var<workgroup> laneEdge: array<i32, LANES>;
var<workgroup> laneMin: array<f32, LANES>;
var<workgroup> laneSeparated: array<vec3f, LANES>;

@compute @workgroup_size(LANES, 1, 1)
fn main(
  @builtin(workgroup_id) wid: vec3u,
  @builtin(local_invocation_id) lid: vec3u,
) {
  let row = wid.y;
  let base = i32(row * SPL);

  // The peak detector's reference: the tip level the separator has been
  // measuring (or the deepest excursions it can find, once it has lost lock).
  // Fresh state reads as nominal sync.
  let peak = P.syncSlicer > 0.5;
  let acCoupled = P.syncSlicer > 1.5;
  // Only the AC-coupled separator's reference rises above blanking, and the
  // other two must not inherit one on the frame after a switch away from it.
  var tipRef = timing[TIP_LEVEL];
  if (tipRef == 0.0) {
    tipRef = IRE_SYNC;
  }
  tipRef = select(min(tipRef, -1.0), tipRef, acCoupled);
  let slice = select(select(min(0.5 * tipRef, SLICE), 0.5 * tipRef, peak), tipRef + AC_SLICE_ABOVE_PEAK, acCoupled);
  let gateEnd = select(GATE_NARROW, i32(SPL) - 40, timing[GATE_WIDE] >= GATE_OPEN_FRAMES);

  // Hunt for the falling edge through the slice, from just ahead of the
  // expected line start to wherever the gate closes. Each lane hunts its own
  // stretch of the gate and the earliest edge any of them found is the line's.
  let chunk = (gateEnd + 29 + i32(LANES) - 1) / i32(LANES);
  let huntFrom = -29 + i32(lid.x) * chunk;
  let huntTo = min(huntFrom + chunk, gateEnd);
  var first = NO_EDGE;
  var prev = levelAt(base + huntFrom - 1);
  for (var s = huntFrom; s < huntTo; s = s + 1) {
    let cur = levelAt(base + s);
    if (prev >= slice && cur < slice) {
      first = s;
      break;
    }
    prev = cur;
  }
  laneEdge[lid.x] = first;

  // The deepest excursion the peak detector charges to: inside active video for
  // the fixed slicer, whose floor stands in for the tip, and the whole line for
  // the peak slicer, which has to see the tip itself. Coarse stride: the
  // separator's RC filter is already five samples wide.
  // Lane l takes every 64th tap from the l-th, and the AC-coupled separator's
  // harmonic is summed per lane and then across lanes.
  let lineFrom = select(i32(ACTIVE_START), 0, peak);
  let span = select(i32(ACTIVE_W), i32(SPL), peak);
  var lowest = 1000.0;
  var laneSum = vec3f(0.0);
  for (var i = i32(lid.x); i * 4 < span; i = i + i32(LANES)) {
    let level = levelAt(base + lineFrom + i * 4);
    lowest = min(lowest, level);
    if (acCoupled) {
      let separated = clamp(0.5 + (slice - level) / (2.0 * AC_SLICE_SOFT), 0.0, 1.0);
      let theta = 2.0 * PI * f32(lineFrom + i * 4) / f32(SPL);
      laneSum = laneSum + vec3f(4.0 * separated * vec2f(cos(theta), sin(theta)), 4.0 * separated);
    }
  }
  laneMin[lid.x] = lowest;
  laneSeparated[lid.x] = laneSum;
  workgroupBarrier();
  if (lid.x != 0u) {
    return;
  }

  var firstEdge = NO_EDGE;
  var activeMin = 1000.0;
  var separatedSum = vec3f(0.0);
  for (var l = 0u; l < LANES; l = l + 1u) {
    firstEdge = min(firstEdge, laneEdge[l]);
    activeMin = min(activeMin, laneMin[l]);
    separatedSum = separatedSum + laneSeparated[l];
  }
  var edge = -1000.0;
  if (firstEdge != NO_EDGE) {
    edge = f32(firstEdge);
  }

  // gated depth: sample mid-tip and back porch relative to the found edge
  var depth = 0.0;
  if (edge > -999.0) {
    let tip = levelAt(base + i32(edge) + 20);
    let porch = levelAt(base + i32(edge) + i32(SYNC_LEN) + 8);
    depth = porch - tip;
  }
  // The AC-coupled set's AGC is keyed by its own flyback, which is wherever the
  // oscillator drew this line last frame, and it measures the carrier inside
  // the key, where a tip should be. That is the detected level ahead of the IF
  // gain, so on a line the set has not locked the AGC reads the picture's
  // carrier and sets its gain from that.
  if (acCoupled) {
    depth = levelAt(base + i32(round(timing[row])) + 20) / separatorGain();
  }

  // Beam load: mean active-picture level on this line, i.e. how much current
  // this line asks the tube to draw. The deflection sag in sync.wgsl integrates
  // it — bright content physically bends the scan. Post-AGC, because the gun
  // is driven by the gain-corrected video: a pumping AGC pumps the sag too.
  var load = 0.0;
  let step = i32(ACTIVE_W / 24u);
  for (var k = 0; k < 24; k = k + 1) {
    load = load + comp[clampIdx(base + i32(ACTIVE_START) + k * step)];
  }
  load = load * separatorGain();

  // The vertical integrator: an RC on the separated sync charges for as long as
  // the line sits below the slice. A broad pulse holds sync for 85% of the line
  // and an equalizing pulse or a line sync for 7%. The integrator sees whatever
  // the separator passes, so every line is scored, and on a scrambled channel
  // the dark picture an AC-coupled separator passes charges it too. The
  // vertical interval is over twenty lines long, which is time enough for the
  // AC-coupled separator's capacitor to recharge to the interval's own levels,
  // so it slices those lines from their own deepest level and finds field
  // pulses a carrier scrambler has greyed out.
  let vertical = row < ACTIVE_TOP || row >= ACTIVE_TOP + ACTIVE_H;
  let fieldSlice = select(slice, max(slice, activeMin + AC_SLICE_ABOVE_PEAK), acCoupled && vertical);
  var duty = 0.0;
  for (var k = 0; k < 64; k = k + 1) {
    let level = levelAt(base + k * i32(SPL / 64u));
    let separated = clamp(0.5 + (fieldSlice - level) / (2.0 * AC_SLICE_SOFT), 0.0, 1.0);
    duty = duty + select(select(0.0, 1.0, level < max(slice, SLICE)), separated, acCoupled);
  }
  measure[row * 2u] = vec4f(edge, depth, load / 24.0, duty / 64.0);
  measure[row * 2u + 1u] = vec4f(activeMin, separatedSum);
}
