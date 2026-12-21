// The presented picture packed as YUYV for a virtual camera, at the camera's
// own size. One invocation writes one pair of pixels as one u32, whose bytes
// run Y0, U, Y1, V. The colours are BT.601 at studio range, which is what a
// webcam's YUYV means to the programs that read one. The pair shares the mean
// of its two pixels' colour.

override camW: u32 = 1280u;
override camH: u32 = 720u;

@group(0) @binding(0) var camSrc: texture_2d<f32>;
@group(0) @binding(1) var camSamp: sampler;
@group(0) @binding(2) var<storage, read_write> camOut: array<u32>;

const LUMA = vec3f(0.299, 0.587, 0.114);

@compute @workgroup_size(8, 8)
fn camPack(@builtin(global_invocation_id) id: vec3u) {
  let pairs = camW / 2u;
  if (id.x >= pairs || id.y >= camH) {
    return;
  }
  let size = vec2f(f32(camW), f32(camH));
  let v = (f32(id.y) + 0.5) / size.y;
  let a = textureSampleLevel(camSrc, camSamp, vec2f((f32(2u * id.x) + 0.5) / size.x, v), 0.0).rgb;
  let b = textureSampleLevel(camSrc, camSamp, vec2f((f32(2u * id.x) + 1.5) / size.x, v), 0.0).rgb;
  let mean = (a + b) * 0.5;
  let yMean = dot(mean, LUMA);
  let q = vec4u(clamp(
    round(vec4f(
      16.0 + 219.0 * dot(a, LUMA),
      128.0 + 224.0 * (mean.b - yMean) / 1.772,
      16.0 + 219.0 * dot(b, LUMA),
      128.0 + 224.0 * (mean.r - yMean) / 1.402,
    )),
    vec4f(0.0),
    vec4f(255.0),
  ));
  camOut[id.y * pairs + id.x] = q.x | (q.y << 8u) | (q.z << 16u) | (q.w << 24u);
}
