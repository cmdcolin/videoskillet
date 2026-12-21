// An NDI sender through libndi, loaded with koffi at runtime. The shell ships
// without libndi: the NDI Tools or the NDI SDK install it, and NDI_LIB names it
// anywhere else.

const fs = require('node:fs')
const path = require('node:path')

const candidates = () => {
  const runtime =
    process.env.NDI_RUNTIME_DIR_V6 ?? process.env.NDI_RUNTIME_DIR_V5
  const list = [process.env.NDI_LIB]
  if (process.platform === 'win32') {
    list.push(runtime && path.join(runtime, 'Processing.NDI.Lib.x64.dll'))
  } else if (process.platform === 'darwin') {
    list.push(
      runtime && path.join(runtime, 'libndi.dylib'),
      '/usr/local/lib/libndi.dylib',
      '/Library/NDI SDK for Apple/lib/macOS/libndi.dylib',
    )
  } else {
    list.push(
      runtime && path.join(runtime, 'libndi.so.6'),
      '/usr/lib/x86_64-linux-gnu/libndi.so.6',
      '/usr/lib/libndi.so.6',
      '/usr/local/lib/libndi.so.6',
      '/usr/lib/x86_64-linux-gnu/libndi.so.5',
      '/usr/lib/libndi.so.5',
      '/usr/local/lib/libndi.so.5',
    )
  }
  return list.filter(p => typeof p === 'string' && p !== '')
}

const findLib = () => candidates().find(p => fs.existsSync(p)) ?? null

const fourcc = s =>
  s.charCodeAt(0) |
  (s.charCodeAt(1) << 8) |
  (s.charCodeAt(2) << 16) |
  (s.charCodeAt(3) << 24)

let api = null

const load = file => {
  if (api !== null) return api
  const koffi = require('koffi')
  const lib = koffi.load(file)
  koffi.struct('NDIlib_send_create_t', {
    p_ndi_name: 'const char *',
    p_groups: 'const char *',
    clock_video: 'bool',
    clock_audio: 'bool',
  })
  koffi.struct('NDIlib_video_frame_v2_t', {
    xres: 'int',
    yres: 'int',
    FourCC: 'int',
    frame_rate_N: 'int',
    frame_rate_D: 'int',
    picture_aspect_ratio: 'float',
    frame_format_type: 'int',
    timecode: 'int64_t',
    p_data: 'void *',
    line_stride_in_bytes: 'int',
    p_metadata: 'const char *',
    timestamp: 'int64_t',
  })
  api = {
    initialize: lib.func('bool NDIlib_initialize()'),
    sendCreate: lib.func('void *NDIlib_send_create(NDIlib_send_create_t *c)'),
    sendDestroy: lib.func('void NDIlib_send_destroy(void *s)'),
    sendVideo: lib.func(
      'void NDIlib_send_send_video_v2(void *s, NDIlib_video_frame_v2_t *f)',
    ),
    connections: lib.func(
      'int NDIlib_send_get_no_connections(void *s, uint32_t timeout_ms)',
    ),
  }
  return api
}

const TIMECODE_SYNTHESIZE = 0x7fffffffffffffffn

// A sender named `name`. `send` takes tightly packed 4-byte pixels, BGRX or
// RGBX, at any size: the size travels with each frame. libndi reads the bytes
// during the call, so the caller may reuse them afterwards.
const createSender = ({ name, lib }) => {
  const f = load(lib)
  if (!f.initialize()) throw new Error('NDIlib_initialize refused this CPU')
  const inst = f.sendCreate({
    p_ndi_name: name,
    p_groups: null,
    clock_video: false,
    clock_audio: false,
  })
  if (inst === null) throw new Error('NDIlib_send_create returned null')
  return {
    send: ({ width, height, format, bytes }) => {
      f.sendVideo(inst, {
        xres: width,
        yres: height,
        FourCC: fourcc(format),
        frame_rate_N: 60000,
        frame_rate_D: 1000,
        picture_aspect_ratio: width / height,
        frame_format_type: 1,
        timecode: TIMECODE_SYNTHESIZE,
        p_data: bytes,
        line_stride_in_bytes: width * 4,
        p_metadata: null,
        timestamp: 0n,
      })
    },
    connections: () => f.connections(inst, 0),
    destroy: () => f.sendDestroy(inst),
  }
}

module.exports = { findLib, createSender }
