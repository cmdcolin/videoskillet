// A character generator standing at the switcher, keyed onto the program bus.
//
// The other end of the same words. `caption.wgsl` is a decoder inside the set
// recovering text off line 21; this is the box that keyed the same text into
// the picture before it ever left the plant, which is what an open caption was.
// Run both and they come apart as the chain degrades: this one is picture, so
// it is torn and smeared and rainbowed by everything downstream and never
// misspelled, and the closed one is data, so it is spelled wrong and never
// moves.
//
// What makes a CG a CG rather than an overlay is that it puts out **two wires,
// fill and key**, and every bent-chyron artifact is those two coming apart. The
// key is generated at the character's own edges; the fill is video. Trim the
// timing between them and the matte slides off the letters.
//
// It writes into the program composite in place, which is safe because every
// thread reads and writes its own sample — the key's neighbourhood is read out
// of the font ROM, and the fill's out of the frame store, never out of the
// signal being written.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read_write> comp: array<f32>;
@group(0) @binding(2) var<storage, read> cg: array<u32>;
@group(0) @binding(3) var<storage, read> loopBus: array<f32>;
// The key as it was, one value for each sample of the picture.
@group(0) @binding(4) var<storage, read_write> keyWas: array<f32>;

// This box's own font ROM, with its own pins held on it. The caption decoder in
// the set has a chip of its own and bends of its own — two boxes, so bending
// one says nothing about the other. The wiring is shared because the part is:
// `romAddr` and `romData` in the prelude, called here with this box's knobs.
//
// `line` is the raster line the box is keying into, counted from the top of the
// picture. A horizontal reset the address counter misses leaves the count
// growing line by line, so the damage runs down the lower third.
fn cgRom(glyph: u32, row: u32, line: u32) -> u32 {
  let addr = romAddr(
    glyph, row, P.cgRomStride, P.cgRomCross, P.cgRomAddr,
    counterSlip(P.cgRomSlip, P.frame, ROM_SPAN)
      + counterSlip(P.cgRomLineSlip, line, ROM_SPAN),
  );
  var bits = ROM_ERASED;
  if (addr < ROM_FONT) {
    bits = cg[addr];
  }
  return romData(bits, addr, ROM_DIE_CG, P.cgRomRot, P.cgRomData);
}

// The raw key at a point on the picture: 1 inside a lit dot, 0 outside. Sampled
// analytically rather than gathered, so the key can be read at a position the
// fill is not at — which is the whole of what a timing trim does.
fn cgInk(x: f32, y: f32) -> f32 {
  let cw = P.cgScale * f32(GLYPH_W);
  let ch = P.cgScale * f32(GLYPH_H);
  let px = x - P.cgX * f32(ACTIVE_W);
  let py = y - P.cgY * f32(ACTIVE_H);
  if (px < 0.0 || py < 0.0) {
    return 0.0;
  }
  let col = u32(px / cw);
  let row = u32(py / ch);
  let cells = max(cg[CG_CELLS], CC_COLS);
  if (col >= CC_COLS || row >= cells / CC_COLS) {
    return 0.0;
  }
  let cell = cg[CC_PAGE + pageAddr(row, col, P.cgPageAddr, counterSlip(P.cgPageSlip, P.frame, cells), cells)];
  if ((cell & CC_SET) == 0u) {
    return 0.0;
  }
  let gx = u32((px - f32(col) * cw) / P.cgScale);
  let gy = u32((py - f32(row) * ch) / P.cgScale);
  if (gx >= GLYPH_W || gy >= GLYPH_H) {
    return 0.0;
  }
  // A block graphic is wired straight from its code: each pair of blocks fills four
  // dots a side for a third of the cell. The data bus is the same one, so a pin
  // held on it stripes a drawing as it does a letter.
  if ((cell & CC_MOSAIC) != 0u) {
    let pair = cell >> (gy / (GLYPH_H / 3u) * 2u);
    let dots = select(0u, 0x0fu, (pair & 1u) != 0u) | select(0u, 0xf0u, (pair & 2u) != 0u);
    return f32((romData(dots, ROM_FONT + gy, ROM_DIE_CG, P.cgRomRot, P.cgRomData) >> gx) & 1u);
  }
  return f32((cgRom(cell & 0xffu, gy, u32(max(y, 0.0))) >> gx) & 1u);
}

