// The 2D mirror, for a Chromium that composites in software.
//
// On the Linux dev box Chromium's Vulkan surface fails against the X window,
// the compositor falls back to software, and a WebGPU canvas composites as
// transparent while the engine runs at full rate. `drawImage` of the WebGPU
// canvas comes back black, because its texture has expired by the time a later
// callback reads it. The engine's frame sink (`setFrameSink`, FrameRead) copies
// the picture out inside the frame's own submit, and a 2D canvas laid over the
// WebGPU one draws each frame it delivers.
//
// The app gets no pointer to its canvas, so this patches `getContext` in the
// page's world before the page's scripts run and keeps the last canvas asked
// for a WebGPU context.

const { contextBridge } = require('electron')

const mirror = process.argv.includes('--vs-mirror=1')

contextBridge.executeInMainWorld({
  args: [mirror],
  func: mirror => {
    window.vsShell = { mirror }
    if (!mirror) return

    let gpuCanvas = null
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === 'webgpu') gpuCanvas = this
      return getContext.call(this, type, ...rest)
    }

    const dst = document.createElement('canvas')
    dst.dataset.vsMirror = ''
    Object.assign(dst.style, { position: 'absolute', pointerEvents: 'none' })
    const ctx = dst.getContext('2d', { alpha: false, desynchronized: true })

    // The app's own sink, for a live take. Frames go to both while it is set.
    let appSink = null
    let appSize = null
    let engine = null
    let size = ''

    const draw = frame => {
      ctx.drawImage(frame, 0, 0, dst.width, dst.height)
    }
    const own = {
      frame: frame => {
        draw(frame)
        frame.close()
      },
      fail: () => {},
    }
    const tee = sink => ({
      frame: (frame, at) => {
        draw(frame)
        sink.frame(frame, at)
      },
      fail: m => sink.fail(m),
    })

    const install = (vf, canvas) => {
      const set = vf.setFrameSink.bind(vf)
      vf.setFrameSink = (sink, sinkSize) => {
        appSink = sink
        appSize = sinkSize
        if (sink === null)
          set(own, { width: canvas.width, height: canvas.height })
        else set(tee(sink), sinkSize)
      }
      engine = vf
    }

    // Follow the engine across rebuilds and the canvas across resizes. The
    // sink is re-sized only while no take holds it.
    const follow = () => {
      const vf = window.vf
      const canvas = gpuCanvas
      if (vf === undefined || canvas === null || !canvas.isConnected) return
      if (dst.parentElement !== canvas.parentElement) canvas.after(dst)
      Object.assign(dst.style, {
        left: `${canvas.offsetLeft}px`,
        top: `${canvas.offsetTop}px`,
        width: `${canvas.offsetWidth}px`,
        height: `${canvas.offsetHeight}px`,
      })
      const now = `${canvas.width}x${canvas.height}`
      if (vf !== engine || (now !== size && appSink === null)) {
        if (vf !== engine) install(vf, canvas)
        dst.width = canvas.width
        dst.height = canvas.height
        size = now
        vf.setFrameSink(
          appSink,
          appSink === null
            ? { width: canvas.width, height: canvas.height }
            : appSize,
        )
      }
    }
    setInterval(follow, 200)
    console.log('[shell] 2D mirror on: Chromium is compositing in software')
  },
})
