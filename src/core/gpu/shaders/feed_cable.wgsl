// The cable half of one source's feed: the S-video lead out of the deck, the
// cable, the plug and the termination at the mixer. A fault here damages one
// signal alone and everything downstream (the other input, the sync fight, the
// receiver) reacts to the difference. feed_deck.wgsl is the half ahead of it,
// and its header holds the trap to know before adding a block to either.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> deck: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;
@group(0) @binding(3) var<storage, read> filters: array<f32>;

// The termination's echo reaches this many samples back.
const ECHO_LAG = 5u;
// Snow deviates staged once per workgroup: the 1-2-1 band-limit below reads
// each neighbour's deviate, and gauss() is Box-Muller — the same redundancy
// channel.wgsl stages away.
var<workgroup> tileNs: array<f32, TILE_WG + 2u + ECHO_LAG>;
// tileOut holds the feed's output for the workgroup's samples and the ECHO_LAG
// samples before them.
var<workgroup> tileOut: array<f32, TILE_WG + ECHO_LAG>;
// The chroma bandpass's half-width, in samples.
const BP_REACH = (CHROMA_BP_TAPS - 1u) / 2u;
// The capacitor's sum reads each sample beside the one two before it.
const CAP_PAD = CAP_REACH + 1u;
// The luma wire, once its pin is out, runs unterminated beside the chroma wire
// and couples into it through the lead's capacitance: about 100 pF into 75 Ω, a
// 7.5 ns time constant, which is a tenth of a 70 ns sample. A capacitor passes
// the wire's change, so the chroma wire gains that tenth of luma's first
// difference.
const XTALK = 0.107;
// tileDeck stages the deck half's output from DECK_PAD samples before the
// workgroup's first sample to BP_REACH after its last, which covers the
// termination's echo, the capacitor's charge and the chroma bandpass around
// every sample the cable half reads.
const DECK_PAD = ECHO_LAG + CAP_PAD;
var<workgroup> tileDeck: array<f32, TILE_WG + DECK_PAD + BP_REACH>;

// The chroma bandpass of the deck half at tile index j.
fn deckChroma(j: u32) -> f32 {
  var c = filters[SEC_CHROMA_BP * FILTER_STRIDE + BP_REACH] * tileDeck[j];
  for (var k = 0u; k < BP_REACH; k = k + 1u) {
    c = c + filters[SEC_CHROMA_BP * FILTER_STRIDE + k] * (tileDeck[j + k - BP_REACH] + tileDeck[j + BP_REACH - k]);
  }
  return c;
}

// The deck's S-video out, as the feed's lead hands it to the mixer's jack.
// The synth's boxes count as part of the deck: they sit ahead of its
// separator, so the bandpass strips the synth's slow sync along with the luma.
// The deck separates C from its own composite with a chroma bandpass, so C
// also carries the luma detail near the subcarrier. With the pin in, the
// sample at tile index i is pinned against the bandpass of the deck half
// around it.
//
// A lead wired as the mirror image of its plug puts an adapter's chroma
// capacitor in series with Y, so luma and sync arrive as their edges and C
// arrives direct. The capacitor's charge is a one-pole lowpass of Y, and
// averaging samples half a subcarrier cycle apart keeps C out of it.
//
// With the luma pin out, the luma wire's edges couple into the chroma wire, in
// proportion to how much of the luma pin is out. The chroma pin's side is left
// out: its subcarrier and burst would couple into the luma wire, and the set's
// colour gain would turn that weak burst up to full colour, so the picture is no
// longer black and white at the chroma pin's end.
//
// A half-seated plug opens one signal pin in bands of lines (connector modes 3
// and 4), and an open pin there is that pin fully out.
fn leadAt(i: u32, row: u32) -> f32 {
  let v = tileDeck[i];
  var out = v;
  var load = 1.0;
  if (P.seriesCap > 0.0) {
    var w = 0.5 * (1.0 - P.seriesCap) / (1.0 - pow(P.seriesCap, f32(CAP_REACH)));
    var charge = 0.0;
    for (var k = 0u; k < CAP_REACH; k = k + 1u) {
      charge = charge + w * (tileDeck[i - k] + tileDeck[i - k - 2u]);
      w = w * P.seriesCap;
    }
    load = CAP_LOAD;
    out = load * (v - charge);
  }
  var pin = P.chromaPinOnly;
  if (P.connectorMode > 2.5 && signalPinOpen(row, P.frame, P.gen, P.connectorGlitch)) {
    pin = select(1.0, -1.0, P.connectorMode > 3.5);
  }
  if (pin != 0.0) {
    let c = deckChroma(i);
    let cBefore = deckChroma(i - 1u);
    let lumaEdge = (v - c) - (tileDeck[i - 1u] - cBefore);
    out = chromaPin(out, load * c, pin) + XTALK * max(pin, 0.0) * load * lumaEdge;
  }
  return out;
}

