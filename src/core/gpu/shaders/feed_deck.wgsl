// The deck half of one source's feed: the head-end, the deck and the synth's
// boxes, which all sit ahead of the lead into the mixer. feed_cable.wgsl carries
// the result down the lead and the cable. The two halves are separate passes
// because some Adreno drivers refuse them as one (docs/OPTIMIZATIONS.md).
//
// The same pipelines run twice, once per source, against different uniform
// buffers: pipeline.ts packs the per-source control values into the standard
// Params fields (scramble, termination, noiseSigma, polarityFlip, humAmp,
// connectorGlitch, chromaPinOnly and the rest packFeed lists), so the mechanisms
// stay written in exactly one place and `gen` decorrelates this instance's noise
// from the program-bus channel's.
//
// The trap that arrangement sets: every other Params field arrives here still
// holding the *program bus's* value, because packFeed spreads the bus pack and
// overrides only what FEEDS names. A block added to either half that reads a
// field packFeed does not override will silently apply a program-bus knob to one
// source, and it will look like it works.
//
// Only per-sample damage, three resamples and one filter live in the feed. The
// resamples are the held or searching deck's, Discret's line delay and the
// synth's delay line. The filter is feed_cable's chroma bandpass, which a chroma
// pin takes its C from. Anything needing the rest of the FIR bank or the
// color-under path (luma bandwidth, rainbow instability) stays on the program
// bus, because duplicating that per source would triple the expensive work for
// effects whose per-source value is low.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;
@group(0) @binding(3) var<storage, read> synthLine: array<vec2f>;
// The other input's waveform as it stood a frame ago, for the control input
// of A's three boxes. Deck A is handed B's; deck B is handed A's and reads none
// of it, because the boxes are on A's cable alone.
@group(0) @binding(4) var<storage, read> other: array<f32>;

// tapeAt gives the tape at sample i as the head-end sent it to be recorded. A
// premium channel is scrambled per channel, so each feed scrambles its own
// input, with the mechanism in the prelude, shared with the program-bus copy in
// channel.wgsl. Line-delay scrambling (prelude `discretDelay`) reads a line's
// picture from earlier on the line, and sync, blanking and burst keep their
// place; the line's start comes out of the delay as the blanking that went in
// ahead of the picture. The deck reads this, so the sync gate follows the sync
// tip wherever a held deck or the synth's delay line displaces it.
fn tapeAt(i: i32) -> f32 {
  let ci = clampIdx(i);
  let row = ci / SPL;
  let s = ci % SPL;
  let inPicture = s >= ACTIVE_START && s < ACTIVE_START + ACTIVE_W
    && row >= ACTIVE_TOP && row < ACTIVE_TOP + ACTIVE_H;
  var v = src[ci];
  if (u32(P.scrambleMode + 0.5) == 7u && P.scramble > 0.0 && inPicture) {
    let at = f32(ci) - discretDelay(row, P.srcFrame, P.scramble);
    let a0 = i32(floor(at));
    v = select(
      catmull(src[clampIdx(a0 - 1)], src[clampIdx(a0)], src[clampIdx(a0 + 1)], src[clampIdx(a0 + 2)], at - f32(a0)),
      IRE_BLANK,
      at < f32(row * SPL + ACTIVE_START),
    );
  }
  return scrambleAt(v, row, s, P.scramble, P.scrambleMode, P.srcFrame);
}

// The tape at a fractional sample, a + t. The four reads are a loop so that the
// compiler inlines tapeAt, and the scrambler in it, once here
// (docs/OPTIMIZATIONS.md).
fn tapeBetween(a: i32, t: f32) -> f32 {
  var p: vec4f;
  for (var k = 0; k < 4; k = k + 1) {
    p[k] = tapeAt(a - 1 + k);
  }
  return catmull(p.x, p.y, p.z, p.w, t);
}

