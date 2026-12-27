// Camera-at-monitor feedback: the previous frame's CRT face (faceTex, the
// glowing screen from crt_face — not the raw decode) is re-photographed through
// a camera model — affine reframe, lens defocus + vignette, the pickup tube's
// target, then the sensor's black cut and full-well saturation — and mixed
// with the live source.
// The nonlinearity is what makes the loop organic: bright cores bloom, dim
// trails decay into black instead of hovering as gray copies. The result is
// the encoder input, so every generation traverses the full analog chain.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var prevTex: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var inputTex: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(5) var<storage, read> timing: array<f32>;
// The pickup tube's target: the charge the reading beam left behind last
// field, as linear light, two f16 per pixel pair like the phosphor store in
// decode. The fourth f16 is the negative the target's glass holds (`stick`).
// Read and written at the same pixel only, so one buffer serves.
@group(0) @binding(6) var<storage, read_write> tube: array<u32>;
@group(0) @binding(7) var<storage, read> synthLine: array<vec2f>;

// A vidicon reads its picture off a photoconductive target by scanning it with
// an electron beam that discharges each element to cathode potential. The beam
// does that imperfectly in two ways, and both are the look of a tube camera.
//
// Lag: a faintly charged element barely attracts the beam, so the beam lands
// in full on a bright element and glances off a dim one, leaving charge behind
// to be read next field, and the next. Dark detail smears behind motion while
// highlights are read clean. The red tube of a three-tube camera lags most, so
// what lingers goes orange.
//
// Comet tails: the beam can carry only so much current per field. A highlight
// charges its element past that, the beam takes several fields to drain it,
// and a moving light leaves a trail that holds the cap's brightness and then
// collapses. The target itself saturates, which bounds how long a tail a
// static light can bank.
const LAG_K = vec3f(0.21, 0.15, 0.12);
const COMET_CAP = vec3f(0.85, 1.0, 1.2);
const TARGET_MAX = 24.0;

fn tubeRead(pi: u32, light: vec3f) -> vec3f {
  let i = pi * 2u;
  let rg = unpack2x16float(tube[i]);
  var t = vec3f(rg.x, rg.y, unpack2x16float(tube[i + 1u]).x) + light;
  let darkEff = 1.0 - 0.95 * P.fbLag;
  var d = t * (t + darkEff * LAG_K) / (t + LAG_K);
  if (P.fbComet > 0.0) {
    // The beam's current against target voltage is a soft knee, so the cap
    // rounds in and a tail fades out over its last fields where a hard cap
    // would hold and then cut.
    let cap = COMET_CAP * 0.4 * pow(20.0, 1.0 - P.fbComet);
    t = min(t, cap * TARGET_MAX);
    d = d * cap / sqrt(d * d + cap * cap);
  }
  let left = t - d;
  tube[i] = pack2x16float(left.rg);
  tube[i + 1u] = pack2x16float(vec2f(left.b, 0.0));
  return d;
}

// The slot's picture as the file holds it. Bob-deinterlace: a capture card
// weaves NTSC's two time-staggered fields into one raster, so motion combs.
// Rebuild the whole frame from the even field alone by interpolating between
// its lines — combing gone, at half the vertical resolution (authentic 240p).
// Landing the linear sampler on exact even-line centers keeps each field line
// clean; only the vertical fill lerps.
//
// The mirror and the turn are the source's (srcMirror, tubeTurn), so they go in
// here: every offset the capture band and the colorizer step by is then on the
// raster's own axis. A set on its side has its camera turned with it, so the
// picture reaches the raster rotated and stands upright on the glass.
fn pick(at: vec2f) -> vec3f {
  let r = select(at, vec2f(1.0 - at.y, at.x), P.tubeTurn > 0.5);
  let suv = vec2f(select(r.x, 1.0 - r.x, P.srcMirror > 0.5), r.y);
  if (P.deint < 0.5) {
    return textureSampleLevel(srcTex, samp, suv, 0.0).rgb;
  }
  let sh = f32(textureDimensions(srcTex).y);
  let sy = suv.y * sh - 0.5;
  let e = floor(sy * 0.5) * 2.0;
  let f = clamp((sy - e) * 0.5, 0.0, 1.0);
  let a = textureSampleLevel(srcTex, samp, vec2f(suv.x, (e + 0.5) / sh), 0.0).rgb;
  let b = textureSampleLevel(srcTex, samp, vec2f(suv.x, (e + 2.5) / sh), 0.0).rgb;
  return mix(a, b, f);
}

