// Composite decoder: deflection follows the sync PLL (timing buffer), chroma
// demodulated synchronously against the exact subcarrier lattice, Y/C
// separation selectable (chroma trap / 2-line comb / 3-line comb), hue and
// gain referenced to the measured burst. Residual subcarrier at color edges
// IS the dot crawl; comb modes trade it for hanging dots, authentically.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> filters: array<f32>;
@group(0) @binding(2) var<storage, read> comp: array<f32>;
@group(0) @binding(3) var<storage, read> lineInfo: array<vec4f>;
@group(0) @binding(4) var<storage, read> timing: array<f32>;
@group(0) @binding(5) var outTex: texture_storage_2d<rgba8unorm, write>;
// Phosphor state ping-pongs: the light the screen is still holding is read from
// one buffer and the new state written to the other, so the lateral scatter
// below reads settled neighbours instead of a buffer this dispatch is part way
// through overwriting.
//
// The state is *linear light*, two f16 per pixel pair, not the gamma-encoded
// byte the picture is displayed as. Both halves of that matter. Encoded, a
// decaying tail spends most of its life in the top of the code range and falls
// off a cliff at the end — the opposite of how light leaves a phosphor. And at
// 8 bits a long tail quantizes to a fixed point the moment the decay rounds a
// value back to itself, so ghosts freeze on the glass instead of fading; the
// old store needed a half-LSB dither to keep trails moving at all. Half floats
// carry the same relative precision at every magnitude, so the tail thins
// smoothly for as long as the arithmetic runs and the dither is gone with it.
@group(0) @binding(6) var<storage, read> held: array<u32>;
@group(0) @binding(7) var<storage, read_write> heldNext: array<u32>;
@group(0) @binding(8) var<storage, read> audio: array<f32>;
// The caption decoder's font ROM and page RAM (captionrom.ts). Read here rather
// than composited later because a caption is light off the same glass as the
// picture: crt_face has to bloom it, and the gun transfer at the bottom of this
// pass has to put it at the level the phosphor would.
@group(0) @binding(9) var<storage, read> cc: array<u32>;

fn heldLight(x: i32, y: i32) -> vec3f {
  let xc = u32(clamp(x, 0, i32(ACTIVE_W) - 1));
  let yc = u32(clamp(y, 0, i32(ACTIVE_H) - 1));
  let i = (yc * ACTIVE_W + xc) * 2u;
  let rg = unpack2x16float(held[i]);
  return vec3f(rg.x, rg.y, unpack2x16float(held[i + 1u]).x);
}

// The spare half of the second word holds the burn-in dose (see main).
fn heldDose(pi: u32) -> f32 {
  return unpack2x16float(held[pi * 2u + 1u]).y;
}

fn storeLight(pi: u32, e: vec3f, dose: f32) {
  heldNext[pi * 2u] = pack2x16float(vec2f(e.r, e.g));
  heldNext[pi * 2u + 1u] = pack2x16float(vec2f(e.b, dose));
}

// Second-order (bimolecular) decay, integrated over one field.
//
// An exponential is what you get when each excited centre relaxes on its own
// clock, independent of its neighbours. ZnS phosphors — P22, P1, P7, all of
// them — do not work that way: the beam frees carriers into the lattice and
// light comes out when two of them find each other again, so the rate goes as
// the square of what is left rather than linearly. Integrating dE/dt = -kE^2
// over a field gives a hyperbola, and the hyperbola is the entire difference
// between a phosphor and a frame echo.
//
// Exponential decay scales every level by the same factor, so a moving object
// leaves a row of evenly-weighted copies of itself — which is exactly what
// `mix(prev, cur, k)` does in every cheap motion blur, and exactly why the old
// version read as digital no matter how it was tuned. Under a hyperbola the
// bright core dumps nearly all of itself in the first field or two while the
// dim remainder hangs on for hundreds, so what a moving edge leaves behind is
// a hard bright front and a faint cloud, not a stack of stencils.
fn phosphorDecay(e: vec3f, k: vec3f) -> vec3f {
  return e / (1.0 + k * e);
}

// chroma-path source per Y/C separation mode
fn csrc(i: u32) -> f32 {
  if (P.combMode < 0.5) {
    return comp[i];
  }
  let up = comp[clampIdx(i32(i) - i32(SPL))];
  if (P.combMode < 1.5) {
    return 0.5 * (comp[i] - up);
  }
  let dn = comp[clampIdx(i32(i) + i32(SPL))];
  return 0.5 * comp[i] - 0.25 * (up + dn);
}

// Deflection-domain bend: distortion of the tube's own horizontal scan, so it
// is a function of the *screen* row, not the source row. Two consequences, both
// wanted: a rolling picture slides through a bend that stays put on the glass,
// and because the burst gate (line_analyze) keys off sync alone, a bent yoke
// bends the picture without spinning hue — unlike a sync error, which does.
fn bendAt(y: f32) -> f32 {
  let t = y / f32(ACTIVE_H);
  let per = max(P.bendPeriod, 1.0);
  var s = 0.0;
  if (P.bendShape < 0.5) {
    s = exp(-y / per); // flag: hooks the top lines, dies away down the picture
  } else if (P.bendShape < 1.5) {
    s = t; // skew: the whole raster leans
  } else if (P.bendShape < 2.5) {
    s = sin(PI * t); // bow: pinned top and bottom, bulging at the middle
  } else {
    s = sin(2.0 * PI * y / per); // ripple
  }
  return P.bendAmt * s;
}

// Phosphor colour identity. The YUV matrix below targets sRGB primaries, but a
// real gun drives phosphors with their own chromaticities; converting the
// emitted light to sRGB — in linear light, since the matrix acts on photons,
// not gamma-encoded drive — is what shifts the palette toward a given tube.
// Mode 1 is P22/SMPTE-C, the phosphor set NTSC-era tubes converged on: a
// gentle pull of green toward yellow and red toward orange. Mode 2 is the
// deep 1953 NTSC primaries on an Illuminant-C white — the round-tube look,
// desaturating green/red and cooling white, exactly what those phosphors
// emit when reproduced on an sRGB display. Mode 3 is a long-persistence
// mono green tube (P1 family): one phosphor, luma only.
fn phosphorRgb(c: vec3f) -> vec3f {
  if (P.phosphorMode > 2.5) {
    return vec3f(0.18, 1.0, 0.33) * clamp(luma(c), 0.0, 1.0);
  }
  var m = mat3x3f(
    vec3f(0.93954, 0.01777, -0.00162),
    vec3f(0.05018, 0.96579, -0.00437),
    vec3f(0.01028, 0.01643, 1.00599),
  );
  if (P.phosphorMode > 1.5) {
    m = mat3x3f(
      vec3f(1.37004, -0.02497, -0.02473),
      vec3f(-0.33857, 0.84991, -0.03649),
      vec3f(-0.07566, 0.06087, 1.06122),
    );
  }
  let lin = pow(max(c, vec3f(0.0)), vec3f(2.2));
  return pow(max(m * lin, vec3f(0.0)), vec3f(1.0 / 2.2));
}

// Bent 3.58 MHz crystal: the demod LO runs scDetune off-frequency, so its
// phase error grows continuously through the frame. The burst AFPC measures
// that error once per line at the burst gate and corrects what burstLock
// trusts — so within lock a pulled crystal still shears hue *across* each
// line (the error keeps growing between burst and pixel), and with lock
// reduced the uncorrected ramp shows whole and hue barber-poles down the
// frame and through time.
fn loPhaseErr(n: u32, row: u32) -> f32 {
  let phiPix = P.scDetunePhase + P.scDetunePerSample * f32(n);
  let phiBurst = P.scDetunePhase + P.scDetunePerSample * f32(row * SPL + BURST_START);
  return phiPix - P.burstLock * phiBurst;
}