// The key memory of an effects box, which kept the cut-out shape and let it run
// down, so a title that moved left itself behind. The memory is a value a sample
// that falls by the same step every frame, and the live key fills it up again.
//
// The memory was a few bits deep, and what reads it is a slicer with noise on it.
// At full grain each short dash of the line lets go all at once, at a level of its
// own that stays put, so an old key breaks up like worn tape and never flickers.
fn keyTrail(at: u32, x: u32, line: u32, body: f32) -> f32 {
  let left = max(body, keyWas[at] - P.cgTrailFall);
  keyWas[at] = left;
  let seed = pcg(line * 7919u);
  let level = rand01(seed ^ (((x + (seed & 7u)) / 5u) * 2654435761u));
  return max(body, mix(left, step(level, left) * step(0.001, left), P.cgTrailGrain));
}

// The key through the box's own key-processing amplifier, which is narrower
// than the video path and is the only reason a key has a soft edge at all.
//
// Horizontal only, and that asymmetry is not a shortcut — it is the same one
// the chroma keyer has, for the same reason. This is a line of signal, not a
// picture: there is no vertical neighbour on this wire.
fn cgKeyAt(x: f32, y: f32) -> f32 {
  if (P.cgSoft < 0.5) {
    return cgInk(x, y);
  }
  var acc = 0.0;
  for (var k = -3; k <= 3; k = k + 1) {
    acc = acc + cgInk(x + f32(k) * P.cgSoft / 3.0, y);
  }
  return acc / 7.0;
}

// The store's chroma, separated by the same comb as mix_b's `storeChroma`: a
// bandpass at fsc along the line, less the mean of the lines above and below,
// where the subcarrier has inverted.
fn storeBand(i: i32) -> f32 {
  return 0.5 * loopBus[clampIdx(i)]
    - 0.25 * (loopBus[clampIdx(i - 2)] + loopBus[clampIdx(i + 2)]);
}

fn storeChroma(i: i32) -> f32 {
  let line = i32(SPL);
  return 0.5 * storeBand(i)
    - 0.25 * (storeBand(i - line) + storeBand(i + line));
}

// The fill input patched to the mixer loop's frame store. The store records
// the program at the end of every frame, this box included, so letters filled
// from it hold whatever was inside them the frame before: a still that only
// changes where the loop or the store's strobe changes it. Inverted, the
// raster is the store and program shows through the letters.
//
// Colour framed: a frame read out on the other subcarrier phase from the one
// it was written on gets its chroma inverted, which is a half turn of the
// mix_b trim. Until the page's link has loaded the store is tracking program,
// so the fill is program too.
fn busFill(n: u32, program: f32) -> f32 {
  if (P.cgBus < 1.5) {
    return program;
  }
  if (P.cgFlip > 0.5) {
    return loopBus[n] - 2.0 * storeChroma(i32(n));
  }
  return loopBus[n];
}

// The box's own characters as video, at the fill level and in the colour its
// generator lays them in: luma plus quadrature chroma on the house carrier, so
// coloured type dot-crawls and is decoded like any other colour.
fn charFill(n: u32, ink: f32) -> f32 {
  let sc = carrier(n, P.frame);
  let chroma = VIDEO_RANGE * P.cgSat * (cos(P.cgHue) * sc.x + sin(P.cgHue) * sc.y);
  return mix(IRE_BLACK, P.cgFill + chroma, ink);
}