// The I and Q axes as RGB directions, both zero under luma()'s weights, so
// carrier noise lands as a hue and saturation error and never as brightness.
const I_DIR = vec3f(0.956, -0.272, -1.106);
const Q_DIR = vec3f(0.621, -0.647, 1.703);

fn gaussW(d: f32, sigma: f32) -> f32 {
  return exp(-0.5 * d * d / (sigma * sigma));
}

// A file digitised off a tape carries the deck's Y/C output through the
// capture card: luma through the FM path's band, chroma through color-under's
// far narrower one and a little late behind it, each with its own path's noise.
// Horizontal only, as the tape's losses are; the vertical half of a capture is
// the bob in pick(). All of it is in the file before this chain encodes it,
// which is the whole point: the tape damage downstream lands on a picture that
// was already a tape.
//
// Each band is a Gaussian gather of at most nine taps: past sigma = 1 the taps
// spread out with it rather than multiplying, the sampler's bilinear fill
// covering the gaps, so the narrowest band costs what a wide one does. The
// chroma carrier's noise had to come back through that same narrow band, which
// is why it arrives as blotches rather than speckle: it is drawn on a lattice
// of the band's correlation length — a half-cycle of B, which is 3.8 sigma —
// instead of under the sparse taps, where it would have come out per-pixel
// again. Per line and seeded on the deck's frame,
// so the blotches streak along the sweep and a paused deck holds its grain with
// its picture. `sx` is one active sample in source uv.
fn tapSpan(sigma: f32) -> vec2f {
  if (sigma <= 1.0) {
    return vec2f(ceil(sigma * 3.0), 1.0);
  }
  return vec2f(4.0, sigma * 0.75);
}

fn capture(suv: vec2f, sx: f32, xy: vec2u) -> vec3f {
  let seed = P.srcFrame * 2654435761u + xy.y * 40961u;
  let ls = tapSpan(P.capLumaSigma);
  let lsig = max(P.capLumaSigma, 1e-3);
  var y = 0.0;
  var wy = 0.0;
  for (var d = -ls.x; d <= ls.x; d += 1.0) {
    let w = gaussW(d * ls.y, lsig);
    y += luma(pick(suv + vec2f(d * ls.y * sx, 0.0))) * w;
    wy += w;
  }
  let cs = tapSpan(P.capChromaSigma);
  let csig = max(P.capChromaSigma, 1e-3);
  var c = vec3f(0.0);
  var wc = 0.0;
  for (var d = -cs.x; d <= cs.x; d += 1.0) {
    let w = gaussW(d * cs.y, csig);
    let p = pick(suv + vec2f((d * cs.y - P.capYcDelay) * sx, 0.0));
    c += (p - vec3f(luma(p))) * w;
    wc += w;
  }
  let cell = f32(xy.x) / max(1.0, 3.8 * P.capChromaSigma);
  let i = u32(floor(cell));
  let s0 = pcg(seed + i * 613u);
  let s1 = pcg(seed + (i + 1u) * 613u);
  let n = mix(
    vec2f(gauss(s0), gauss(s0 ^ 0x68E31DA4u)),
    vec2f(gauss(s1), gauss(s1 ^ 0x68E31DA4u)),
    smoothstep(0.0, 1.0, fract(cell)),
  );
  let grain = gauss(pcg(seed + xy.x * 613u + 0x9E3779B9u)) * P.capNoise;
  return vec3f(y / wy + grain) + c / wc + (n.x * I_DIR + n.y * Q_DIR) * P.capChromaNoise;
}

fn staticAt(xy: vec2u) -> vec3f {
  return snowSource(
    0u,
    P.srcNoise,
    xy,
    noiseFrame(P.srcFrame, P.srcNoiseHold),
    P.srcNoiseGrain,
    P.srcNoiseLine,
    P.srcNoiseLevel,
  );
}