// comb-filtered chroma source span for this workgroup's row; a whole
// workgroup shares one raster row (and its sync offset), so the demod FIR
// reads shared memory instead of 1-3 storage loads per tap. The halo is the
// demod kernel's half-width plus the farthest lattice point chromaCoarse
// interpolates from.
const COARSE_MAX = 8;
const DEMOD_HALO = (DEMOD_TAPS - 1u) / 2u + u32(COARSE_MAX);
const DEMOD_TILE = TILE_WG + 2u * DEMOD_HALO;
const DEMOD_SHORT_REACH = (DEMOD_SHORT_TAPS - 1u) / 2u;
const DEMOD_SHORT_HALO = DEMOD_SHORT_REACH + u32(COARSE_MAX);
var<workgroup> tile: array<f32, DEMOD_TILE * 2u>;

// Whether the demod's reach fits the short kernel. The span decode stages and
// the taps demodAt reads both follow this, so they cannot disagree.
fn shortDemod() -> bool {
  return P.demodReach <= DEMOD_SHORT_REACH;
}

// Synchronous chroma demod centered on tile index ti / global sample n0, in
// the half of the tile `toff` names.
//
// Sampling at 4x fsc puts the carrier on the four-phase lattice (0,1) (1,0)
// (0,-1) (-1,0), so at any tap exactly one of the U and V multiplies is against
// a zero — a per-tap carrier() and half the arithmetic thrown away. Which
// accumulator a tap lands in, and with what sign, depends only on k mod 4, so
// the taps sum into four buckets and the lattice is applied once at the end as
// a rotation of those buckets onto (us, vs).
fn demodBuckets(ti: i32, toff: u32, k0: i32, taps: i32) -> vec4f {
  let m = i32((DEMOD_TAPS - 1u) / 2u);
  let f0 = SEC_DEMOD * FILTER_STRIDE;
  var q = vec4f(0.0);
  var j = 0;
  for (; j <= taps - 4; j = j + 4) {
    let k = k0 + j;
    q = q + vec4f(
      filters[f0 + u32(k)] * tile[u32(ti + k - m) + toff],
      filters[f0 + u32(k + 1)] * tile[u32(ti + k + 1 - m) + toff],
      filters[f0 + u32(k + 2)] * tile[u32(ti + k + 2 - m) + toff],
      filters[f0 + u32(k + 3)] * tile[u32(ti + k + 3 - m) + toff],
    );
  }
  // odd tap count leaves up to three; select rather than a dynamic vec index,
  // which would spill q to scratch for the sake of one iteration
  for (; j < taps; j = j + 1) {
    let k = k0 + j;
    let g = filters[f0 + u32(k)] * tile[u32(ti + k - m) + toff];
    let b = j & 3;
    q = q + vec4f(
      select(0.0, g, b == 0),
      select(0.0, g, b == 1),
      select(0.0, g, b == 2),
      select(0.0, g, b == 3),
    );
  }
  return q;
}

fn demodAt(ti: i32, n0: i32, toff: u32) -> vec2f {
  let m = i32((DEMOD_TAPS - 1u) / 2u);
  let short = shortDemod();
  let k0 = select(0, m - i32(DEMOD_SHORT_REACH), short);
  var q: vec4f;
  if (short) {
    q = demodBuckets(ti, toff, k0, i32(DEMOD_SHORT_TAPS));
  } else {
    q = demodBuckets(ti, toff, k0, i32(DEMOD_TAPS));
  }
  // Lattice phase of the first tap. Unlike the per-tap carrier() this replaces,
  // the phase is stepped arithmetically rather than read off a clamped index,
  // so the two differ only where the tap span runs past an end of the buffer —
  // the outermost row of a picture torn far enough to reach it.
  let r = u32(n0 - m + k0 + i32(2u * (P.frame & 1u)) + 1024) & 3u;
  var mu = vec4f(0.0, 1.0, 0.0, -1.0);
  var mv = vec4f(1.0, 0.0, -1.0, 0.0);
  if (r == 1u) {
    mu = vec4f(1.0, 0.0, -1.0, 0.0);
    mv = vec4f(0.0, -1.0, 0.0, 1.0);
  } else if (r == 2u) {
    mu = vec4f(0.0, -1.0, 0.0, 1.0);
    mv = vec4f(-1.0, 0.0, 1.0, 0.0);
  } else if (r == 3u) {
    mu = vec4f(-1.0, 0.0, 1.0, 0.0);
    mv = vec4f(0.0, 1.0, 0.0, -1.0);
  }
  return vec2f(dot(q, mu), dot(q, mv));
}

// A comb set's chroma for its luma subtraction: the staged line difference
// through the takeoff bandpass, at tile index ti. The band is centred on the
// subcarrier, so at 4x fsc every odd tap is zero and only every second sample
// either side contributes.
fn takeoffAt(ti: i32, toff: u32) -> f32 {
  let m = (TAKEOFF_TAPS - 1u) / 2u;
  let f0 = SEC_TAKEOFF * FILTER_STRIDE + m;
  let c = u32(ti) + toff;
  var acc = filters[f0] * tile[c];
  for (var j = 2u; j <= m; j = j + 2u) {
    acc = acc + filters[f0 + j] * (tile[c - j] + tile[c + j]);
  }
  return acc;
}

// Vertical deflection amplitude: the size control, and the same 1/sqrt(EHT)
// the width breathes by, off the frame's mean sag. Set once at the top of main,
// since the sweep inversion reads it dozens of times a pixel.
var<private> vAmp: f32;

// Which raster line a screen row is scanning, before the roll offset is
// applied. Vertical size is the deflection amplitude, so it is glass geometry:
// shrinking the scan squeezes all 525 raster lines onto less screen, and what
// comes into view past the picture is the raster itself — equalizing pulses,
// the vertical interval and whatever is parked in it, the head switch — with
// beam-off black beyond the retrace, never wrapped picture. The roll offset
// still selects the *content* within the raster, so a rolling picture slides
// through an underscanned frame the same way it slides through a full-size
// one. A function of y alone, so it stays row-uniform, which is what decode's
// tiling requires of any offset.
fn rasterRowF(y: f32) -> f32 {
  return f32(ACTIVE_TOP) + 240.0 + (y - 240.0) / vAmp;
}

// The same scan with the vertical output stage misbehaving. The stage drives a
// sawtooth of current through the yoke and the beam's height follows it, so a
// curved ramp (vLin) compresses one end of the picture and stretches the other,
// and a stage that cannot source the current the bottom of the sweep asks for
// (vFold) saturates: the ramp rounds over, stops, and the yoke's inductance
// pulls the current back down, so the lines still to come are drawn upward over
// the picture already on the glass. Both are glass geometry, so they are
// functions of the raster line alone and hue never moves.
//
// `ramp` is the current before saturation in lines from screen centre, `sweep`
// the screen row it lands on. Neither can be inverted in closed form once the
// knee is in, so decode bisects them; both are monotone on each side of the
// knee, which the 0.45 ceiling on vLin (uniforms.ts) guarantees.
const FOLD_K = 0.6;
const FOLD_W = 4.0;

fn foldAt() -> f32 {
  return 302.0 - 420.0 * P.vFold;
}

fn ramp(r: f32) -> f32 {
  let u = r - f32(ACTIVE_TOP) - 240.0;
  return u + P.vLin * (u * u / 262.0 - 87.3);
}

fn sweep(r: f32) -> f32 {
  var p = ramp(r);
  if (P.vFold > 0.0) {
    let x = p - foldAt();
    if (x > 0.0) {
      p = p - x - FOLD_K * x + (1.0 + FOLD_K) * FOLD_W * (1.0 - exp(-x / FOLD_W));
    }
  }
  return 240.0 + p * vAmp;
}

