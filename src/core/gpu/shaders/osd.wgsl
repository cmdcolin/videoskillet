// A deck's on-screen display: the word its character chip keys into the output
// when the transport moves.
//
// The chip restarts its dot clock on each line's sync edge (`osd_sync.wgsl`),
// so a row of letters carries that line's time-base error with the picture,
// and noise on the edge leaves the strokes ragged. The dot clock is an LC
// oscillator unrelated to the subcarrier, so its dots fall two or three
// samples wide. A dot row is one line of each field (prelude `osdDotRow`).
//
// The key replaces the signal where a letter stands, chroma included. With no
// lock on its tape the deck mutes to blue from its own sync generator, so the
// blue line is whole and on house timing, sync and burst included.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read_write> comp: array<f32>;
@group(0) @binding(2) var<storage, read> rom: array<u32>;
@group(0) @binding(3) var<storage, read> edges: array<f32>;

const DOT_W = 14.318182 / 5.5;
const WHITE_Y = 0.9;
const EDGE_IRE = IRE_BLACK;
// Its chroma swing keeps the subcarrier's trough above the sync slice.
const BLUE = vec3f(0.1, 0.2, 0.7);
const OSD_WG = 64u;

// The counter's line, H:MM:SS with a minus ahead of it before the take began.
fn counterGlyph(cell: u32) -> u32 {
  let t = u32(floor(abs(P.osdCounterS)));
  let lead = select(0u, 1u, P.osdCounterS <= -1.0);
  let h = (t / 3600u) % 10u;
  let m = (t / 60u) % 60u;
  let s = t % 60u;
  let digits = array<u32, 7>(h, 10u, m / 10u, m % 10u, 10u, s / 10u, s % 10u);
  var glyph = 0u;
  if (cell < lead) {
    glyph = OSD_MINUS;
  } else if (cell - lead < 7u) {
    let d = digits[cell - lead];
    glyph = select(OSD_DIGIT_0 + d, OSD_COLON, d == 10u);
  }
  return glyph;
}

fn lit(label: u32, dx: i32, dy: i32) -> bool {
  var on = false;
  if (dx >= 0 && dy >= 0 && dx < i32(OSD_LABEL_CELLS * OSD_CELL_W) && dy < i32(OSD_LABEL_ROWS * OSD_CELL_H)) {
    let cell = u32(dx) / OSD_CELL_W;
    let line = u32(dy) / OSD_CELL_H;
    let tracking = label == OSD_TRACKING;
    let marked = tracking && line == 1u && cell == u32(P.osdBar + 0.5);
    let counted = !tracking && line == 1u && P.osdCounter > 0.5;
    var glyph = rom[(label * OSD_LABEL_ROWS + line) * OSD_LABEL_CELLS + cell];
    if (marked) {
      glyph = OSD_MARKER;
    } else if (counted) {
      glyph = counterGlyph(cell);
    }
    on = ((rom[OSD_GLYPH_BASE + glyph * OSD_CELL_H + u32(dy) % OSD_CELL_H] >> (u32(dx) % OSD_CELL_W)) & 1u) != 0u;
  }
  return on;
}

fn edged(label: u32, dx: i32, dy: i32) -> bool {
  var on = false;
  if (P.osdEdge > 1.5) {
    on = lit(label, dx - 1, dy - 1);
  } else {
    for (var j = -1; j <= 1 && !on; j = j + 1) {
      for (var i = -1; i <= 1 && !on; i = i + 1) {
        on = lit(label, dx + i, dy + j);
      }
    }
  }
  return on;
}

fn blueAt(row: u32, s: u32, n: u32) -> f32 {
  let slot = ntscLineSlot(row, s, n, P.frame, 0.0);
  let yuv = yuvOf(BLUE);
  return select(slot.value, activeComposite(yuv.x, yuv.y, yuv.z, carrier(n, P.frame), 1.0, 0.0), slot.picture);
}

@compute @workgroup_size(OSD_WG, 1, 1)
fn main(
  @builtin(workgroup_id) wid: vec3u,
  @builtin(local_invocation_index) lid: u32,
) {
  let row = wid.y;
  let muted = P.osdBlue > 0.5;
  let dy = osdDotRow(row, P.osdY, P.osdSize);
  let inBand = osdInBand(row, dy);
  if (muted || inBand) {
    let label = u32(P.osdLabel + 0.5);
    let start = select(edges[row], 0.0, muted) + f32(ACTIVE_START) + P.osdX * f32(ACTIVE_W);
    let letter = IRE_BLACK + VIDEO_RANGE * WHITE_Y * P.osdLevel;
    for (var s = lid; s < SPL; s = s + OSD_WG) {
      let n = row * SPL + s;
      if (muted) {
        comp[n] = blueAt(row, s, n);
      }
      if (inBand && s >= ACTIVE_START && s < ACTIVE_START + ACTIVE_W) {
        let dx = i32(floor((f32(s) - start) / (DOT_W * P.osdSize)));
        if (lit(label, dx, dy)) {
          comp[n] = letter;
        } else if (P.osdEdge > 0.5 && edged(label, dx, dy)) {
          comp[n] = EDGE_IRE;
        }
      }
    }
  }
}