// One tap of the filter below, `d` radii from the pixel. With static on the slot
// it taps the static, because the texture still holds the clip that was there.
fn colorTap(suv: vec2f, xy: vec2f, d: vec2f, step: vec2f) -> f32 {
  if (P.srcNoise < 0.5) {
    return luma(pick(suv + d * step));
  }
  let at = clamp(xy + d * P.synthColorSoft, vec2f(0.0), vec2f(f32(ACTIVE_W - 1u), f32(ACTIVE_H - 1u)));
  return staticAt(vec2u(at)).r;
}

// The colorizer's own input filter — the lowpass a colorizer box has ahead of
// its slicers, and the control that decides how large the colour fields are.
// A slicer handed a sharp picture finds a threshold crossing on every piece of
// detail and posterizes into confetti; handed a soft one it finds a few long
// boundaries and the picture arrives in slabs. Two rings and a centre tap, at
// half and full radius, which is enough of a gaussian for something whose
// output is about to be reduced to on or off anyway.
//
// It reads the slot's picture through `pick` rather than the composed `src`,
// because a filter needs neighbours and `src` is one pixel's worth of work. So
// it sees the picture the deck is showing, ahead of the capture band and the
// generators — which is where a box patched to the deck's output would sit.
fn colorInput(suv: vec2f, xy: vec2f, sharp: f32, step: vec2f) -> f32 {
  if (P.synthColorSoft <= 0.0) {
    return sharp;
  }
  var acc = sharp * 0.2;
  for (var i = 0u; i < 6u; i = i + 1u) {
    let a = f32(i) * PI / 3.0;
    let d = vec2f(cos(a), sin(a));
    acc = acc + colorTap(suv, xy, d * 0.5, step) * (0.5 / 6.0);
    acc = acc + colorTap(suv, xy, d, step) * (0.3 / 6.0);
  }
  return acc;
}

// A four-tube colour camera takes its luma off an image orthicon and its colour
// off three smaller tubes. Light on the orthicon's photocathode throws electrons
// at a glass target. Under a highlight the target sheds more than it can hold,
// and they rain back round it and cancel the charge there, so a bright spot
// wears a dark ring. In the loop each lap's rings draw rings of their own, at a
// spacing the radius sets, and the picture grows into stripes that follow its
// outlines. The colour tubes have no such ring, so the stripes are light and
// dark in the picture's own colours.
const HALO_TAPS = 12u;

fn halo(uv: vec2f, c: vec3f) -> vec3f {
  let r = P.fbHaloPx * vec2f(1.178 / f32(ACTIVE_W), 1.0 / f32(ACTIVE_H));
  var ring = 0.0;
  for (var i = 0u; i < HALO_TAPS; i = i + 1u) {
    let a = (f32(i) + 0.25) * 2.0 * PI / f32(HALO_TAPS);
    let k = select(0.72, 1.28, (i & 1u) == 1u);
    ring = ring + luma(textureSampleLevel(prevTex, samp, uv + k * r * vec2f(cos(a), sin(a)), 0.0).rgb);
  }
  return max(c + P.fbHalo * (luma(c) - ring / f32(HALO_TAPS)), vec3f(0.0));
}

// lens defocus: center tap + 6-point ring at the focus radius. prevTex is the
// glass through an sRGB view, so the lens blurs light; the camera's own gamma
// then hands the sensor chain below the signal it was tuned on.
fn lens(uv: vec2f) -> vec3f {
  let r = vec2f(P.fbFocus / f32(ACTIVE_W), P.fbFocus / f32(ACTIVE_H));
  var acc = textureSampleLevel(prevTex, samp, uv, 0.0).rgb * 0.25;
  for (var i = 0u; i < 6u; i = i + 1u) {
    let a = f32(i) * PI / 3.0;
    acc = acc + textureSampleLevel(prevTex, samp, uv + vec2f(cos(a), sin(a)) * r, 0.0).rgb * 0.125;
  }
  return acc;
}

fn sensed(uv: vec2f, light: vec3f) -> vec3f {
  if (P.fbHalo > 0.0) {
    return toDrive(halo(uv, light));
  }
  return toDrive(light);
}

fn cam(uv: vec2f) -> vec3f {
  return sensed(uv, lens(uv));
}

