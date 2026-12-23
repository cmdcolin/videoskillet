// Burning film on the screen (signal/filmburn.ts). At each point the three
// layers of dye go one after another, bubbles open in the emulsion, and the
// next print shows once the last of the film has gone.

struct Burn {
  print: f32,
  catching: f32,
  speed: f32,
  seeds: f32,
  lip: f32,
  spin: f32,
  frame: f32,
  pad0: f32,
}

@group(0) @binding(0) var<uniform> B: Burn;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var film: texture_2d<f32>;
@group(0) @binding(4) var outTex: texture_storage_2d<rgba8unorm, write>;

const FULL = 1000.0;
const HZ = 480.0;

// A print off another batch, whose colours have turned.
fn print(c: vec3f, n: f32) -> vec3f {
  if (n < 0.0 || fract(n * 0.5) < 0.25 || B.spin == 0.0) {
    return c;
  }
  let k = yuv(c);
  let a = (B.spin + 0.17 * floor(n * 0.5)) * TAU;
  let turned = vec2f(k.y * cos(a) - k.z * sin(a), k.y * sin(a) + k.z * cos(a));
  return rgb(vec3f(k.x, turned * 1.35));
}

fn src(uv: vec2f) -> vec3f {
  return textureSampleLevel(srcTex, samp, uv, 0.0).rgb;
}

// Steps since the film here caught.
fn burned(uv: vec2f) -> f32 {
  return FULL - textureSampleLevel(film, samp, uv, 0.0).x;
}

// How far the nearest bubble's middle is, and a number of its own.
fn bubble(q: vec2f, seed: f32) -> vec2f {
  let i = floor(q);
  var near = vec2f(9.0, 0.0);
  for (var y = -1; y < 2; y++) {
    for (var x = -1; x < 2; x++) {
      let c = i + vec2f(f32(x), f32(y));
      let d = length(q - c - vec2f(hashAt(c, seed), hashAt(c, seed + 1.0)));
      if (d < near.x) {
        near = vec2f(d, hashAt(c, seed + 2.0));
      }
    }
  }
  return near;
}

@compute @workgroup_size(8, 8, 1)
fn burn_face(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(outTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let size = vec2f(dims);
  let p = vec2f(gid.xy) + 0.5;
  let uv = p / size;
  let rough = vec2f(vnoise(p / 5.0, 3.0), vnoise(p / 5.0, 8.0)) - 0.5;
  let cell = vec2i((p + rough * 5.0) / size * vec2f(textureDimensions(film)));
  let at = textureLoad(film, clamp(cell, vec2i(0), vec2i(textureDimensions(film)) - 1), 0).xy;
  let around = 0.25 * (burned(uv + vec2f(2.0, 1.0) / size) + burned(uv + vec2f(-1.0, 2.0) / size)
    + burned(uv + vec2f(-2.0, -1.0) / size) + burned(uv + vec2f(1.0, -2.0) / size));
  let g = min(around, FULL - at.x + 14.0) / HZ / B.lip;
  if (g >= 1.0) {
    textureStore(outTex, vec2i(gid.xy), vec4f(print(src(uv), at.y), 1.0));
    return;
  }
  let e = 4.0 / size;
  let rise = vec2f(
    burned(uv + vec2f(e.x, 0.0)) - burned(uv - vec2f(e.x, 0.0)),
    burned(uv + vec2f(0.0, e.y)) - burned(uv - vec2f(0.0, e.y)),
  );
  let away = rise / max(length(rise), 0.5);
  let warp = 5.0 * vec2f(fbm(p / 11.0, 3.0) - 0.5, fbm(p / 11.0, 8.0) - 0.5);
  let big = bubble((p + warp) / 15.0, at.y);
  let small = bubble((p + warp) / 6.5, at.y + 5.0);
  let boil = smoothstep(0.75, 0.2, big.x / (0.2 + 0.75 * big.y * g));
  let foam = smoothstep(0.55, 0.15, small.x) * step(0.45, small.y);
  // The film shrinks back from the hole and drags the picture on it along.
  let old = print(src(uv + away * 16.0 * g * (0.4 + 1.6 * boil) / size), at.y - 1.0);
  let y = dot(old, LUMA);
  let heat = g + 0.5 * (fbm(p / 5.0, at.y) - 0.5) + 0.12 * (hashAt(p, at.y) - 0.5)
    + 0.35 * (boil - 0.4) * g + 0.25 * (y - 0.4) * (1.0 - g);
  let gone = vec3f(
    smoothstep(0.02, 0.3, heat),
    smoothstep(0.3, 0.68, heat),
    0.75 * smoothstep(0.62, 1.0, heat),
  );
  let char = 0.8 * smoothstep(0.0, 0.1, g) * smoothstep(0.35, 0.1, g);
  var col = mix(old * (1.0 - char), vec3f(1.0, 0.93, 0.85), gone);
  col *= 1.0 - 0.55 * foam * smoothstep(0.15, 0.5, g);
  col += 0.25 * boil * (1.0 - gone.z) * vec3f(1.0, 0.4, 0.1);
  // A line of ash where the film ends.
  col *= mix(1.0, 0.25, smoothstep(0.93, 1.0, g + 0.1 * (vnoise(p / 5.0, 2.0) - 0.5)));
  textureStore(outTex, vec2i(gid.xy), vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0));
}
