// The picture's ways out of the app, in a utility process so a slow receiver or
// a stalled pipe never holds up the page: an NDI sender, and on Linux a
// v4l2loopback virtual camera fed through ffmpeg.
//
// The page sends each frame over a MessagePort as `{width, height, format,
// buffer}`, tightly packed, and waits for `ack` before it sends the next, so at
// most one frame of each kind is in flight. NDI gets 4-byte pixels. The camera
// gets YUYV at its own size, packed on the GPU, from a page whose engine has
// `setCameraSink`, and 4-byte pixels from one that does not. The main process
// sends `config` with what is on, and gets `status` back.

const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ndi = require('./ndi.cjs')

const state = { ndi: null, vcam: null }
let config = { ndi: false, vcam: false }

const report = () => {
  process.parentPort.postMessage({
    type: 'status',
    ndi: state.ndi?.status ?? 'off',
    vcam: state.vcam?.status ?? 'off',
  })
}

// The NDI FourCC and the ffmpeg pixel format for a VideoFrame's format.
const NDI_FORMAT = { BGRA: 'BGRX', BGRX: 'BGRX', RGBA: 'RGBX', RGBX: 'RGBX' }
const FF_FORMAT = { BGRA: 'bgr0', BGRX: 'bgr0', RGBA: 'rgb0', RGBX: 'rgb0' }

// v4l2loopback devices are virtual, so their sysfs entries sit under
// /sys/devices/virtual. The first one is the camera.
const loopbackDevice = () => {
  const dir = '/sys/class/video4linux'
  if (!fs.existsSync(dir)) return null
  for (const name of fs.readdirSync(dir).sort()) {
    const real = fs.realpathSync(path.join(dir, name))
    if (real.includes('/virtual/')) return `/dev/${name}`
  }
  return null
}

const startNdi = () => {
  const lib = ndi.findLib()
  if (lib === null) {
    state.ndi = { status: 'no NDI runtime: install NDI Tools, or set NDI_LIB' }
    return
  }
  try {
    state.ndi = {
      sender: ndi.createSender({ name: 'videoskillet', lib }),
      status: 'sending',
    }
  } catch (e) {
    state.ndi = { status: `NDI failed: ${e.message}` }
  }
}

const stopNdi = () => {
  state.ndi?.sender?.destroy()
  state.ndi = null
}

const stopVcam = () => {
  state.vcam?.ff?.stdin.end()
  state.vcam?.ff?.kill()
  state.vcam = null
}

// v4l2loopback advertises 30 fps to a reader until the writer sets a rate,
// and ffmpeg's v4l2 output sets none, so a camera app would get 30 of the
// app's 48 to 60. VIDIOC_S_PARM on the output side sets 60 before ffmpeg
// opens the device; the device refuses it while a writer holds it.
const VIDIOC_S_PARM = 0xc0cc5616
let libc = null
const setRate = (device, fps) => {
  try {
    if (libc === null) {
      const koffi = require('koffi')
      const lib = koffi.load('libc.so.6')
      libc = {
        open: lib.func('int open(const char *path, int flags)'),
        ioctl: lib.func(
          'int ioctl(int fd, unsigned long req, _Inout_ uint8_t *arg)',
        ),
        close: lib.func('int close(int fd)'),
      }
    }
    const fd = libc.open(device, 2)
    if (fd < 0) return
    // struct v4l2_streamparm: type, then v4l2_outputparm's capability,
    // outputmode and timeperframe.
    const parm = Buffer.alloc(204)
    parm.writeUInt32LE(2, 0) // V4L2_BUF_TYPE_VIDEO_OUTPUT
    parm.writeUInt32LE(0x1000, 4) // V4L2_CAP_TIMEPERFRAME
    parm.writeUInt32LE(1, 12)
    parm.writeUInt32LE(fps, 16)
    libc.ioctl(fd, VIDIOC_S_PARM, parm)
    libc.close(fd)
  } catch (e) {
    console.log(`[vcam] could not set the rate: ${e.message}`)
  }
}

// ffmpeg is started on the first frame, and again whenever the size changes,
// because its rawvideo input has a fixed size.
const vcamFrame = frame => {
  const cam = state.vcam
  if (cam === null || cam.device === null) return
  const yuyv = frame.format === 'YUYV'
  const key = `${frame.width}x${frame.height}:${frame.format}`
  if (cam.key !== key) {
    cam.ff?.stdin.end()
    cam.ff?.kill()
    setRate(cam.device, 60)
    const ff = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-f',
        'rawvideo',
        '-pix_fmt',
        yuyv ? 'yuyv422' : (FF_FORMAT[frame.format] ?? 'bgr0'),
        '-s',
        `${frame.width}x${frame.height}`,
        '-framerate',
        '60',
        '-i',
        'pipe:0',
        // Even dimensions, which YUYV needs. A YUYV frame has them already.
        ...(yuyv ? [] : ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2']),
        '-pix_fmt',
        'yuyv422',
        '-f',
        'v4l2',
        cam.device,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    )
    ff.on('error', e => {
      if (state.vcam === cam) {
        cam.status =
          e.code === 'ENOENT'
            ? 'ffmpeg is not installed'
            : `ffmpeg failed: ${e.message}`
        cam.device = null
        report()
      }
    })
    ff.stderr.on('data', d => console.log(`[vcam] ${String(d).trim()}`))
    ff.stdin.on('error', () => {})
    ff.stdin.on('drain', () => {
      cam.busy = false
    })
    cam.ff = ff
    cam.key = key
    cam.busy = false
    cam.status = `sending to ${cam.device}`
    report()
  }
  if (cam.busy || cam.ff === null) return
  cam.busy = !cam.ff.stdin.write(Buffer.from(frame.buffer))
}

const startVcam = () => {
  if (process.platform !== 'linux') {
    state.vcam = { status: 'the virtual camera is Linux only', device: null }
    return
  }
  const device = loopbackDevice()
  state.vcam =
    device === null
      ? {
          status:
            'no v4l2loopback device: sudo modprobe v4l2loopback exclusive_caps=1 card_label=videoskillet',
          device: null,
        }
      : {
          status: `waiting for frames for ${device}`,
          device,
          ff: null,
          key: '',
        }
}

const configure = next => {
  if (next.ndi && state.ndi === null) startNdi()
  if (!next.ndi && state.ndi !== null) stopNdi()
  if (next.vcam && state.vcam === null) startVcam()
  if (!next.vcam && state.vcam !== null) stopVcam()
  config = next
  report()
}

const onFrame = (port, frame) => {
  const yuyv = frame.format === 'YUYV'
  try {
    const format = NDI_FORMAT[frame.format]
    if (config.ndi && state.ndi?.sender && format !== undefined) {
      state.ndi.sender.send({
        width: frame.width,
        height: frame.height,
        format,
        bytes: frame.buffer,
      })
    }
    // A page that packs YUYV sends the camera nothing else.
    if (config.vcam && (yuyv || !state.vcam?.yuyv)) {
      if (yuyv && state.vcam !== null) state.vcam.yuyv = true
      vcamFrame(frame)
    }
  } finally {
    port.postMessage({ ack: true, yuyv })
  }
}

process.parentPort.on('message', e => {
  if (e.data?.type === 'config') configure(e.data)
  const port = e.ports?.[0]
  if (port !== undefined) {
    port.on('message', m => onFrame(port, m.data))
    port.start()
  }
})
