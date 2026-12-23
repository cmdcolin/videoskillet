// Hardware mixer feedback: the mixer's own output (last frame's degraded
// composite, one frame sync of delay) is routed back into an input bus and
// crossfaded against the live signal — no camera, no lens. A fader is a
// crossfade, not a sum, which is why hardware loops regress instead of
// whiting out. The loop delay knob is the cable length: each 70ns sample of
// delay spins fed-back hue 90 degrees per generation. Fed-back burst replaces
// part of live burst, so ACC pumping and color killer dropout at high mix are
// emergent. The output stage compresses into its rails rather than clipping.

// The keyer gates the crossfade with a slice of the signal it is watching, so
// the loop only regenerates on one side of that slice. Negative key amount
// inverts polarity. Two connectors decide what it is watching and what it
// slices: the key input is the loop return itself (self-key, the loop's own
// past drawing its own boundary) or program (the live picture carving the
// accumulation), and the acceptance angle takes the box off level and puts it
// on hue.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> prev: array<f32>;
@group(0) @binding(2) var<storage, read_write> comp: array<f32>;
// Program as the mixer had it, before this pass crossfades over it. The
// keyer's external key input and the return's Y/C split read it, and the
// pipeline refreshes it only on the frames one of them is patched in.
@group(0) @binding(3) var<storage, read> prog: array<f32>;

// The loop amplifier's output stage. A hard rail pins runaway energy into
// flat white; a real stage compresses into its rails, so past the knee the
// gain falls away smoothly and a loop above unity folds into glowing bands
// that keep their structure instead of whiting out. The compression also
// manufactures harmonics, which is what an overdriven bus genuinely does —
// more sidebands for the next lap to chew on. Identity below the knee, so a
// loop that never runs away never notices the stage is there.
fn rails(v: f32) -> f32 {
  return softRail(v, 110.0, 30.0, -50.0, 10.0);
}

// The keyer's key aperture: a 4-sample boxcar, which at 4x fsc spans one
// subcarrier cycle exactly. Summed, that nulls the chroma and leaves the
// luma; the same four taps dotted against the carrier lattice they arrived on
// are the U and V of the same sample. One aperture, both things the box can
// slice on, and no trig either way — the lattice is four unit vectors.
//
// `ext` is the key-input connector. Self reads the loop return at the delayed
// position, so the boundary is a generation old and moves with the delay;
// program reads what the mixer handed the loop this frame, so the boundary is
// now and a subject moving through the frame carves it. Both are referenced to
// the output lattice, which is what makes the delay a hue rotation the keyer
// can see rather than one it is blind to.
//
// Branched rather than selected between: `select` evaluates both arms, and the
// arm this one does not want is a read of `comp` at the neighbours of a sample
// every other invocation is about to write. `ext` is one uniform for the whole
// dispatch, so the branch is coherent and costs nothing.
struct KeyTap {
  luma: f32,
  uv: vec2f,
}

fn keyTap(at: i32, n: u32, ext: bool) -> KeyTap {
  let i0 = select(at, i32(n), ext) - 1;
  var y = 0.0;
  var uv = vec2f(0.0);
  for (var k = 0u; k < 4u; k = k + 1u) {
    var v = 0.0;
    if (ext) {
      v = prog[clampIdx(i0 + i32(k))];
    } else {
      v = prev[wrapIdx(i0 + i32(k))];
    }
    y = y + v;
    uv = uv + v * carrier(n + k + 3u, P.frame);
  }
  return KeyTap(y * 0.25, uv * 0.5);
}

// The level this card's two multiplying boxes work about. The bridge
// suppresses a carrier by subtracting it from each of its inputs, and the
// varactor pulls the delay one way for what sits under it and the other for
// what sits over, so one number decides what "no product" and "no pull" mean.
const BUS_MID = 40.0;

// Below this much chroma amplitude there is no phase to slice: a demodulator
// handed an unsaturated sample reports an essentially arbitrary angle, and a
// loop keyed on that would flicker its own territory out of noise. A bar's
// chroma on this bus runs from 31 IRE for 75% yellow to 58 for full red, so
// the 3 IRE clip sits under a tenth of the weakest bar.
const KEY_CLIP = 3.0;

fn keyGate(tap: KeyTap) -> f32 {
  if (P.cfbKeyAccept <= 0.0) {
    return smoothstep(P.cfbKeyLevel - P.cfbKeySoft, P.cfbKeyLevel + P.cfbKeySoft, tap.luma);
  }
  // A chroma keyer in the loop return instead of a luma one. Self-limiting on
  // the self-key, because the loop delay is a hue rotation: a region
  // regenerates until its own return has spun out of the wedge, stops, and
  // whatever has spun in takes the territory over. The softness knob is in IRE
  // of a 100 IRE slice, so it carries over as the same fraction of PI.
  let ang = hueGate(tap.uv, P.cfbKeyHue, P.cfbKeyAccept, P.cfbKeySoft * 0.01 * PI);
  return ang * smoothstep(KEY_CLIP, 2.0 * KEY_CLIP, length(tap.uv));
}

