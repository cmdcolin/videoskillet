# Desktop shell spike

The web app in an Electron window. Nothing here ships yet.

```
pnpm build
cd scripts/desktop
npm install
npm start                                      # the build in dist/
npm start -- --url=http://localhost:5199/app/  # against `pnpm dev`
```

`main.cjs` serves the repo's `dist/` from `app://videoskillet/`. The app keeps
one origin from launch to launch, so its saved state persists. Links that leave
the app open in the system browser.

## The picture on Linux

On the Linux dev box (WX 3200, Electron 45.8.2) Chromium cannot create a Vulkan
surface for the X window (`GetGeometry failed for window 1`). It falls back to
software compositing, and the WebGPU canvas then composites as transparent while
the engine runs at full rate. Chrome on the same box shows the same blank canvas
(`docs/DEVELOPMENT.md` › Chrome).

These switch sets all left compositing in software or crashed the GPU process:
Vulkan alone, `VulkanFromANGLE` with `ignore-gpu-blocklist` (GPU process exits
with 139), `disable-vulkan-surface`, `use-angle=vulkan`, `enable-skia-graphite`
under X11 and under Wayland, and a native Wayland window.

`preload.cjs` works around it with a 2D mirror. The engine's frame sink
(`setFrameSink`, `FrameRead`) copies each frame out inside its own submit, and a
2D canvas laid over the WebGPU canvas draws it. The software compositor shows a
2D canvas. `drawImage` straight from the WebGPU canvas comes back black, because
the canvas texture has expired by the time a later callback reads it.

The mirror switches on when Chromium reports `gpu_compositing` disabled.
`--mirror` and `--no-mirror` force it.

Measured on 2026-12-20, stock board on colour bars:

- 48 fps at the 47.89 Hz panel, the same rate as without the mirror
- 1.5 ms of main thread per drawn frame at 915x708 (p99 3 ms)
- 5 ms from render to the draw (median)
- five reloads in one window each held 72 animation frames per 1.5 s with the
  picture lit, so the fault in ADR 0004 did not appear

A live take still records: the preload wraps `setFrameSink`, and while a take
holds the sink each frame goes to the take and to the mirror.

## Not tried yet

- macOS and Windows, where Chromium composites WebGPU on the GPU and the mirror
  stays off
- packaging (electron-builder or Forge), an app icon set and signing
- sign-in: Firebase Auth has no authorized domain for `app://videoskillet`
- the service worker, which does not register on the `app` scheme and is not
  needed with the build on disk
- the NDI sender from the `spike-shell` branch, which would move to a utility
  process with context isolation on