// cableAt carries the lead's sample v at n down the cable and through the
// plug, up to the termination. `slot` is the sample's place in the
// workgroup's noise tile. The snow and the hum reach the jack whichever pin
// touches: the snow is picked up on the C wire too, and the hum rides the
// shield.
fn cableAt(v: f32, n: u32, slot: u32) -> f32 {
  let row = n / SPL;
  let s = n % SPL;
  var out = v;

  // Additive noise (snow), 1-2-1 band-limited. Deliberately not the program
  // bus's tilted floor: the tilt is an FM discriminator's triangular noise,
  // which belongs to a deck's playback electronics, and a feed's snow is what
  // the cable out of it picks up — RF and thermal, flat across the video band.
  // (It is also a field packFeed does not override, so taking it here would be
  // the trap this file's header warns about.)
  if (P.noiseSigma > 0.0) {
    let cn = slot;
    out = out + P.noiseSigma * 0.4082 * (tileNs[cn - 1u] + 2.0 * tileNs[cn] + tileNs[cn + 1u]);
  }

  // Ground loop on this input's cable alone. A loop needs two earthed boxes
  // joined by a shield, so it is a property of one *run* — this deck's mains
  // outlet against the mixer's — and a hum bar on the program bus cannot say
  // which cable is carrying it. Injected in series along the run, so it lifts
  // this source's sync tips with its picture: the receiver's AGC and hold chase
  // A's level sixty times a second while B's sits still, and which of the two
  // wins the sync fight alternates with the hum phase — the reason a ground
  // loop in a two-deck rig rolls the picture rather than just barring it.
  //
  // Signed, because the two ends of a split-phase service are 180 degrees
  // apart: same amplitude, opposite leg, and two feeds on opposite legs push
  // their bars against each other instead of together.
  //
  // The bar rides this source's own raster, so under the dirty sum B's travels
  // with B's picture through the slip and roll while A's stays put — which is
  // what tells the two cables apart on screen.
  if (P.humAmp != 0.0) {
    out = out + P.humAmp * sin(humPhase(f32(row), P.frame));
  }

  // The plug at the mixer's input jack going intermittent, on this input alone
  // (prelude `connectorAt`). On the output raster, not the tape: the connector
  // is at the far end of the cable, downstream of everything the deck did.
  out = connectorAt(out, row, n, P.frame, P.gen, P.connectorGlitch, P.connectorMode);

  // A dirty pot clipped into this cable (prelude `potAt`), between the plug
  // and the input's terminator.
  if (P.potOhms > 0.0 || P.potSpeed > 0.0) {
    out = potAt(out, row, s, n, P.frame, P.gen, P.potOhms, P.potSpeed);
  }

  // Hard polarity flip on this feed's connector: whole waveform negated, sync
  // and burst included. Unlike a negative bus gain this holds regardless of
  // what the mixer is doing — the fault is in the cable, not the fader.
  out = mix(out, -out, P.polarityFlip);
  return out;
}

// The termination's echo is the feed's own output five samples back. A
// workgroup's first five samples need the five before its tile, which another
// workgroup computes, so while the line is open each workgroup computes those
// five again. Every stage depends only on the sample's position, so both
// copies agree. The deck half is staged wide enough for the echo and, with the
// pin in, for the chroma bandpass.
@compute @workgroup_size(TILE_WG, 1, 1)
fn main(
  @builtin(global_invocation_id) gid: vec3u,
  @builtin(local_invocation_id) lid: vec3u,
  @builtin(workgroup_id) wid: vec3u,
) {
  let row = wid.y;
  let n0 = row * SPL + wid.x * TILE_WG;
  if (P.noiseSigma > 0.0) {
    let ns = pcg(P.frame * 2654435761u + P.gen * 2246822519u);
    // slot i is global index n0 + i - 1 - ECHO_LAG
    for (var i = lid.x; i < TILE_WG + 2u + ECHO_LAG; i = i + TILE_WG) {
      tileNs[i] = gauss((n0 + i - 1u - ECHO_LAG) ^ ns);
    }
  }
  // tile index i is global index n0 + i - DECK_PAD
  let open = P.termination > 0.0;
  let pinned = P.chromaPinOnly != 0.0 || (P.connectorMode > 2.5 && P.connectorGlitch > 0.0);
  let back = select(select(0u, BP_REACH + 1u, pinned), CAP_PAD, P.seriesCap > 0.0);
  let lo = DECK_PAD - select(0u, ECHO_LAG, open) - back;
  let hi = DECK_PAD + TILE_WG + select(0u, BP_REACH, pinned);
  for (var i = lo + lid.x; i < hi; i = i + TILE_WG) {
    tileDeck[i] = deck[clampIdx(i32(n0 + i) - i32(DECK_PAD))];
  }
  workgroupBarrier();

  let s = gid.x;
  let n = row * SPL + s;
  let live = s < SPL && row < NLINES;
  var out = 0.0;
  if (live) {
    out = cableAt(leadAt(DECK_PAD + lid.x, row), n, lid.x + 1u + ECHO_LAG);
  }

  // Cable termination fault on this feed alone (prelude `terminate`). Only an
  // open line echoes.
  var echo = 0.0;
  if (open) {
    if (lid.x < ECHO_LAG) {
      let e = max(i32(n0) - i32(ECHO_LAG) + i32(lid.x), 0);
      tileOut[lid.x] = cableAt(leadAt(DECK_PAD - ECHO_LAG + lid.x, u32(e) / SPL), u32(e), u32(e - i32(n0) + i32(1u + ECHO_LAG)));
    }
    tileOut[lid.x + ECHO_LAG] = out;
  }
  // Outside the branch: the feed was the only shader with a barrier inside an
  // `if`, and some Adreno drivers refused it (docs/OPTIMIZATIONS.md).
  workgroupBarrier();
  if (open) {
    echo = tileOut[lid.x];
  }
  out = terminate(out, P.termination, echo);

  if (live) {
    dst[n] = out;
  }
}
