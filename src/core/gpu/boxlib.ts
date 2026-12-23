// WGSL the boxes on input A share. `BoxKit.pipeline` puts it ahead of each
// shader.

export const BOX_LIB = /* wgsl */ `
const TAU = 6.2831853;
const LUMA = vec3f(0.299, 0.587, 0.114);

fn yuv(c: vec3f) -> vec3f {
  let y = dot(c, LUMA);
  return vec3f(y, 0.492 * (c.b - y), 0.877 * (c.r - y));
}

fn rgb(c: vec3f) -> vec3f {
  return vec3f(c.x + 1.14 * c.z, c.x - 0.395 * c.y - 0.581 * c.z, c.x + 2.032 * c.y);
}

// A colour of one hue, in turns, at a light and a strength.
fn dye(turn: f32, light: f32, strength: f32) -> vec3f {
  let a = fract(turn) * TAU;
  return rgb(vec3f(light, vec2f(cos(a), sin(a)) * strength));
}

fn hash(a: vec3u) -> f32 {
  var v = a * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v = v ^ (v >> vec3u(16u));
  v.x += v.y * v.z;
  return f32(v.x) / 4294967295.0;
}

fn hashAt(p: vec2f, seed: f32) -> f32 {
  return hash(vec3u(vec3i(vec3f(p, seed)) + 40000));
}

// Smooth noise, one value to a unit cell.
fn vnoise(q: vec2f, seed: f32) -> f32 {
  let i = floor(q);
  let f = fract(q);
  let s = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hashAt(i, seed), hashAt(i + vec2f(1.0, 0.0), seed), s.x),
    mix(hashAt(i + vec2f(0.0, 1.0), seed), hashAt(i + 1.0, seed), s.x),
    s.y,
  );
}

// The same with three finer layers on it.
fn fbm(q: vec2f, seed: f32) -> f32 {
  return (vnoise(q, seed) + 0.5 * vnoise(q * 2.07 + 13.0, seed + 1.0)
    + 0.25 * vnoise(q * 4.3 + 31.0, seed + 2.0)
    + 0.125 * vnoise(q * 8.9 + 57.0, seed + 3.0)) / 1.875;
}
`
