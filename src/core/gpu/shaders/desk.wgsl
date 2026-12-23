// Composite video patched through a cheap audio mixer.
//
// Three amplifiers in a row, none of them fast enough. The preamp trades its
// bandwidth for gain, every stage can only move so many volts a microsecond, and
// an output pair with no bias current sits dead around zero, so detail blurs to
// the right, sync pulses arrive late and rounded, and big swings turn into
// ramps. The subcarrier is far past anything the amplifiers pass. What colour
// there is leaks from the input wiring to the output by stray capacitance, burst
// included, and the set's automatic colour control turns it back up.
//
// Two things can be patched around it. The output returned to the input upside
// down is negative feedback through three lagging stages, which rings on every
// edge and howls once `deskFb` reaches the loop's edge. A delay pedal on the
// auxiliary send returns the picture one frame and `deskEcho` samples later. The
// pedal can also play what it holds at another speed, or backwards.
//
// One thread per row, walking the line in order, because the slew limit and the
// rails make the recurrence nonlinear. The amplifiers forget within a fraction
// of a line, so a row starts `deskWarm` samples early and has the right state by
// the time it reaches its own. What they remember for longer is desk_slow.wgsl.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> comp: array<f32>;
@group(0) @binding(3) var<storage, read> slow: array<vec2f>;
@group(0) @binding(4) var<storage, read> echoLast: array<f32>;
@group(0) @binding(5) var<storage, read_write> echoNext: array<f32>;

// The wiring's leak is a highpass at 1.5 MHz: its hold per sample and the gain
// that makes it unity at the top.
const LEAK_HOLD = exp(-2.0 * PI * 1.5e6 / SAMPLE_HZ);
const LEAK_GAIN = (1.0 + LEAK_HOLD) * 0.5;
// Where the pedal's own amplifier runs out, IRE.
const PEDAL_RAIL = 150.0;

fn echoAt(n: f32) -> f32 {
  let len = f32(DESK_ECHO_LEN);
  let at = n / f32(DESK_ECHO_STEP);
  let p = at - floor(at / len) * len;
  let i = min(u32(p), DESK_ECHO_LEN - 1u);
  return mix(echoLast[i], echoLast[(i + 1u) % DESK_ECHO_LEN], p - f32(i));
}

// A pedal that plays at the wrong speed slides its read point along the delay
// line until it runs out of chunk and has to jump back. Two read points half a
// chunk apart take turns, each one faded out while it jumps. Backwards over a
// chunk of two lines, each line plays from its end to its start, which is a
// mirror image.
fn pedalAt(n: f32) -> f32 {
  let at = n - P.deskEcho;
  if (P.deskSpeed == 1.0) {
    return echoAt(at);
  }
  let slide = fract(n * (1.0 - P.deskSpeed) / P.deskChunk);
  let near = 1.0 - abs(2.0 * slide - 1.0);
  return mix(
    echoAt(at - fract(slide + 0.5) * P.deskChunk),
    echoAt(at - slide * P.deskChunk),
    smoothstep(0.35, 0.65, near),
  );
}

fn deadband(v: f32) -> f32 {
  return sign(v) * max(abs(v) - P.deskDead, 0.0);
}

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let row = gid.x;
  if (row >= NLINES) {
    return;
  }
  let own = row * SPL;
  let warm = u32(P.deskWarm);
  var n = select(own - warm, 0u, own < warm);
  let end = own + SPL;
  let pedal = P.deskSend != 0.0;
  let per = 1.0 / f32(SPL);
  let reach = P.deskRail + P.deskDead;

  var line = n / SPL;
  var s = n % SPL;
  var head = slow[line];
  var tail = slow[line + 1u];

  // x is the four samples around this step, whose average holds no subcarrier.
  var x = vec4f(src[max(n, 1u) - 1u], src[n], src[n + 1u], src[n + 2u]);
  // Settled on the level the row starts at.
  let start = P.deskGain * (dot(x, vec4f(0.25)) + mix(head.x, tail.x, f32(s) * per))
    / (1.0 - P.deskFb);
  var pre = clamp(start, -P.deskRail, P.deskRail);
  var out = pre;
  var bus = pre + sign(pre) * P.deskDead;
  var driven = pre;
  var leak = 0.0;
  var p1 = out / P.deskGain;
  var p2 = p1;

  loop {
    if (n >= end) {
      break;
    }
    let held = mix(head, tail, f32(s) * per);
    var drive = dot(x, vec4f(0.25)) + held.x + P.deskFb * out / P.deskGain;
    if (pedal) {
      drive = drive + pedalAt(f32(n));
    }
    pre = clamp(
      pre + clamp((P.deskGain * drive - pre) * P.deskPre, -P.deskSlew, P.deskSlew),
      -P.deskRail,
      P.deskRail,
    );
    bus = clamp(
      bus + clamp((pre - driven) * P.deskBus, -P.deskSlew, P.deskSlew),
      -reach,
      reach,
    );
    driven = deadband(bus);
    let was = out;
    out = out + P.deskBus * (driven - out);

    let leak0 = LEAK_HOLD * leak + LEAK_GAIN * (x.y - x.x);
    leak = LEAK_HOLD * leak0 + LEAK_GAIN * (x.z - x.y);
    if (pedal) {
      p1 = p1 + P.deskEchoPole * (out / P.deskGain - p1);
      p2 = p2 + P.deskEchoPole * (p1 - p2);
    }
    if (n >= own) {
      comp[n] = 0.5 * (was + out) * P.deskOut + P.deskLeak * leak0 + P.deskDry * x.y;
      comp[n + 1u] = out * P.deskOut + P.deskLeak * leak + P.deskDry * x.z;
      if (pedal && s % DESK_ECHO_STEP == 0u) {
        echoNext[n / DESK_ECHO_STEP] =
          PEDAL_RAIL * tanh(P.deskSend * (p2 - held.y) / PEDAL_RAIL);
      }
    }
    n = n + DESK_STEP;
    s = s + DESK_STEP;
    if (s >= SPL) {
      s = 0u;
      line = line + 1u;
      head = tail;
      tail = slow[min(line + 1u, NLINES)];
    }
    x = vec4f(x.z, x.w, src[min(n + 1u, BUF_LEN - 1u)], src[min(n + 2u, BUF_LEN - 1u)]);
  }
}