// Bent-enhancer resonance: the bend bridges a frequency-selective network
// across the box's feedback path, so the loop gain stays flat where the wire
// was (sync and levels ride through untouched) and rises in the band the
// network favors. Once crossfade x gain x (1 + boost) passes unity inside the
// band, the loop stops echoing the picture and self-oscillates, ringing
// standing bars and mesh over live video out of whatever content excites it.
// Windowed-cosine bandpass, normalized to unity at center so the boost knob
// reads directly as added in-band loop gain.
//
// The network is a network — one set of component values, not a different one
// per sample. Its 33 taps and its normalizer are functions of the two loop
// controls alone, so building them inside the tap loop cost 33 cos and 33 exp
// at every one of the raster's 477750 samples to arrive at the same 34 numbers
// each time. Staged per workgroup instead, the same way crt_face hoisted its
// disk taps: one thread designs the filter, everyone else reads it as plain
// coefficients — 66 transcendentals per workgroup rather than per sample.
//
// The summation order is untouched, so this is not an approximation: pixdiff
// reads max 0 against a floor of 0 over 200 frames of a live sub-unity loop,
// which is the strictest available check on this pass because a one-bit error
// would compound every lap. Worth 3.22 -> 3.06 ms/frame best-of (two dev
// servers off their own worktrees, four alternating rounds, on a look with
// this resonance and a 96-line chroma AGC lag both up). Read best-of and not
// the median: another agent's WebGPU session was on the box, and it disturbed
// whichever arm it landed on — rounds 1-2 the new one, rounds 3-4 the old —
// and the new arm won all four regardless, which is the control that makes
// the direction safe even though the magnitude is a quiet-box number.
const RES_M = 16;
const RES_TAPS = 2 * RES_M + 1;
var<workgroup> resK: array<f32, RES_TAPS>;
var<workgroup> resNorm: f32;

fn loopResonance(c0: i32) -> f32 {
  var acc = 0.0;
  for (var i = 0; i < RES_TAPS; i = i + 1) {
    acc = acc + resK[i] * prev[wrapIdx(c0 + i - RES_M)];
  }
  return acc / resNorm;
}

// Where the store is read: a whole sample index and the fraction past it. Kept
// apart because the index runs to the size of the frame, where an f32 resolves
// a 32nd of a sample, which is 3 degrees of subcarrier a lap.
struct StoreRead {
  at: i32,
  frac: f32,
}

fn storeRead(base: i32, off: f32) -> StoreRead {
  let whole = floor(off);
  return StoreRead(base + i32(whole), off - whole);
}

fn nearest(r: StoreRead) -> i32 {
  return r.at + select(0, 1, r.frac >= 0.5);
}

// `storeLuma` returns the Y/C separator's luma about sample c. Four samples at
// 4x fsc span one subcarrier cycle, so five with the end two at half weight
// null chroma too, and the window is centred on c instead of half a sample
// behind it.
fn storeLuma(c: i32) -> f32 {
  let ends = prev[wrapIdx(c - 2)] + prev[wrapIdx(c + 2)];
  return 0.25 * (0.5 * ends + prev[wrapIdx(c - 1)] + prev[wrapIdx(c)] + prev[wrapIdx(c + 1)]);
}

fn progLuma(c: i32) -> f32 {
  let ends = prog[clampIdx(c - 2)] + prog[clampIdx(c + 2)];
  return 0.25 * (0.5 * ends + prog[clampIdx(c - 1)] + prog[clampIdx(c)] + prog[clampIdx(c + 1)]);
}