// The comparator the processed key is sliced at. On a photograph this is where
// a matte's edge lands; on type it is stroke weight — down, and thin strokes
// fuse and the line grows a halo; up, and stems drop out of the middle of
// words.
fn cgSlice(k: f32) -> f32 {
  return smoothstep(P.cgClip, min(P.cgClip + 0.15, 1.0), k);
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let row = gid.y;
  let s = gid.x;
  if (s >= SPL) {
    return;
  }
  // Active picture only. A CG keys into video and has no business anywhere near
  // sync — a box that stamped over the vertical interval would be a box that
  // stopped the set locking, which is a different fault entirely.
  if (row < ACTIVE_TOP || row >= ACTIVE_TOP + ACTIVE_H
      || s < ACTIVE_START || s >= ACTIVE_START + ACTIVE_W) {
    return;
  }
  let x = f32(s - ACTIVE_START);
  let y = f32(row - ACTIVE_TOP);

  let n = row * SPL + s;

  // The key wire, read at its own position. The key path and the video path are
  // different lengths of circuit and a real box trims the difference out; what
  // a mis-set trim does to *type* is the thing worth having. Where the key is
  // open and the fill has not arrived, the box hands over its own black — so
  // one side of every stem grows a hard shadow. Where the fill is lit and the
  // key has closed, program shows straight through the letter. Far enough out
  // and the two shapes stop overlapping at all, which leaves an outline with
  // nothing inside it.
  let kx = x + P.cgKeyDelay;
  let body = cgSlice(cgKeyAt(kx, y));
  var trail = body;
  if (P.cgTrailFall > 0.0) {
    trail = keyTrail((row - ACTIVE_TOP) * ACTIVE_W + s - ACTIVE_START, s, row, body);
  }
  var matte = trail;

  // The edge generator, OR-ed into the key rather than drawn separately —
  // which is how the box made a border out of one extra tap. The matte widens
  // to the shadow's shape and the fill is black out there, so the shadow is
  // what the widened hole shows. Bending the two delays apart is what detaches
  // it and walks it in front of the type instead of behind it.
  if (P.cgEdgeX != 0.0 || P.cgEdgeY != 0.0) {
    let edge = cgSlice(cgKeyAt(kx - P.cgEdgeX, y - P.cgEdgeY));
    matte = max(matte, edge);
    // The live letter's edge falls in front of what an older one left.
    trail = max(body, trail * (1.0 - edge));
  }
  // What is left of an older letter is the shape alone, at half the light of a live
  // one. Behind a hole that is closing there is only the box's black.
  let old = select(0.5 * step(0.001, trail - body), 0.0, P.cgInvert > 0.5);
  let lit = max(body, old);

  // The fill wire. From the box itself it is the characters as *video*, black
  // where they are not. This is the half that makes the box a keyer rather
  // than an overlay, and it is why the trim above has anything to do.
  //
  // The fill is authored in IRE and can be pushed past peak white, which is not
  // a guard rail left off: type at full swing is the harshest thing a composite
  // path ever carries, and everything downstream that reacts to level — the
  // AGC, the tape, the sound detector's limiter — reacts to it here.
  //
  // From the loop bus the fill is a whole picture, so the trim only moves the
  // cut. The edge generator still fills its border with its own black, which is
  // what keeps a drop shadow under type filled from another picture.
  // A trimmed box reads its fill at the key's own position, so the key already
  // sliced above is the fill's ink.
  var fill = 0.0;
  if (P.cgBus > 0.5) {
    fill = mix(busFill(n, comp[n]), IRE_BLACK, matte - trail);
  } else if (P.cgKeyDelay == 0.0) {
    fill = charFill(n, lit);
  } else {
    fill = charFill(n, cgSlice(cgKeyAt(x, y)));
  }
  if (P.cgInvert > 0.5) {
    // A downstream keyer inverted cuts letter-shaped holes in a full-frame
    // fill, and it does that across the whole raster rather than inside the
    // block — the key's domain is the picture, not the type.
    matte = 1.0 - matte;
  }

  comp[n] = mix(comp[n], fill, P.cgMix * matte);
}