// A three-tube camera splits the lens's image onto a red, a green and a blue
// pickup tube, and each tube scans its own target with its own deflection
// yoke. The three rasters are trimmed onto each other with centring and size
// pots, and a camera that has warmed up or been knocked holds them apart.
// Green carries most of the luma, so it is the reference the other two are
// registered to. A centring error reads red a little to one side of green and
// blue as far to the other; a size error scans red's target larger and blue's
// smaller. In the loop the camera shoots its own misregistered picture, so
// each lap moves red and blue the same step further and an echo's edges fan
// out into a spectrum.
//
// The beam that reads a target is slow by the time it lands, so the charge on
// the target steers it. Light leaves positive charge, and a beam aimed just
// outside a bright area is pulled over its edge and reads the light instead.
// Bright shapes come out swollen, by an amount that depends on the picture. In
// the loop each lap swells the last lap's shapes, so they round off, meet and
// press into cells. Each tube carries its own colour's charge, so the three
// colours swell apart. The pull levels off on a steep edge, where the beam is
// already landing on the charge that pulls it.
const PULL_REACH = 5.0;
const PULL_KNEE = 0.15;

fn landing(uv: vec2f, slope: vec2f) -> vec2f {
  let px = vec2f(1.178 / f32(ACTIVE_W), 1.0 / f32(ACTIVE_H));
  return uv + P.fbPull * px * slope / (PULL_KNEE + length(slope));
}

fn camTubes(uv: vec2f) -> vec3f {
  let shifted = P.fbRegShift != 0.0 || P.fbRegSize != 0.0;
  if (!shifted && P.fbPull == 0.0) {
    return cam(uv);
  }
  let d = vec2f(P.fbRegShift, 0.0);
  let c = uv - vec2f(0.5);
  var r = vec2f(0.5) + c / (1.0 + P.fbRegSize) - d;
  var g = uv;
  var b = vec2f(0.5) + c * (1.0 + P.fbRegSize) + d;
  if (P.fbPull > 0.0) {
    let e = PULL_REACH * vec2f(1.178 / f32(ACTIVE_W), 1.0 / f32(ACTIVE_H));
    let x = textureSampleLevel(prevTex, samp, uv + vec2f(e.x, 0.0), 0.0).rgb
      - textureSampleLevel(prevTex, samp, uv - vec2f(e.x, 0.0), 0.0).rgb;
    let y = textureSampleLevel(prevTex, samp, uv + vec2f(0.0, e.y), 0.0).rgb
      - textureSampleLevel(prevTex, samp, uv - vec2f(0.0, e.y), 0.0).rgb;
    r = landing(r, vec2f(x.r, y.r));
    g = landing(g, vec2f(x.g, y.g));
    b = landing(b, vec2f(x.b, y.b));
    // The halo is the luma tube's, so one gather round green's landing serves
    // all three.
    return sensed(g, vec3f(lens(r).r, lens(g).g, lens(b).b));
  }
  return vec3f(cam(r).r, cam(g).g, cam(b).b);
}