@compute @workgroup_size(64, 1, 1)
fn main(
  @builtin(global_invocation_id) gid: vec3u,
  @builtin(local_invocation_id) lid: vec3u,
) {
  // Ahead of the bounds return below, because the barrier has to be reached by
  // every invocation in the workgroup and 910 samples do not divide by 64.
  let resonating = P.cfbFilterFc > 0.0 && P.cfbFilterBoost != 0.0;
  if (resonating && lid.x == 0u) {
    let sigma = mix(1.2, 8.0, clamp(P.cfbFilterQ, 0.0, 1.0));
    var g = 0.0;
    for (var i = 0; i < RES_TAPS; i = i + 1) {
      let k = i - RES_M;
      let cs = cos(2.0 * PI * P.cfbFilterFc * f32(k));
      let h = exp(-f32(k * k) / (2.0 * sigma * sigma)) * cs;
      resK[i] = h;
      g = g + h * cs;
    }
    resNorm = max(g, 0.05);
  }
  workgroupBarrier();

  let s = gid.x;
  let row = gid.y;
  if (s >= SPL || row >= NLINES) {
    return;
  }
  let n = row * SPL + s;
  // The frame store's read clock against the clock it was written at. A store
  // re-triggers its readout on the output's own line sync, so the error does
  // not accumulate down the raster — it accumulates along each line and starts
  // again at the next one, which is why this scales the sample within the line
  // and leaves the line count to the offset below.
  //
  // What makes it worth a knob is that the subcarrier is in the samples being
  // re-clocked. Read a line's samples at a rate a thousandth off and the
  // carrier comes back a thousandth off the lattice the decoder demodulates
  // against, so the phase error grows with distance from the line start: about
  // 80 degrees by the end of a line at one part in a thousand. The picture is
  // stretched and repainted at once, further round the wheel the further out it
  // sits — and the next lap re-clocks what this one wrote, so the fan of hue
  // opens further every generation. A lens cannot do this; only a clock can.
  // Run past the end of the line the read walks into the store's next line,
  // which is what a store read too slowly actually hands back. Off the top of
  // the frame it reads the bottom of the one before.
  let back = P.cfbLines * f32(SPL);
  let base = i32(n) - i32(floor(back));
  // Colour framing: a frame read back on the other subcarrier phase from the
  // one it was written on is read half a subcarrier cycle late, two samples,
  // which inverts its carrier and puts it in step with the live frame. The
  // picture moves 140 ns with it, and the keyer and resonance below read the
  // same shifted samples.
  let framing = select(0.0, 2.0, P.cfbFlip > 0.5);
  let off0 = f32(s) * P.cfbClock - P.cfbDelay - framing - fract(back);
  var pos = storeRead(base, off0);
  if (P.cfbServo != 0.0) {
    // The loop's delay trimmer replaced by a varactor hanging off the video
    // bus: the fed-back waveform tunes the very delay it is riding through.
    // Sensed through a short aperture (a control line has nothing like video
    // bandwidth), referenced to mid-video so dark and bright pull opposite
    // ways — and since a sample of delay is 90 degrees of subcarrier, the
    // picture is repainting its own hue and its own geometry at once, again
    // every generation. Sync tips are the deepest thing on the wire, so they
    // yank hardest, and once a line's pull walks its sync into the next
    // line's territory the receiver's problems compound on their own. Nothing
    // here repeats: the displacement field is the picture, and the picture is
    // the displacement field one lap later.
    var lvl = 0.0;
    let c0 = nearest(pos);
    for (var k = -8; k <= 7; k = k + 1) {
      lvl = lvl + prev[wrapIdx(c0 + k * 2)];
    }
    pos = storeRead(base, off0 - P.cfbServo * (lvl / 16.0 - BUS_MID) / 100.0);
  }
  let i0 = pos.at;
  var fb = catmull(prev[wrapIdx(i0 - 1)], prev[wrapIdx(i0)], prev[wrapIdx(i0 + 1)], prev[wrapIdx(i0 + 2)], pos.frac);
  if (P.cfbReturn > 0.5) {
    // A Y/C separator on the return and a recombiner after it, so one wire
    // comes from the loop and the other from the live picture. The separator
    // takes luma off a one-cycle window (`storeLuma`), doing the job a trap
    // does in a set, and what is left when that comes off is the chroma. The
    // window has to sit where the return is read, between two samples, or
    // the luma it misses by a fraction of a sample shows up on every edge as
    // chroma.
    //
    // The recombiner is what makes this a patch rather than a mute. One wire
    // alone cannot go into a crossfader: a chroma line rides about blanking,
    // so a fader opening onto it takes the picture to black and the arm is a
    // dead frame rather than a look — measured, and it is why the other wire
    // is taken from the program here instead.
    //
    // So: chroma carries the loop's colour over the live brightness, and
    // colour accumulates and spins through the delay's rotation while the
    // picture underneath stays sharp and current. Luma is the reverse — the
    // loop's brightness and its sync tip go round under the live colour, so
    // trails stack up in grey and still drag at where the receiver thinks each
    // line starts.
    //
    // The loop's trim sits on the return ahead of the separator, so it scales
    // only the wire that went round. The program's wire reaches the
    // recombiner untouched, and turning the trim up drives the loop's colour
    // or brightness harder without lifting the live picture with it.
    //
    // The program's half is read from the snapshot rather than from `comp`,
    // because a boxcar reads neighbours and `comp` is a buffer this same
    // dispatch is part way through overwriting. The keyer's external input
    // takes it from there for the same reason; the pipeline refreshes it
    // whenever either of them is patched in.
    let ry = mix(storeLuma(pos.at), storeLuma(pos.at + 1), pos.frac);
    let py = progLuma(i32(n));
    fb = select(
      P.cfbGain * ry + (prog[n] - py),
      py + P.cfbGain * (fb - ry),
      P.cfbReturn < 1.5,
    );
  }
  let trim = select(P.cfbGain, 1.0, P.cfbReturn > 0.5);
  if (P.cfbNoise > 0.0) {
    // The loop amplifier's noise floor. It goes round with the picture, so
    // each lap adds fresh noise to all the noise before it, and the loop's own
    // gain, resonance and multiplier work on it as they would on any signal.
    fb = fb + P.cfbNoise * gauss(n ^ pcg(P.frame * 2654435761u + 0x5eedu));
  }
  if (resonating) {
    fb = fb + P.cfbFilterBoost * loopResonance(nearest(pos));
  }
  if (P.cfbRing != 0.0) {
    // The loop bus into a doubly-balanced bridge: both inputs referenced to
    // mid-video, so both carriers are suppressed and the product straddles
    // zero. (Single-quadrant — raw fb * live — has the DC of both inputs in
    // it, and a loop integrates that bias into a white-out within a few laps.)
    // Because one input is the loop's own past, every product it makes is
    // re-multiplied next frame.
    //
    // What is on the other input decides whether any of that reaches the
    // screen as colour, and the two connectors are genuinely different boxes.
    //
    // On the program, both sides carry their subcarrier on the *same crystal*,
    // so chroma against chroma lands at DC and at 7.16 MHz: the chroma filter
    // discards the sum, and the difference is brightness. What that patch
    // makes is luma structure and minted sync — measured, and written up in
    // docs/CURATION.md, where six candidates built on the opposite assumption
    // all rendered the same grey-blue wash.
    //
    // On the oscillator the bridge is an encoder's chroma modulator, which is
    // the one arrangement that puts the products back inside the chroma band.
    // Against a carrier at the subcarrier, the return's baseband — its
    // brightness — is translated up onto 3.58 MHz where the decoder reads it
    // as colour, and the return's own chroma is translated down to DC where it
    // is read as brightness. So one lap swaps what the picture carries: light
    // becomes hue and hue becomes light, and the next lap swaps what that
    // made. Detuning the oscillator off the house crystal ramps the phase it
    // writes with, so the manufactured hue turns along the line and down the
    // frame instead of landing on one colour — and since the two crystals are
    // in two boxes, nothing pulls them back together.
    var other = comp[n] - BUS_MID;
    if (P.cfbRingSrc > 0.5) {
      let ph = P.cfbCarrierPhase + P.cfbCarrierPerSample * f32(n);
      other = VIDEO_RANGE * carrierRot(n, P.frame, ph).x;
    }
    fb = fb + P.cfbRing * (fb - BUS_MID) * other * 0.01;
  }
  var m = P.cfbMix;
  // The frame synchronizer, if the return came through one. A store genlocked
  // to house reference regenerates sync and burst on its output, so the loop
  // hands back picture and nothing else: the separator downstream still finds
  // every line start however far the delay, the offsets and the varactor have
  // moved what is inside the line. Down a bare cable the loop's own sync tip
  // comes round with the picture, one delay late, and lands mid-line — the
  // separator loses the edge it was hunting for, the flywheel free-runs, and
  // the structure the loop spent a second building is thrown across a raster
  // that is no longer there. Both are real; this is which one is patched.
  if (P.cfbGenlock > 0.0) {
    let picture = s >= ACTIVE_START && s < ACTIVE_START + ACTIVE_W
      && row >= ACTIVE_TOP && row < ACTIVE_TOP + ACTIVE_H;
    if (!picture) {
      m = m * (1.0 - P.cfbGenlock);
    }
  }
  if (P.cfbKey != 0.0) {
    var gate = keyGate(keyTap(pos.at, n, P.cfbKeyExt > 0.5));
    if (P.cfbKey < 0.0) {
      gate = 1.0 - gate;
    }
    m = m * mix(1.0, gate, abs(P.cfbKey));
  }
  let live = comp[n];
  var out = mix(live, trim * fb, m);
  if (P.cfbDiode != 0.0) {
    // The fader opens the loop's side of the pair, so with it down the live
    // picture has the bus to itself.
    out = mix(out, mix(live, nonAdditive(live, trim * fb, sign(P.cfbDiode)), m), abs(P.cfbDiode));
  }
  comp[n] = rails(out);
}