// A picture on the boxes' control input in place of the synth. The input is a
// control line with a fraction of video's bandwidth: sixteen taps two samples
// apart span eight subcarrier cycles and land on opposite carrier phases in
// pairs, so the chroma cancels and the voltage is the picture's brightness
// over about two microseconds. It is clamped at black, so sync and burst sit
// at zero volts and pass the boxes untouched: the line start holds while the
// picture moves against it, and the subcarrier slides against a burst that
// stayed put. Input B is read at the same place on its own raster a frame ago,
// after its own feed's damage.
fn pictureCv(n: u32, fromB: bool) -> f32 {
  var lvl = 0.0;
  for (var k = -8; k <= 7; k = k + 1) {
    let i = clampIdx(i32(n) + k * 2);
    if (fromB) {
      lvl = lvl + other[i];
    } else {
      lvl = lvl + src[i];
    }
  }
  return clamp((lvl / 16.0 - IRE_BLACK) / VIDEO_RANGE, 0.0, 1.0);
}

// This deck off play speed: the head crosses |bars| tracks a sweep, so each
// strip between the bars was recorded on a different track and starts its
// lines at a timing of its own, and the lines nearest a crossing hook into the
// bar as the RF fades. On the dirty sum the strips that land off A's timing
// lose the sync fight and the ones near it win, so the picture flips between
// the two decks' geometry at bar rate.
const HOOK_PER_SKEW = 1.6;

fn stripOffset(row: u32) -> f32 {
  let ab = abs(P.shuttleBars);
  let x = f32(row) / f32(NLINES) * ab + P.shuttlePhase;
  let k = floor(x);
  let f = x - k;
  let dLines = min(f, 1.0 - f) / ab * f32(NLINES);
  let strip = P.stripSkew * (rand01(pcg(bitcast<u32>(i32(k)) * 2654435761u + P.gen)) - 0.5);
  let hook = HOOK_PER_SKEW * P.stripSkew * max(1.0 - dLines / barHalf(ab), 0.0)
    * (0.5 + rand01(pcg(row * 7919u + P.frame * 104729u + P.gen)));
  return strip + hook;
}