// An image orthicon's target is a film of glass, and an ageing one conducts so
// slowly that the charge a picture leaves inside it outlasts the picture. The
// tube's next pictures come out with that charge taken off them, so a scene
// leaves its own negative behind. In the loop this is the slow half of an
// oscillator: the halo and the gain grow a stripe within a few laps, the
// negative builds under it and puts it out, and the stripe comes up again where
// the glass has rested. Only the luma tube is an orthicon, so what is taken off
// is grey and the colour is left standing on nearly no brightness.
fn stick(pi: u32, fb: vec3f, held: f32) -> vec3f {
  let now = mix(held, luma(fb), P.fbStickRate);
  let i = pi * 2u + 1u;
  tube[i] = pack2x16float(vec2f(unpack2x16float(tube[i]).x, now));
  return max(fb - vec3f(P.fbStick * now), vec3f(0.0));
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= ACTIVE_W || gid.y >= ACTIVE_H) {
    return;
  }
  let uv = vec2f((f32(gid.x) + 0.5) / f32(ACTIVE_W), (f32(gid.y) + 0.5) / f32(ACTIVE_H));
  // cover-fit the source into the part of the 4:3 frame on show, as the source
  // lands on it: a turned camera lays a tall picture across the raster, and a
  // slice takes it upright down the middle
  let disp = 4.0 / 3.0 * P.sliceW;
  let aspect = select(P.srcAspect, 1.0 / P.srcAspect, P.tubeTurn > 0.5);
  var suv = (vec2f((uv.x - 0.5) / P.sliceW, uv.y - 0.5)) / P.srcZoom + 0.5;
  if (aspect > disp) {
    suv.x = 0.5 + (suv.x - 0.5) * (disp / aspect);
  } else {
    suv.y = 0.5 + (suv.y - 0.5) * (aspect / disp);
  }
  // Source uv per output pixel, on each axis, after the slice, the zoom and the
  // cover fit above: the capture band and the colorizer's input filter both
  // step in these.
  let sxy = vec2f(
    select(1.0, disp / aspect, aspect > disp) / (f32(ACTIVE_W) * P.sliceW * P.srcZoom),
    select(aspect / disp, 1.0, aspect > disp) / (f32(ACTIVE_H) * P.srcZoom),
  );
  // Either side of a slice the camera saw nothing, so the raster carries black
  // there, and a picture torn or shifted sideways brings black in with it.
  let outside = suv.x < 0.0 || suv.x > 1.0;
  let captured = P.capLumaSigma > 0.0 || P.capChromaSigma > 0.0 || P.capYcDelay != 0.0
    || P.capNoise > 0.0 || P.capChromaNoise > 0.0;
  var src: vec3f;
  if (P.srcNoise < 0.5 && outside) {
    src = vec3f(0.0);
  } else if (P.srcNoise < 0.5 && captured) {
    src = capture(suv, sxy.x, gid.xy);
  } else {
    src = pick(suv);
  }
  if (P.srcNoise > 2.5) {
    // A signal generator on the bench, not a deck: it free-runs whether or not
    // the transport in front of it is held, which is why this one reads no
    // srcFrame. Its phase comes in already advanced for this frame. Patched
    // instead of a picture there is nothing to FM it with, so the modulation
    // input is grounded.
    src = videoSynth(gid.xy, synthPatch(P), 0.0, 0.0, synthLine[ACTIVE_TOP + gid.y]);
  } else if (P.srcNoise > 0.5) {
    // srcFrame rather than frame: a paused A deck holds its picture, and the
    // crawl was on the tape — composeB freezes the same way by skipping, but
    // this pass must keep running for the feedback camera below.
    src = staticAt(gid.xy);
  }
  // The synth patched *over* the picture rather than instead of it, which is
  // the arrangement the frequency-modulation input needs: something has to be
  // on the slot for its luma to drive anything. Slot A only — compose_b writes
  // its texture rather than reading one, so B has no picture in hand here.
  //
  // On the deck, the modulation input is reading the picture the slot is
  // showing, so the contours it draws land on the source and are redrawn from
  // scratch every frame. The other connector is below, after the camera.
  let synthOn = P.srcNoise < 2.5 && P.synthOver > 0.0;
  // The colorizer's picture connector, through the box's input filter. One
  // value for both branches below: the filter is on the colorizer's own input,
  // so which picture the *frequency* input is patched to does not move it.
  var colorPic = 0.0;
  if (synthOn && P.synthColorSrc > 0.5) {
    colorPic = luma(src);
    // Either side of a slice the raster is black, not the clip's edge.
    if (P.srcNoise > 0.5 || !outside) {
      colorPic = colorInput(suv, vec2f(gid.xy), colorPic, sxy * P.synthColorSoft);
    }
  }
  if (synthOn && P.synthFmSrc < 0.5) {
    src = mix(
      src,
      videoSynth(gid.xy, synthPatch(P), luma(src), colorPic, synthLine[ACTIVE_TOP + gid.y]),
      P.synthOver,
    );
  }

  // transform in 4:3 aspect space so rotation doesn't shear
  let asp = vec2f(4.0 / 3.0, 1.0);
  let rel0 = (uv - vec2f(0.5)) * asp;
  let c = cos(P.fbRotate);
  let s = sin(P.fbRotate);
  // Reversed, the camera reads each line from the far end, so every lap comes
  // back the other way round from the one before it.
  let rel = mat2x2f(c, s, -s, c) * vec2f(rel0.x * P.fbSweep, rel0.y);
  let fuv = rel / max(P.fbZoom, 0.05) / asp + vec2f(0.5) + vec2f(P.fbShiftX, P.fbShiftY);

  // The camera only runs while it is patched in: at fbMix 0 the gather below
  // was seven texture taps a pixel for a value mix() then multiplied by zero.
  let inside = P.fbMix > 0.0 && all(fuv >= vec2f(0.0)) && all(fuv <= vec2f(1.0));
  var fb = vec3f(0.0);
  if (inside) {
    // Auto-iris: the exposure the camera's own metering servo picked, one
    // frame late (sync.wgsl runs the servo after this pass; see the loop it
    // closes there). Fresh state — zeros before the first sync — means no
    // correction yet, not a closed aperture.
    let iris = servoGain(timing[IRIS_GAIN]);
    fb = camTubes(fuv) * P.fbGain * iris;
    // lens vignette, in sensor coordinates
    fb = fb * max(1.0 - P.fbVign * 1.45 * dot(rel0, rel0), 0.0);
  }
  // The tube between the lens and the sensor nonlinearities below. It runs
  // wherever the camera is pointed, inside the glass or off it, because the
  // target holds charge wherever it was lit a field ago. The engine clears the
  // target on the frame the tube goes idle, so raising the control later reads
  // no stale picture.
  let pi = gid.y * ACTIVE_W + gid.x;
  let tubeOn = P.fbLag > 0.0 || P.fbComet > 0.0;
  let sticks = P.fbStick > 0.0;
  var held = 0.0;
  if (sticks) {
    held = unpack2x16float(tube[pi * 2u + 1u]).y;
  }
  if (tubeOn) {
    fb = pow(tubeRead(pi, pow(fb, vec3f(2.2))), vec3f(1.0 / 2.2));
  } else if (sticks) {
    // The lag's half of the target stays empty while only the glass is in use,
    // so raising the lag later reads no stale picture.
    tube[pi * 2u] = 0u;
    tube[pi * 2u + 1u] = 0u;
  }
  if (sticks) {
    fb = stick(pi, fb, held);
  }
  if (inside || tubeOn) {
    // sensor black cut, then full-well saturation
    fb = max(fb - vec3f(P.fbBlack), vec3f(0.0)) / (1.0 - P.fbBlack);
    // A photosite has a finite well: highlights roll into a shoulder and
    // asymptote at clip, they never gain past it. That falling gain is what
    // stabilizes the loop — once the fed-back level climbs into the shoulder the
    // round-trip gain drops below unity, so a loop that would otherwise run away
    // settles into a bright fixed point instead of pinning the whole raster
    // white. fbKnee sets where the well starts to fill: 0 is a hard clip (no
    // shoulder, the loop can still white out), 1 rolls off early and gently.
    //
    // At 0 there is no headroom above the knee for a shoulder to fill, and the
    // guard is what makes that arrive as the clip the knob promises: a pixel
    // under the knee has neither headroom nor anything over it, so the
    // unguarded quotient was 0/0 and came back NaN for most of the frame. The
    // bottom of this slider rendered black.
    let knee = mix(1.0, 0.3, clamp(P.fbKnee, 0.0, 1.0));
    let head = 1.0 - knee;
    let over = max(fb - vec3f(knee), vec3f(0.0));
    fb = min(fb, vec3f(knee)) + head * over / max(head + over, vec3f(1e-6));
  }
  var outc = mix(src, fb, P.fbMix);
  // The modulation input on the loop return instead of on the deck: the synth
  // is reading the picture the camera just handed back, which is the picture
  // this pass wrote a frame ago with the synth already in it. So the contours
  // are traced on the last generation's contours rather than on the source,
  // and the result goes round again — the oscillator's frequency at a point is
  // set by how bright its own drawing was there last time. Nothing in the
  // patch says what shape that settles into, and it does not settle: the
  // spacing of the bars is a picture of where the bars were.
  //
  // After the camera mix rather than before it, because that is the only place
  // the return exists. With the camera out, the mix is an identity and this
  // reads the slot, which is the same picture the connector above reads.
  if (synthOn && P.synthFmSrc >= 0.5) {
    outc = mix(
      outc,
      videoSynth(gid.xy, synthPatch(P), luma(outc), colorPic, synthLine[ACTIVE_TOP + gid.y]),
      P.synthOver,
    );
  }
  textureStore(inputTex, vec2i(gid.xy), vec4f(outc, 1.0));
}
