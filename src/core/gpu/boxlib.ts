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

fn hash(a: vec3u) -> f32 {
  var v = a * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v = v ^ (v >> vec3u(16u));
  v.x += v.y * v.z;
  return f32(v.x) / 4294967295.0;
}
`