// deckAt gives one sample of the deck half.
fn deckAt(n: u32) -> f32 {
  let row = n / SPL;
  let s = n % SPL;
  // This feed's deck paused (bPause/bPauseBar/bShift0/bRowOff carry whichever
  // deck's values pipeline.ts packed — A's servo state for feedA, B's for
  // feedB on the dirty path, and zeros for feedB genlocked, where the TBC
  // strips B's timing damage). The drum re-reads
  // one track with the capstan servo defeated: each line's timing scatters on
  // its own around the slow wander, the whole raster hops vertically when the
  // servo hunts, and the head loses the track approaching the mistrack stripe
  // — a coherent hook dragging nearby lines sideways. The waveform moves whole
  // — sync, burst and all — so the receiver's PLL hunts line by line and hue
  // wobbles with the displacement, exactly what a no-TBC deck hands a set.
  //
  // srcS/srcRow are where on this deck's own tape the output sample is reading
  // from — with the deck playing and no delay line, the sample itself. They
  // exist because everything that happened UPSTREAM of the deck has to be
  // evaluated there rather than at the output position: the head-end scrambled
  // this before it was ever recorded, and a dropout is missing oxide at a fixed
  // place on the tape. Read at the output position, that damage stands still on
  // the glass while the picture it belongs to scatters around it, and the
  // scrambler lifts whatever has drifted under the sync gate instead of the sync
  // tip — measurably, a third of the lines kept a full-depth tip under a held
  // deck.
  // The cable faults in feed_cable.wgsl deliberately keep the output raster: those
  // happen after the deck, on the way to the mixer.
  var srcS = s;
  var srcRow = row;
  var out: f32;
  var cv = 0.0;
  if (P.synthDelay > 0.0 || P.synthVca > 0.0 || P.synthSync > 0.0) {
    if (P.synthCvSrc > 0.5) {
      cv = pictureCv(n, P.synthCvSrc > 1.5);
    } else {
      cv = synthOut(row, s, synthPatch(P), 0.0, synthLine[row]);
    }
  }
  // The synth's output driving a delay line in A's cable: the whole composite,
  // sync and burst too, comes out late by an amount that follows the synth's
  // level. Where the delay changes along a line the picture is stretched or
  // squeezed, and the subcarrier slides against the burst, so the hue turns
  // wherever the delay moves. The deck's output enters the delay line, so the
  // tape is read that much earlier, and a paused deck's resample adds to it.
  let lag = P.synthDelay * cv;
  let searching = P.shuttleBars != 0.0;
  if (P.bPause > 0.0 || searching) {
    let dr = abs(f32(row) - P.bPauseBar);
    let dBar = min(dr, f32(NLINES) - dr);
    var off = P.bShift0
      + P.bPause * 7.0 * (rand01(pcg(row * 613u + P.frame * 40961u)) - 0.5)
      + P.bPause * 28.0 * exp(-dBar / 9.0);
    if (searching) {
      off = off + stripOffset(row);
    }
    let spl = f32(SPL);
    var su = f32(s) + off - lag;
    su = su - floor(su / spl) * spl;
    srcS = u32(su);
    let frac = su - f32(srcS);
    // floor, not truncation: the servo's hunt only walks one way today, but
    // i32() of a negative float rounds toward zero, so a two-sided hunt would
    // land a line short on one side alone. mix_b floors the same quantity.
    srcRow = wrapRow(i32(row) + i32(floor(P.bRowOff)));
    let np = i32(srcRow * SPL + srcS);
    out = tapeBetween(np, frac);
    // The mistrack stripe itself: where the parked head sweeps off the
    // recorded track the RF nulls and the deck's detector hands back snow —
    // sync, burst and all, since the null does not care what it lands on.
    out = shuttleNull(out, row, P.shuttleBars, P.shuttlePhase,
      n ^ pcg(P.frame * 24593u + row * 3u + P.gen * 389u));
    let half = 5.0 + 13.0 * P.bPause;
    if (P.bPause > 0.0 && dBar < half) {
      let edge = 1.0 - dBar / half;
      // the deck's RF detector, which keeps running: this snow is live even
      // while the tape is parked, unlike the dropouts below
      out = rfNull(out, edge * 1.6 * P.bPause, n ^ pcg(P.frame * 15187u + row * 5u));
    }
  } else if (lag > 0.0) {
    let at = f32(n) - lag;
    let a0 = i32(floor(at));
    out = tapeBetween(a0, at - f32(a0));
    let tape = clampIdx(a0);
    srcRow = tape / SPL;
    srcS = tape % SPL;
  } else {
    out = tapeAt(i32(n));
  }
  let srcN = srcRow * SPL + srcS;
  out = clogNull(out, row, n, P.headClog, P.frame, P.gen);

  // Dropouts on this deck's own tape: shed oxide, so for a moment the head
  // reads nothing and the detector hands back snow. Same event model as the
  // program-bus copy in channel.wgsl, but seeded inline (this pass has no
  // lineParams) and uncompensated — the feeds model cheap front ends, and the
  // deck with the delay-line compensator sits on the program bus.
  //
  // Placed and seeded on the tape, not the screen: the damage is in the oxide,
  // so a paused deck re-reading one track has to hand back the same gaps, in
  // the same places, carried by the same resample as the picture around them.
  // On frame time and the output raster a held picture sparkled with a fresh
  // set of streaks sixty times a second and each one stood still while the
  // frame jittered — an electrical fault, not a worn tape.
  if (P.dropoutRate > 0.0) {
    let h = pcg((srcRow * 7621u) ^ (P.srcFrame * 2654435761u + P.gen * 97911u));
    if (rand01(h) < P.dropoutRate / f32(NLINES)) {
      let start = f32(pcg(h ^ 0x51ed270bu) % SPL);
      let len = P.dropoutLen * (0.4 + 1.2 * rand01(h ^ 0x9134u));
      let fs = f32(srcS);
      if (fs >= start && fs < start + len) {
        out = dropoutNull(out, 0.95, srcN ^ pcg(P.srcFrame * 977u + P.gen * 7919u));
      }
    }
  }

  // The synth's output on a VCA in A's cable, after the delay line. It scales
  // the whole waveform about blanking, so where the synth is high the picture
  // dims and its sync tips shrink with it. Once they fall short of the set's
  // slicer the set loses lock, and its AGC chases the level up and down.
  if (P.synthVca > 0.0) {
    out = IRE_BLANK + (out - IRE_BLANK) * (1.0 - P.synthVca * cv);
  }
  // The synth's output summed into A's cable upside down, with nothing to clip
  // it at black. Dark picture where the synth is high goes below the set's
  // slicer and arrives as sync.
  if (P.synthSync > 0.0) {
    out = out - P.synthSync * cv;
  }
  return out;
}

@compute @workgroup_size(TILE_WG, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x < SPL && gid.y < NLINES) {
    let n = gid.y * SPL + gid.x;
    dst[n] = deckAt(n);
  }
}