// The raster line whose ramp reaches `target`.
fn rampInv(level: f32) -> f32 {
  var lo = 0.0;
  var hi = f32(NLINES) - 1.0;
  for (var i = 0; i < 16; i = i + 1) {
    let mid = 0.5 * (lo + hi);
    if (ramp(mid) < level) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

// The raster line in [lo, hi] whose sweep lands on screen row y, given that the
// sweep is monotone there; -1 when no line in the stretch reaches the row.
fn sweepInv(y: f32, lo0: f32, hi0: f32) -> f32 {
  var lo = lo0;
  var hi = hi0;
  let slo = sweep(lo) - y;
  if (slo * (sweep(hi) - y) > 0.0) {
    return -1.0;
  }
  for (var i = 0; i < 16; i = i + 1) {
    let mid = 0.5 * (lo + hi);
    if ((sweep(mid) - y) * slo > 0.0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

// The raster line past which a folded sweep runs back up the screen; the last
// line when the sweep never reaches the knee.
fn foldSplit() -> f32 {
  let last = f32(NLINES) - 1.0;
  var split = last;
  if (P.vFold > 0.0) {
    let peak = foldAt() + FOLD_W * log((1.0 + FOLD_K) / FOLD_K);
    if (ramp(last) > peak) {
      split = rampInv(peak);
    }
  }
  return split;
}

// The raster line the downward sweep puts on screen row y.
fn screenRowF(y: f32, plain: bool, split: f32) -> f32 {
  var r = 0.0;
  if (plain) {
    r = rasterRowF(y);
  } else {
    r = sweepInv(y, 0.0, split);
  }
  return r;
}

// How many raster lines land on the screen row line r is on: the slower the
// beam moves, the more lines pile up and the brighter the row, and a scan
// collapsed to a line puts the whole beam current on it. Relative to the plain
// scan above full size, where the brightness control was set against the
// overscan the set shipped with, which the size control sets and the EHT does
// not, so a frame the supply has stretched dims by the stretch. Capped where
// the sweep stands still, which is otherwise a division by zero at the knee.
fn density(r: f32) -> f32 {
  let amp = max(clamp(P.vSize, 0.01, 4.0), 1.0);
  return amp / max(abs(sweep(r + 0.5) - sweep(r - 0.5)), 0.125 * amp);
}

// The scope tap (dbgView 6) draws one line of `comp` as a trace, the way a
// waveform monitor does and the way the app's own icon does: the whole 910
// samples, sync tip and burst included, against an IRE graticule. It is the
// same data the waveform tap paints as brightness — a scale on it is the
// difference between seeing that a level moved and reading how far.
//
// One line rather than all 480 overlaid: an overlay wants every sample
// scattered into a bins buffer and a finite spot drawn on the way out, which is
// a pass and a buffer, where a single line is a handful of loads inside the
// branch that was already there.
const SCOPE_H = ACTIVE_H / 3u; // the band it occupies, along the bottom
const SCOPE_Y = ACTIVE_H / 2u; // the screen row it is a trace of
const SCOPE_TOP_IRE = 120.0;
const SCOPE_BOT_IRE = -55.0;

// IRE at a screen row inside the band. Top of the band is the top of the scale,
// so the trace reads the way a level does: up is brighter.
fn scopeIre(y: f32) -> f32 {
  let t = (y - f32(ACTIVE_H - SCOPE_H)) / f32(SCOPE_H);
  return mix(SCOPE_TOP_IRE, SCOPE_BOT_IRE, t);
}

// Where the caption sits on the raster. Indexed by the set's own line and
// sample count, and that is the point of the whole channel rather than a
// shortcut: a decoder holds characters in a page and repaints them on the set's
// own timing, so the picture can roll, tear and spin hue underneath a caption
// that does not move. It still follows the deflection, so a collapsing or
// folding scan takes it along, and it still blooms after this pass.
const CC_SCALE = 2u;
const CC_CELL_W = GLYPH_W * CC_SCALE;
const CC_CELL_H = GLYPH_H * CC_SCALE;
const CC_X0 = (ACTIVE_W - CC_COLS * CC_CELL_W) / 2u;
const CC_Y0 = ACTIVE_H - CC_ROWS * CC_CELL_H - ACTIVE_H / 8u;

// One row of one glyph, off the decoder's font ROM with the set's own bends on
// it. `romAddr` and `romData` in the prelude carry the wiring: the cell-height
// strap, a transposed pair of address lines, a line jumpered high, decayed
// cells in the array, and a data line held.
//
// Every one of them is deterministic, which is what makes this a different
// thing from `garble`. The same text comes out wrong the same way every frame,
// because the machine is wrong and the wire is fine.
//
// `line` is the raster line the set is drawing, counted from the top of the
// picture. A horizontal reset the address counter misses leaves the count
// growing line by line from the top of the field, so the bend a character gets
// depends on where on the page it sits and the four rows of the block come off
// four different parts of the array.
fn romRead(glyph: u32, row: u32, line: u32) -> u32 {
  let addr = romAddr(
    glyph, row, P.ccRomStride, P.ccRomCross, P.ccRomAddr,
    counterSlip(P.ccRomSlip, P.frame, ROM_SPAN)
      + counterSlip(P.ccRomLineSlip, line, ROM_SPAN),
  );
  var bits = ROM_ERASED;
  if (addr < ROM_FONT) {
    bits = cc[addr];
  }
  return romData(bits, addr, ROM_DIE_CC, P.ccRomRot, P.ccRomData);
}

fn ccPageSlip() -> u32 {
  return counterSlip(P.ccPageSlip, P.frame, CC_ROWS * CC_COLS);
}

// (ink, covered) for one screen pixel: whether a glyph lights it, and whether a
// cell the decoder actually wrote covers it at all. The second is what the black
// box keys off — a real caption boxed the characters it had received, not the
// whole row.
fn captionAt(x: u32, y: u32) -> vec2f {
  if (x < CC_X0 || y < CC_Y0) {
    return vec2f(0.0);
  }
  let col = (x - CC_X0) / CC_CELL_W;
  let row = (y - CC_Y0) / CC_CELL_H;
  if (col >= CC_COLS || row >= CC_ROWS) {
    return vec2f(0.0);
  }
  let cell = cc[CC_PAGE + pageAddr(row, col, P.ccPageAddr, ccPageSlip(), CC_ROWS * CC_COLS)];
  if ((cell & CC_SET) == 0u) {
    return vec2f(0.0);
  }
  let gx = ((x - CC_X0) % CC_CELL_W) / CC_SCALE;
  let gy = ((y - CC_Y0) % CC_CELL_H) / CC_SCALE;
  if ((cell & CC_BLOCK) != 0u) {
    // What a decoder drew when parity failed: the cell solid, inset a dot so a
    // run of them reads as separate losses rather than one bar.
    let solid = gx > 0u && gx + 1u < GLYPH_W && gy > 0u && gy + 1u < GLYPH_H;
    return vec2f(select(0.0, 1.0, solid), 1.0);
  }
  return vec2f(f32((romRead(cell & 0xffu, gy, y) >> gx) & 1u), 1.0);
}

// The set's channel and volume readout, painted on its own raster like the
// caption, in green with a dot of black shadow below and to the right.
const TV_GREEN = vec3f(0.1, 1.0, 0.2);
const TV_CORNER_SX = 6u;
const TV_CORNER_SY = 5u;
const TV_CORNER_X0 = ACTIVE_W - TV_CORNER_COLS * GLYPH_W * TV_CORNER_SX - ACTIVE_W / 12u;
const TV_CORNER_Y0 = ACTIVE_H / 12u;
const TV_LINE_S = 2u;
const TV_LINE_X0 = (ACTIVE_W - TV_LINE_COLS * GLYPH_W * TV_LINE_S) / 2u;
const TV_LINE_Y0 = ACTIVE_H - ACTIVE_H / 5u;

fn tvInk(cell: u32, gx: i32, gy: i32, line: u32) -> f32 {
  var ink = 0.0;
  let inGlyph = gx >= 0 && gy >= 0 && gx < i32(GLYPH_W) && gy < i32(GLYPH_H);
  if (inGlyph && (cell & CC_SET) != 0u) {
    if ((cell & CC_BLOCK) != 0u) {
      let solid = gx > 0 && gx + 1 < i32(GLYPH_W) && gy > 1 && gy + 2 < i32(GLYPH_H);
      ink = select(0.0, 1.0, solid);
    } else {
      ink = f32((romRead(cell & 0xffu, u32(gy), line) >> u32(gx)) & 1u);
    }
  }
  return ink;
}

// (ink, shadow) for one screen pixel inside one row of the readout.
fn tvRowAt(x: u32, y: u32, x0: u32, y0: u32, sx: u32, sy: u32, first: u32, cols: u32) -> vec2f {
  var out = vec2f(0.0);
  if (x >= x0 && y >= y0) {
    let col = (x - x0) / (GLYPH_W * sx);
    let row = (y - y0) / (GLYPH_H * sy);
    if (col < cols && row == 0u) {
      let cell = cc[first + col];
      let gx = i32(((x - x0) % (GLYPH_W * sx)) / sx);
      let gy = i32((y - y0) / sy);
      out = vec2f(tvInk(cell, gx, gy, y), tvInk(cell, gx - 1, gy - 1, y));
    }
  }
  return out;
}

fn tvAt(x: u32, y: u32) -> vec2f {
  return max(
    tvRowAt(x, y, TV_CORNER_X0, TV_CORNER_Y0, TV_CORNER_SX, TV_CORNER_SY, TV_CORNER, TV_CORNER_COLS),
    tvRowAt(x, y, TV_LINE_X0, TV_LINE_Y0, TV_LINE_S, TV_LINE_S, TV_LINE, TV_LINE_COLS),
  );
}

// The AC-coupled set's keyed clamp. The flyback keys it, so it samples what
// the line oscillator takes for the back porch, between the end of its pulse
// and the burst, and pulls that level to blanking. Four samples are one cycle
// of subcarrier, so a burst or picture chroma under the key averages out. The
// clamp's capacitor charges a little at each key and holds between them, so
// the level a line is clamped to is the keyed samples of the lines before it,
// weighted by how long ago, with a time constant of CLAMP_TC lines. On a
// locked line the key lands on the real porch and black stays nominal. On an
// unlocked line it lands on picture, and the lines after it are pulled down by
// however bright that picture was, so the picture and the blanking bar go
// light and dark in bands with whatever the flyback passes over.
//
// A clamp that settled in a line or two pulled about half the picture to black
// in venetian-blind streaks. At eight lines the bands are soft and the picture
// stays readable.
const CLAMP_KEY = SYNC_LEN + 4u;
const CLAMP_TC = 8.0;
const CLAMP_SPAN = 24u;
// one weighted tap per lane, for the line the workgroup decodes and for the
// folded-back line
var<workgroup> clampTaps: array<f32, 2u * (CLAMP_SPAN + 1u)>;

fn keyedSample(row: u32) -> f32 {
  let at = i32(row * SPL + CLAMP_KEY) + i32(round(timing[row]));
  var acc = 0.0;
  for (var k = 0; k < 4; k = k + 1) {
    acc = acc + comp[clampIdx(at + k)];
  }
  return 0.25 * acc;
}

fn clampWeight(back: u32) -> f32 {
  return exp(-f32(back) / CLAMP_TC);
}

// Lane `lane` stages one tap: lines back from `row`, in the half of the array
// that `half` picks.
fn stageClampTap(lane: u32, row: u32, half: u32) {
  if (lane <= CLAMP_SPAN) {
    clampTaps[half * (CLAMP_SPAN + 1u) + lane] =
      clampWeight(lane) * keyedSample(wrapRow(i32(row) - i32(lane)));
  }
}

// The taps' weights form a geometric series, summed here in closed form.
fn clampLevel(half: u32) -> f32 {
  var acc = 0.0;
  for (var k = 0u; k <= CLAMP_SPAN; k = k + 1u) {
    acc = acc + clampTaps[half * (CLAMP_SPAN + 1u) + k];
  }
  let ratio = clampWeight(1u);
  return acc * (1.0 - ratio) / (1.0 - clampWeight(CLAMP_SPAN + 1u));
}

struct Decoded {
  rgb: vec3f,
  lum: f32,
  us: f32,
  vs: f32,
  e: f32,
  g: f32,
  liz: f32,
}

// One screen pixel decoded off one raster line, the receiver from the
// demodulator to the matrix. `row` is the line after the roll, `ry` the raster
// line it is drawn on, `hoff` the line's horizontal offset, `toff` which half
// of the tile holds its samples, `col` the picture sample the pixel lands on
// and `tj` where that sample sits in the staged span. The extra fields feed the
// debug views.
fn decodeAt(row: u32, ry: u32, hoff: i32, toff: u32, tj: i32, col: i32, keyed: f32) -> Decoded {
  let n = clampIdx(i32(row * SPL + ACTIVE_START) + col + hoff);

  // Chroma reconstruction lattice: at coarse > 1 the demod runs only at every
  // coarse-th sample and pixels between get linear interpolation — the digital
  // decoder's chroma-upsampling error. Interpolated U/V re-attach to the wrong
  // subcarrier phase at edges, blooming dither and fine detail into rainbows.
  let ti = tj + i32(DEMOD_HALO);
  let coarse = i32(clamp(P.chromaCoarse, 1.0, f32(COARSE_MAX)));
  var uvd: vec2f;
  if (coarse > 1) {
    let d0 = -(((col % coarse) + coarse) % coarse);
    let a = demodAt(ti + d0, i32(n) + d0, toff);
    let b = demodAt(ti + d0 + coarse, i32(n) + d0 + coarse, toff);
    uvd = mix(a, b, f32(-d0) / f32(coarse));
  } else {
    uvd = demodAt(ti, i32(n), toff);
  }
  var us = uvd.x;
  var vs = uvd.y;
  // receiver AGC: IF gain ahead of the demod, so luma, chroma, and black
  // level all pump together when sync depth is mismeasured
  let gif = ifGain(timing[AGC_GAIN], P.agc);
  us = us * 2.0 * gif;
  vs = vs * 2.0 * gif;

  // Luma is the composite minus chroma. The trap subtracts the chroma the
  // demodulator recovered, remodulated onto the subcarrier, so the sidebands
  // past the demod lowpass stay in luma as dot crawl. A comb subtracts its own
  // line difference through the takeoff bandpass, which passes most of the
  // chroma band of colour that holds still down the picture.
  //
  // A takeoff fault scales that subtraction down. At 0.5 the luma is the raw
  // composite, with dot crawl everywhere. Past 0.5 the takeoff's polarity is
  // reversed, so the chroma is added back and the subcarrier crawls as a
  // herringbone while coloured detail smears into Y.
  let sc0 = carrier(n, P.frame);
  var chromaRecon = us * sc0.x + vs * sc0.y;
  if (P.combMode >= 0.5) {
    chromaRecon = takeoffAt(ti, toff) * gif;
  }
  let lum = comp[n] * gif - chromaRecon * (1.0 - 2.0 * P.svideoBleed);

  // burst lock: hue from burst phase error, gain from burst amplitude (ACC),
  // color killer when burst is gone. The amplitude decisions read the lagged
  // measurement (lineInfo.w): a real ACC's control voltage sits on an RC and
  // cannot follow line-rate damage, so gain and the killer answer a burst
  // fault tens of lines late — colour blooms back instead of snapping, and a
  // marginal burst makes the killer chatter in bands
  let li = lineInfo[row];
  let locked = li.w > P.killThresh;
  let e = burstPhase(li, P.killThresh) * P.burstLock;
  let acc = select(0.0, clamp(BURST_AMP / max(li.w, 0.5), 0.0, 4.0), locked);
  // The VIR corrector's saturation trim, on top of the burst-derived ACC. It is
  // a second loop with a much longer memory, so it answers what the reference
  // has been doing for the last second rather than what this line did.
  let g = mix(1.0, acc, P.burstLock) * P.chromaGain
    * mix(1.0, timing[VIR_GAIN], P.vir);

  let ev = loPhaseErr(n, row);
  // Where the demodulator's reference sits. Burst error, the bent crystal's
  // drift, the set's own tint control and audio driven into the same reference
  // network all move one phase, because in a receiver they are one oscillator
  // — which is why a tint knob and a detuned crystal are indistinguishable
  // until the burst tries to correct one of them and not the other.
  // ...and its hue trim joins the same reference network, because in a set that
  // is where it was wired: the corrector drove the tint control rather than
  // sitting beside it.
  let th = e + ev + P.tint + P.audioHue * audio[ry] + P.vir * timing[VIR_HUE];
  let ce = cos(th);
  let se = sin(th);
  // The two synchronous demods sit 90 degrees apart only because the reference
  // network says so. Sets on a budget used non-quadrature (X/Z) axes on
  // purpose, and a misadjusted network lands anywhere. Off 90 the colour plane
  // is sheared rather than rotated, so hues that were opposite stop being
  // opposite; narrowed to nothing, both demods read the same phase and the
  // whole wheel collapses onto one hue axis.
  let ca = cos(P.demodAxis);
  let sa = sin(P.demodAxis);
  let ur = (us * ce + vs * se) * g;
  let vr = (us * (ce * ca - se * sa) + vs * (se * ca + ce * sa)) * g;

  // Black is where the restorer put it (sync.wgsl), which is nominal for as
  // long as the separator is finding pulses and the porch behind them sits at
  // blanking. A line the set can find no sync in is decoded around whatever
  // the coupling settled on instead. The AC-coupled set has a keyed clamp
  // instead, which takes blanking off each line at its own flyback.
  let blanking = select(timing[BLACK_SHIFT], keyed * gif, P.syncSlicer > 1.5);
  let yn = (lum - IRE_BLACK - blanking) / VIDEO_RANGE;
  let un = ur / VIDEO_RANGE;
  let vn = vr / VIDEO_RANGE;

  // The drive the beam-limiter servo decided the flyback can afford this
  // frame (sync.wgsl). It throttles the guns as one — contrast, not black
  // level — so black stays black while everything above it breathes with the
  // servo. Ahead of the gamut fit, since it is drive into the amplifiers, not
  // light out of them.
  let ablG = timing[ABL_GAIN];
  let rgb = ablG * rgbOf(vec3f(yn, un, vn));
  // Hue-preserving gamut fit instead of a per-channel clamp: saturated content
  // stays vivid at the clipping point rather than rotating hue toward whatever
  // channel didn't overflow. crt_face works in the headroom this leaves.
  //
  // A real set extends no such courtesy, and matrixClip is how much of the
  // pullback this one declines to apply: at 1 the three output amplifiers just
  // hit their rails one at a time, and the first gun to clip drags the hue
  // toward the two still in range. See gamutLimit in the prelude.
  var outc = gamutLimit(rgb, P.matrixClip);
  if (P.phosphorMode > 0.5) {
    // matrix output can leave the cube (the 1953 fit has negative lobes), so
    // fit again — same hue-preserving desaturation
    outc = gamutFit(phosphorRgb(outc));
  }
  return Decoded(outc, lum, us, vs, e, g, li.z);
}

// The horizontal offset of raster line `ry` after the roll put `row` on it:
// the sync PLL's offset for the line, then the parametric bend, the
// signal-driven supply sag and audio patched straight at the yoke, all
// deflection-domain and all indexed by raster line.
fn lineOffset(row: u32, ry: u32, y: f32) -> i32 {
  let sag = P.hvSag * timing[SAG_BASE + ry];
  return i32(round(timing[row] + bendAt(y) + sag + P.audioBend * audio[ry]));
}

// The fraction the EHT has fallen under the beam load on line `ry`, read off
// the sag tank. The yoke throws a softer beam further, so the line widens about
// the centre, and the beam lands with less energy, so it gives less light. The
// regulator holds the unloaded voltage, so only a load moves it and a dark
// scene leaves the raster where it was set. The polarity belongs to the tube,
// so a sag wired backwards still
// widens on bright content. EHT_KNEE puts most of the drop within the first few
// microseconds of lateral pull.
const EHT_MAX = 0.15;
const EHT_KNEE = 0.12 * f32(SPL);
const SCAN_MID = f32(ACTIVE_W) * 0.5;

fn ehtOf(sag: f32) -> f32 {
  return clamp(EHT_MAX * tanh(abs(P.hvSag) / EHT_KNEE) * sag, 0.0, 0.25);
}

fn lineEht(ry: u32) -> f32 {
  return ehtOf(timing[SAG_BASE + ry]);
}

// Picture samples per screen pixel: the deflection angle goes as 1/sqrt(EHT).
// Never above 1, so a line only widens and its span always fits the tile.
fn ehtScan(e: f32) -> f32 {
  return sqrt(1.0 - e);
}

// Light per unit glass along the line: the beam's energy falls with the
// voltage, and a wider line spreads what is left over more phosphor.
fn ehtLight(e: f32) -> f32 {
  return (1.0 - e) * ehtScan(e);
}

// Vertical retrace. The yoke's current collapses from the bottom of the sweep
// back to the top in a few line times while the horizontal sweep keeps going,
// so the beam crosses the screen on a diagonal once per line of flyback, fast
// out of the bottom and slowing toward the top. A blanking pulse holds the grid
// below cutoff for the trip and clamps the video to black while it does. With
// the pulse gone the clamp goes too: the coupling drifts to its resting level
// and the beam draws the trip in grey, with whatever those lines of the
// vertical interval carry on top, sync tips as notches, test signals and
// captions as bright dashes. The forward scan adds its own light afterwards,
// because the glass is drawn twice.
const RETRACE_LEVEL = 0.5;
// The vertical oscillator fires on the broad pulses, a few lines into the
// interval, so the flyback starts there and runs on through the test lines.
const RETRACE_START = 6u;

// The flyback is a half cycle of the yoke ringing against its retrace
// capacitor, so the beam does not glide to the top: it arrives on a damped
// swing, fast out of the bottom and slowing in. A supply with its damping
// stripped (hvRing) lets the swing overshoot the top edge and come back down
// into the picture, so the last lines of the trip cross the first ones.
fn flybackDamping() -> f32 {
  return mix(3.0, 0.8, clamp(P.hvRing, 0.0, 1.0));
}

fn flybackSwing(p: f32) -> f32 {
  let a = flybackDamping();
  return 1.0 - exp(-a * p) * (cos(PI * p) + (a / PI) * sin(PI * p));
}

// The most the swing's slope can turn per unit of the trip:
// |swing''| = (a^2 + pi^2)/pi * exp(-a p) |pi cos(pi p) - a sin(pi p)|.
fn flybackBend() -> f32 {
  let a = flybackDamping();
  return pow(a * a + PI * PI, 1.5) / PI;
}

fn flybackTime() -> f32 {
  return clamp(P.flyback, 1.0, 30.0);
}

// A ringing swing overshoots, so the trip runs past the flyback time.
fn flybackCount() -> u32 {
  return u32(ceil(flybackTime() * (1.0 + 0.8 * clamp(P.hvRing, 0.0, 1.0))));
}

// One line of the trip as a screen row sees it. Everything but where along the
// line the beam is depends on the row alone, so a workgroup, which is one row,
// works the trip out once ahead of its barrier.
struct FlybackLine {
  row: u32,
  hoff: i32,
  scan: f32,
  light: f32,
  near: u32,
}

const FLYBACK_MAX = 54u;
var<workgroup> flybackLines: array<FlybackLine, FLYBACK_MAX>;

// Whether a line can reach row y is settled here too, so the pixels skip the
// swing for every line that passes far above or below them. Across one line
// the beam's height stays within the chord between the line's two ends plus
// the most the swing can bow over that span, and a pixel only takes light
// from a line within a row of it.
fn stageFlyback(lane: u32, y: f32, vroll: f32) {
  let flyback = flybackTime();
  let yBot = sweep(f32(NLINES) - 1.0);
  let yTop = sweep(f32(RETRACE_START) + flyback);
  for (var i = lane; i < flybackCount(); i = i + TILE_WG) {
    let r = RETRACE_START + i;
    let row = wrapRow(i32(r) + i32(floor(vroll)));
    let e = lineEht(r);
    let hoff = lineOffset(row, r, y);
    let p0 = (f32(i) + (f32(ACTIVE_START) + f32(hoff) - 1.0) / f32(SPL)) / flyback;
    let p1 = (f32(i) + (f32(ACTIVE_START + ACTIVE_W) + f32(hoff) + 1.0) / f32(SPL)) / flyback;
    let y0 = mix(yBot, yTop, flybackSwing(p0));
    let y1 = mix(yBot, yTop, flybackSwing(p1));
    let bow = abs(yTop - yBot) * flybackBend() * (p1 - p0) * (p1 - p0) / 8.0;
    let near = y > min(y0, y1) - bow - 2.0 && y < max(y0, y1) + bow + 2.0;
    flybackLines[i] = FlybackLine(row, hoff, ehtScan(e), ehtLight(e), select(0u, 1u, near));
  }
}

// Light the flyback lays on screen pixel (x, y), as emitted light. Each line
// of the trip is a candidate at its own height, and a row or so of spot
// decides which of them lands here. The beam is bent, sagged and kicked on the
// way exactly as it is for the picture, so a rippled scan ripples its retrace.
fn retraceLight(x: u32, y: f32) -> vec3f {
  let flyback = flybackTime();
  let yBot = sweep(f32(NLINES) - 1.0);
  let yTop = sweep(f32(RETRACE_START) + flyback);
  var acc = 0.0;
  for (var i = 0u; i < flybackCount(); i = i + 1u) {
    let line = flybackLines[i];
    if (line.near == 0u) {
      continue;
    }
    let s = i32(ACTIVE_START) + i32(round(SCAN_MID + (f32(x) - SCAN_MID) * line.scan));
    let t = f32(s + line.hoff) / f32(SPL);
    let p = (f32(i) + t) / flyback;
    let w = max(0.0, 1.0 - abs(mix(yBot, yTop, flybackSwing(p)) - y));
    if (w > 0.0) {
      let n0 = i32(line.row * SPL) + s + line.hoff;
      // one subcarrier cycle averaged, so chroma cancels and the line's luma
      // is what draws
      let v = 0.25 * (comp[clampIdx(n0)] + comp[clampIdx(n0 + 1)]
        + comp[clampIdx(n0 + 2)] + comp[clampIdx(n0 + 3)]);
      let drive = max((v - IRE_BLACK) / VIDEO_RANGE, 0.0) + P.retrace * RETRACE_LEVEL;
      acc = acc + w * toLight(vec3f(drive * timing[ABL_GAIN])).x * line.light;
    }
  }
  return vec3f(acc);
}

@compute @workgroup_size(TILE_WG, 1, 1)
fn main(
  @builtin(global_invocation_id) gid: vec3u,
  @builtin(local_invocation_id) lid: vec3u,
  @builtin(workgroup_id) wid: vec3u,
) {
  // roll wraps over the whole 525-line frame, so the VBI decodes as the
  // classic rolling black bar instead of the picture wrapping seamlessly
  let vroll = timing[V_PHASE];
  let vSizeC = clamp(P.vSize, 0.01, 4.0);
  vAmp = vSizeC / ehtScan(ehtOf(timing[SAG_MEAN]));
  let y = f32(gid.y);
  let last = f32(NLINES) - 1.0;
  // Which raster line the yoke puts on this screen row. The plain scan is one
  // line per row by construction. A curved or saturated sweep is inverted
  // numerically, and past the knee a second line lands on the same row on its
  // way back up, from the far side of the knee.
  let plain = P.vLin == 0.0 && P.vFold <= 0.0;
  let split = foldSplit();
  let rrF = screenRowF(y, plain, split);
  var rrFB = -1.0;
  var densA = max(vSizeC, 1.0) / vAmp;
  var densB = 0.0;
  if (!plain) {
    densA = density(rrF);
    if (split < last) {
      rrFB = sweepInv(y, split, last);
      densB = density(rrFB);
    }
  }
  let offRaster = rrF < 0.0 || rrF > last;
  let twice = rrFB >= 0.0;
  let rr = u32(clamp(rrF, 0.0, last));
  let row = wrapRow(i32(rr) + i32(floor(vroll)));
  let hoff = lineOffset(row, rr, y);
  let x0 = f32(wid.x * TILE_WG);
  let ehtA = lineEht(rr);
  let scanA = ehtScan(ehtA);
  let s0A = SCAN_MID + (x0 - SCAN_MID) * scanA;
  let b0A = i32(round(s0A));
  densA = densA * ehtLight(ehtA);
  let base = i32(row * SPL + ACTIVE_START) + b0A + hoff - i32(DEMOD_HALO);
  let skip = select(0u, DEMOD_HALO - DEMOD_SHORT_HALO, shortDemod());
  for (var i = lid.x + skip; i < DEMOD_TILE - skip; i = i + TILE_WG) {
    tile[i] = csrc(clampIdx(base + i32(i)));
  }
  // The folded-back line, in the other half of the tile. Row-uniform like
  // everything else here, so the whole workgroup stages it or none does.
  var rowB = 0u;
  var ryB = 0u;
  var hoffB = 0;
  var s0B = 0.0;
  var scanB = 1.0;
  var b0B = 0;
  if (twice) {
    ryB = u32(clamp(rrFB, 0.0, last));
    rowB = wrapRow(i32(ryB) + i32(floor(vroll)));
    hoffB = lineOffset(rowB, ryB, y);
    let ehtB = lineEht(ryB);
    scanB = ehtScan(ehtB);
    s0B = SCAN_MID + (x0 - SCAN_MID) * scanB;
    b0B = i32(round(s0B));
    densB = densB * ehtLight(ehtB);
    let baseB = i32(rowB * SPL + ACTIVE_START) + b0B + hoffB - i32(DEMOD_HALO);
    for (var i = lid.x + skip; i < DEMOD_TILE - skip; i = i + TILE_WG) {
      tile[DEMOD_TILE + i] = csrc(clampIdx(baseB + i32(i)));
    }
  }
  if (P.retrace > 0.0) {
    stageFlyback(lid.x, y, vroll);
  }
  let keyedClamp = P.syncSlicer > 1.5;
  if (keyedClamp) {
    stageClampTap(lid.x, row, 0u);
    if (twice) {
      stageClampTap(lid.x, rowB, 1u);
    }
  }
  workgroupBarrier();

  if (gid.x >= ACTIVE_W || gid.y >= ACTIVE_H) {
    return;
  }
  let tjA = i32(round(s0A + f32(lid.x) * scanA)) - b0A;
  var keyedA = 0.0;
  if (keyedClamp) {
    keyedA = clampLevel(0u);
  }
  let d = decodeAt(row, rr, hoff, 0u, tjA, b0A + tjA, keyedA);
  var outc = d.rgb;
  if (offRaster) {
    // past the vertical retrace the beam never scans: no light, though the
    // phosphor below still owes whatever it was holding there
    outc = vec3f(0.0);
  }
  // The blanking gate held on (signal/strobe.ts). Same statement as the retrace
  // above and for the same reason — a cut gun emits nothing — but held over
  // whole frames rather than a few lines. It sits here, one line above the
  // persistence layer, on purpose: the phosphor below is handed a black frame
  // and goes on giving back the light it already holds, so the picture fades
  // through the dark at whatever rate the tube is set to instead of cutting to
  // black. Everything downstream with memory — the two loops, the beam
  // limiter's servo — sees the dark frames too and reacts to them.
  outc = outc * (1.0 - P.beamBlank);
  // Phosphor persistence: the screen still holds last field's decaying light.
  // Skewed rates make blue die first and green linger, so trails cool toward
  // green as they fade. Lives on outTex (not in present) so the camera-feedback
  // loop films a persisting screen, as a real camera-at-monitor rig would.
  //
  // One dispatch is one field of simulated time, which is why the decay is per
  // step and not per wall-clock millisecond: under timeScale the whole rig
  // slows together, and a phosphor that kept decaying in real time while the
  // sweep crawled would be the one part of the picture not slowing with it.
  let pi = gid.y * ACTIVE_W + gid.x;
  var emitted = toLight(outc);
  if (densA != 1.0 || twice) {
    // Light is what adds where the sweep slows: a row the yoke lingers on is
    // drawn by more than one line, a row scanned twice, on the way down and
    // folded back, by both, and an underscanned raster by all of them at once.
    // The knee of a fold is where every line in the bend piles up, and it goes
    // white; a scan collapsed to a line is the whole frame on a few rows.
    emitted = emitted * densA;
    if (twice) {
      let tjB = i32(round(s0B + f32(lid.x) * scanB)) - b0B;
      var keyedB = 0.0;
      if (keyedClamp) {
        keyedB = clampLevel(1u);
      }
      let dB = decodeAt(rowB, ryB, hoffB, DEMOD_TILE, tjB, b0B + tjB, keyedB);
      emitted = emitted + toLight(dB.rgb * (1.0 - P.beamBlank)) * densB;
    }
    outc = gamutFit(toDrive(emitted));
  }
  if (P.retrace > 0.0) {
    emitted = emitted + retraceLight(gid.x, y) * (1.0 - P.beamBlank);
    outc = gamutFit(toDrive(emitted));
  }
  if (P.phosphor > 0.0) {
    // Held just off 1.0: at 1 the rate is zero, the layer never gives the light
    // back, and the screen keeps every field it was ever shown with nothing in
    // the pass that could clear it.
    let p = min(P.phosphor, 0.9995);
    // Rate per field. The reciprocal is what makes the control usable across
    // its range: k falls away as p approaches 1, so the top of the dial is
    // where the scope tubes live (seconds) while the middle is a hold of a
    // field or two — a real TV phosphor is gone well inside one field, so
    // anything visible as a trail on a picture tube is already past P22.
    let k = 8.0 * (1.0 - p) / p;
    let krgb = k * vec3f(1.0 + P.phosphorSkew, 1.0, 1.0 + 2.0 * P.phosphorSkew);
    var glowing = heldLight(i32(gid.x), i32(gid.y));
    // Lateral scatter in the layer: light does not leave through the grain that
    // emitted it, it bounces sideways through the deposit and the glass, and
    // what it scatters into is still glowing itself. So the spread is applied to
    // the held light every frame and compounds along the tail: the freshly
    // written edge stays sharp while old light is progressively softer and
    // wider, instead of the trail being a stack of hard copies. Moving a
    // fraction of the light to the four neighbours; a fraction, not a blur, so
    // total light is conserved.
    if (P.phosphorBleed > 0.0) {
      let side = heldLight(i32(gid.x) - 1, i32(gid.y))
        + heldLight(i32(gid.x) + 1, i32(gid.y))
        + heldLight(i32(gid.x), i32(gid.y) - 1)
        + heldLight(i32(gid.x), i32(gid.y) + 1);
      glowing = glowing + P.phosphorBleed * (side * 0.25 - glowing);
    }
    // A hyperbola approaches zero but never reaches it, so the faint end of a
    // long tail would otherwise sit on the glass forever. A slow first-order
    // leak underneath guarantees it lands.
    let tail = phosphorDecay(glowing, krgb) * 0.9995;
    // The afterglow is only the light the layer still owes beyond what the
    // current drive sustains (a steadily driven pixel owes nothing) — the
    // subtraction keeps a static picture at unity instead of ratcheting the
    // whole screen to white, while a departed object still leaves its full
    // tail, summing over whatever dim content it crosses. Summing in light,
    // which is the only place light sums; the old peak-hold branch took a
    // max() of two gamma-encoded values, an operator no part of a tube
    // performs, and it was the source of the hard-edged stacked stencils.
    let drive = emitted;
    emitted = drive + max(tail - phosphorDecay(drive, krgb) * 0.9995, vec3f(0.0));
    outc = gamutFit(toDrive(emitted));
  }
  // Debug views substitute what is displayed, not what is decoded: the
  // persistence state above is still carried, so switching a view on and off
  // does not leave the ping-pong buffer holding a frame from two frames back.
  var shown = outc;
  if (P.dbgView == 2.0) {
    let sn = (u32(f32(gid.x) / f32(ACTIVE_W) * f32(SPL))) + row * SPL;
    shown = vec3f((comp[sn] + 40.0) / 140.0);
  } else if (P.dbgView == 3.0) {
    shown = vec3f((d.lum - IRE_BLACK) / VIDEO_RANGE);
  } else if (P.dbgView == 4.0) {
    shown = vec3f(abs(d.us) / 40.0, abs(d.vs) / 40.0, 0.0);
  } else if (P.dbgView == 5.0) {
    shown = vec3f(d.liz / 40.0, abs(d.e) / PI, d.g / 2.0);
  } else if (P.dbgView == 6.0) {
    if (gid.y < ACTIVE_H - SCOPE_H) {
      // The picture stays, dimmed, above the band: a scope is for watching a
      // control move the signal, and the point of it is seeing both at once.
      // The dashes mark the line being traced.
      shown = outc * 0.4;
      if (gid.y == SCOPE_Y && (gid.x / 14u) % 2u == 0u) {
        shown = mix(shown, vec3f(0.8, 1.0, 0.5), 0.55);
      }
    } else {
      // The line under the cursor, found the way the picture finds its row, so
      // vertical size and roll carry the trace along with the content it is of.
      let srow = wrapRow(
        i32(u32(clamp(screenRowF(f32(SCOPE_Y), plain, split), 0.0, last)))
          + i32(floor(vroll)),
      );
      // Triggered on sync the way a monitor's timebase is, off the same offset
      // the decoder locked to — and off that alone. Bend, supply sag and audio
      // at the yoke are deflection faults: they move where the raster puts a
      // sample, not where the sample is in the line, so a scope that let them
      // shift the trace would be reporting a fault the signal does not have.
      let sBase = i32(srow * SPL) + i32(round(timing[srow]));
      // The samples this column spans, plus the next column's first — sharing
      // an endpoint is what makes a steep edge draw as a connected riser
      // instead of two dots with a gap. Filling min..max is also what gives a
      // modulated column its envelope: flat luma draws as a line, and anything
      // carrying subcarrier draws as a block as tall as its swing.
      //
      // At least a whole subcarrier cycle, though. 910 samples across 754
      // columns means a column spans one sample or two, and two adjacent
      // samples on the 4x lattice are 90 degrees apart — their spread is a
      // chord, not the swing, and which chord depends on where the column
      // happened to land. Sampling a quarter of a cycle drew the envelope as a
      // picket fence.
      let c0 = i32(f32(gid.x) * f32(SPL) / f32(ACTIVE_W));
      let c1 = max(c0 + 3, i32(f32(gid.x + 1u) * f32(SPL) / f32(ACTIVE_W)));
      var lo = 1e30;
      var hi = -1e30;
      for (var i = c0; i <= c1; i = i + 1) {
        let v = comp[clampIdx(sBase + i)];
        lo = min(lo, v);
        hi = max(hi, v);
      }
      // One subcarrier cycle averaged: on the 4x lattice the chroma sums to
      // zero over four samples, so this is the luma the envelope is riding.
      let mean = 0.25 * (comp[clampIdx(sBase + c0)]
        + comp[clampIdx(sBase + c0 + 1)]
        + comp[clampIdx(sBase + c0 + 2)]
        + comp[clampIdx(sBase + c0 + 3)]);
      // …and the same four samples demodulated is the colour that column is
      // carrying, which is what the icon paints its bars with. Referenced to
      // the burst the receiver locked to on this line, plus the tint control,
      // so the block under a bar is the hue the set is about to draw — a
      // spun burst spins the trace with it. The demod axis is not in it: a
      // sheared demodulator is a receiver fault, and this is the signal.
      var cu = 0.0;
      var cv = 0.0;
      for (var k = 0; k < 4; k = k + 1) {
        let idx = clampIdx(sBase + c0 + k);
        let d = comp[idx] - mean;
        let sc = carrier(idx, P.frame);
        cu = cu + 0.5 * d * sc.x;
        cv = cv + 0.5 * d * sc.y;
      }
      let sth = burstPhase(lineInfo[srow], P.killThresh) * P.burstLock + P.tint;
      let sce = cos(sth);
      let sse = sin(sth);
      let camp = length(vec2f(cu, cv));
      // Unit chroma: the block says *which* hue, and its height already says
      // how much, so a 10-IRE burst and a full-amplitude bar come out the same
      // colour at different sizes rather than one of them washed out.
      let cn = vec2f(cu * sce + cv * sse, cv * sce - cu * sse) / max(camp, 0.001);
      // Normalised on the widest channel rather than driven at a fixed
      // amplitude: the same matrix at a fixed drive clips blue long before
      // yellow, and a clipped channel is a rotated hue — which on the one
      // instrument that exists to be read is the wrong thing to be wrong.
      let drive = rgbOf(vec3f(0.0, cn));
      let hue = vec3f(0.5)
        + 0.5 * drive / max(max(abs(drive.x), abs(drive.y)), abs(drive.z));
      let ire = scopeIre(f32(gid.y));
      let perPx = (SCOPE_TOP_IRE - SCOPE_BOT_IRE) / f32(SCOPE_H);
      var v = vec3f(0.02, 0.025, 0.035);
      // Graticule at the levels worth reading against: sync tip, blanking,
      // setup, peak white. Sync depth and setup are then measurements rather
      // than impressions.
      let grat = min(
        min(abs(ire - IRE_SYNC), abs(ire - IRE_BLANK)),
        min(abs(ire - IRE_BLACK), abs(ire - (IRE_BLACK + VIDEO_RANGE))),
      );
      if (grat < perPx * 0.5) {
        v = vec3f(0.10, 0.13, 0.16);
      }
      if (ire >= lo - perPx * 0.5 && ire <= hi + perPx * 0.5) {
        // Monochrome content gets the instrument's own green rather than the
        // grey a zero-length chroma vector would give it, and the crossfade is
        // the chroma amplitude, so the trace says at a glance which parts of
        // the line are carrying colour at all.
        v = mix(
          vec3f(0.16, 0.85, 0.38),
          hue,
          clamp(camp / 6.0, 0.0, 1.0),
        );
      }
      if (abs(ire - mean) < perPx * 0.7) {
        v = vec3f(0.88, 1.0, 0.92);
      }
      shown = v;
    }
  }
  // The caption and the set's readout, over whatever the receiver made of the
  // picture. The chip that paints them counts the set's own scan lines and
  // samples, so they sit on the raster line and sample under the beam here:
  // they fold, collapse and breathe with the deflection, and do not roll.
  if (!offRaster && P.beamBlank < 1.0) {
    let scanX = u32(max(b0A + tjA, 0));
    if (P.cc != 0.0) {
      let cap = captionAt(scanX, rr);
      if (cap.y > 0.0) {
        shown = mix(shown, vec3f(0.0), P.ccBox * (1.0 - cap.x));
        shown = mix(shown, vec3f(1.0), cap.x);
      }
    }
    let tv = tvAt(scanX, rr);
    shown = mix(shown, vec3f(0.0), tv.y * (1.0 - tv.x));
    shown = mix(shown, TV_GREEN, tv.x);
  }
  // The gun's cutoff and gamma, applied as the screen is written (prelude):
  // crt_face then gathers emitted light and pays no pow per tap. The transfer
  // shapes the drive, so a gamma of 2 is a tube twice as steep as the one the
  // display expects, which is the look every preset was set up on.
  var light = toLight(gunTransfer(shown, P.crtCutoff, P.crtGamma));
  // Phosphor burn-in. Beam current wears the coating, so a patch's efficiency
  // falls with the dose it has taken, and the blue phosphor wears fastest, so a
  // worn patch goes dark and yellow-brown. The dose rides in the spare half of
  // the phosphor store, and this pass copies it across whatever the controls
  // say, because nothing in a tube undoes wear: a rate turned back to zero
  // leaves the glass as it is, and only `resetSignal` clears it. The light the gun actually
  // puts out is what wears the patch, so the dose is taken after the gun
  // transfer and on the caption too, which is lit off the same coating.
  //
  // The accumulator is an f16, and a field's increment at a low rate is well
  // under its half-ulp once the dose has grown, so the wear would stall at
  // whatever level rounds back to itself. Dithering the rounding by a ulp
  // lands the increment in expectation.
  var dose = heldDose(pi);
  if (P.burnDepth <= 0.0 && P.burnRate <= 0.0) {
    // both controls at zero is the one way to a fresh tube
    dose = 0.0;
  }
  if (dose > 0.0 || P.burnRate > 0.0) {
    let eff = 1.0 / (1.0 + P.burnDepth * dose * vec3f(0.75, 1.0, 1.5));
    if (P.burnRate > 0.0) {
      let jitter = (rand01(pi ^ (P.frame * 0x9E3779B9u)) - 0.5) * dose * 0.00098;
      dose = min(dose + P.burnRate * luma(light) + jitter, 64.0);
    }
    light = light * eff;
  }
  // Always stored, even with persistence off: the buffer is what the layer is
  // holding, and if it went stale while the control sat at 0 then turning the
  // control up would light the glass with whatever field it was parked on.
  storeLight(pi, emitted, dose);
  // The screen is light from here on, as an sRGB byte: crt_face reads it
  // through an sRGB view, so its gathers get linear light off the sampler.
  textureStore(outTex, vec2i(gid.xy), vec4f(toDrive(light), 1.0));
}
