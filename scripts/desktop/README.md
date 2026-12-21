# Desktop shell

videoskillet.com in an Electron window, with what a page cannot do on its own: a
picture window for a projector, NDI out, a virtual camera, OSC in, the machine's
own sound without a share picker, and a local endpoint through which an agent
such as Claude Code drives the app. Nothing here ships yet.

```
cd scripts/desktop
npm install
npm start                                      # videoskillet.com
npm start -- --url=http://localhost:5199/app/  # against `pnpm dev`
npm start -- --local                           # the repo's dist/, after `pnpm build`
```

The shell loads the live site rather than carrying a copy of it. Every deploy
reaches the desktop app without a new shell, so the shell needs a release only
for an Electron upgrade or a change to `main.cjs` or `preload.cjs`. Loading the
site also keeps the app on `https://videoskillet.com`, the origin Firebase
already accepts for sign-in.

The site's service worker keeps the app opening offline. On the dev box, after
one launch online, a reload with the network off opened the app at 48 fps. A
first launch with no network shows a page that says so, with a link to try
again.

`--local` serves `dist/` from `app://videoskillet/`, for a build that has not
been deployed. Sign-in does not work there.

## What the desktop adds

The menu bar holds all of it, and the web app's own panel is unchanged.
Everything that opens a port or sends the picture anywhere starts off, and the
choices last between launches (`desktop.json` in the app's user data folder).

### The picture window

**Picture › Fullscreen on display N** opens the picture alone, fullscreen and
without a cursor, on the display picked, for a projector or a second screen.
Picking another display moves it. Escape or **Close the picture window** takes
it down. The window is a popup of the app's page, so each frame reaches it
inside the renderer.

Where Chromium composites on the GPU, the engine copies each presented frame
into the popup's canvas texture to texture (`setCopyCanvas`), and nothing is
read back. Under the mirror, the popup draws the read-back frames on a 2D canvas
instead. On a 2019 Intel MacBook Pro on battery (Intel UHD 630 and Radeon Pro
5300M) the popup took the GPU copy and showed the picture, and the app held 60
fps. On the Linux dev box it takes the read-back frames and the app holds 48
fps.

### NDI

**Picture › Send over NDI** sends the picture as an NDI source named
`videoskillet`, at the size of the app's picture, for Resolume, TouchDesigner,
OBS or vMix. The shell does not ship libndi: it loads the one the NDI Tools or
the NDI SDK install, from `NDI_RUNTIME_DIR_V6` or the usual library folders, and
`NDI_LIB` names any other. The sender runs in a utility process (`outputs.cjs`),
and the page sends it one frame at a time. On the dev box a receiver got 47.9
fps at 1074x806 while the app held 48 fps, from the unpacked package as well.

### The virtual camera (Linux)

**Picture › Send to the virtual camera** writes the picture to a v4l2loopback
device through `ffmpeg`, as YUYV, so OBS, a browser or a video call can take it
as a camera. It needs the module loaded:

```
sudo modprobe v4l2loopback exclusive_caps=1 card_label=videoskillet
```

The menu says when no device or no `ffmpeg` is there.

The engine packs the camera's frames itself (`setCameraSink`,
`src/core/gpu/cameraread.ts`): a compute pass scales the picture to fit 1280x720
and writes YUYV, so the page sends 1.8 MB a frame and `ffmpeg` only passes it
through. Sending the RGBA picture instead, 8.3 MB at 1920x1080, blocked the
page's main thread for 8 to 35 ms a frame and took the mirror down to about 30
fps. Measured on 2026-12-20 at 1920x1080 under load from other work, the YUYV
frames cost 2 to 3.5 ms each, 39 to 48 went out a second, and the mirror held 37
to 48 fps. A site deployed before the camera sink sends RGBA, as before.

v4l2loopback advertises 30 fps to a reader until the writer sets a rate, and
`ffmpeg`'s v4l2 output sets none, so `outputs.cjs` sets 60 with `VIDIOC_S_PARM`
before `ffmpeg` opens the device. With it a reader got 40 to 48 distinct frames
a second; without it, 30. Syphon (macOS) and Spout (Windows) would take the same
frames; neither is written.

### System audio

The app's **system** sound input asks for a screen share to hear what the
machine plays. The shell answers that request itself with the main screen and
loopback audio, so there is no picker, and the app stops the picture as soon as
it lands. On Linux `PulseaudioLoopbackForScreenShare` turns the loopback on. On
the dev box a 440 Hz tone the page played came back at its full level.

### OSC

**Control › Listen for OSC** opens UDP port 9000 on every interface
(`--osc-port=<n>` changes it), and the menu shows the address to point a control
surface at. Every address starts `/vs/`:

| Address             | Arguments            | Does                                                 |
| ------------------- | -------------------- | ---------------------------------------------------- |
| `/vs/knob/<key>`    | 0 to 1               | sets a control across its slider's range             |
| `/vs/set/<key>`     | value                | sets a control to its own value, clamped             |
| `/vs/preset/<name>` |                      | lands a preset, as `#preset=<name>` does             |
| `/vs/board`         | link or board text   | lands a whole board (`vfBoard.apply`)                |
| `/vs/demo`          | demo name            | lands a gallery demo                                 |
| `/vs/fire`          | [slot] [level]       | fires a modulation slot (1-based), or all of them    |
| `/vs/hit/<slug>`    |                      | plays a lab hit (lab pages)                          |
| `/vs/lab`           | link                 | opens a lab link (`vfLab.apply`)                     |
| `/vs/pins/set`      | pin, pin, …          | sets the pin matrix                                  |
| `/vs/pins/<verb>`   | as `vfLab.pins`      | `toggle`, `rate`, `depth`, `strike`, `auto`, `patch` |
| `/vs/steps/set`     | voice, step, step, … | writes one voice of the Steps loop                   |
| `/vs/steps/<verb>`  | as `vfLab.steps`     | `toggle`, `reset`, `play`                            |

The keys and ranges come from `window.vfBoard.controls()`. A knob writes the
engine as a MIDI knob does. `/vs/preset`, `/vs/board` and `/vs/demo` replace the
board and take an undo step each, so they suit a button and not a fader.

### Agents

The app serves agents from the moment it opens. **Control › Connect an AI
agent…** opens the app's own agent dialog, which shows this install's Claude
Code command and the MCP config other clients take, each with a copy button:

```
claude mcp add videoskillet -s user -- "/path/to/videoskillet.AppImage" "--mcp"
```

The app's binary is the MCP server: an MCP client launches it with `--mcp`, and
it opens no window and talks to the app that is already running (`mcp.cjs`).
Inside an AppImage the command names the AppImage file, since the binary inside
it runs from a mount that goes away when the app quits. A source checkout runs
`node scripts/desktop/mcp.cjs` instead. A page from before the dialog knew this
route leaves the menu's event alone, and the shell then puts the command on the
clipboard with a note.

The tools are `videoskillet_snapshot`, which shows the agent the picture as a
PNG, `read_board`, `apply_board`, `set_controls`, `list_controls`, `list_demos`
and `run_js`, which evaluates JavaScript in the page and reaches all of
`window.vf`, `window.vfBoard` and `window.vfLab`. The server's instructions tell
the agent how a board works and to look before and after a change.

#### What the endpoint lets in

`run_js` runs any code in the app's page, on purpose: it is what lets an agent
use the whole API. The guard is the transport. The app serves HTTP on a socket
(`socket.cjs`) in a folder that both ends refuse unless it is a real directory
owned by the current user with no access for anyone else: `/run/user/<uid>` on
Linux, `~/Library/Caches` on macOS, a per-user folder under the temp folder
otherwise, and a named pipe on Windows. Only processes already running as this
user can connect, and those already hold everything the socket grants. No port
is open, so a web page in a browser or a machine on the network cannot reach it.

That does not cover a prompt-injected agent. A page or a file the agent reads
can ask it to run hostile code, and the endpoint cannot tell good code from bad;
the MCP client's approval prompts and the person's judgment are the guard, as
for any agent that runs code. `VIDEOSKILLET_DISABLE_MCP=1` (any value but empty,
`0` or `false`) turns the endpoint off for a shared machine or a kiosk, and the
dialog then says why. Multi-user Windows terminal servers rely on the default
named-pipe security and should set it.

**Never port this endpoint to the web app.** It is safe because it is a
user-only local socket in a desktop app. A port or message handler that takes
code from outside the page, on anything a browser or a network can reach, is a
remote code execution hole. The web app's `window.vf` opens nothing: code that
calls it already runs in the tab.

#### Measured on the dev box

- An MCP client over stdio ran every tool through `node mcp.cjs`, through the
  Electron binary with `--mcp`, through the unpacked package and through the
  AppImage: a set came back with the unknown key named, a demo landed, the
  snapshot showed it, and a thrown error came back with its message.
- The socket sat in `/run/user/<uid>/videoskillet-mcp`, mode 0700.
- A second copy of the app reported that another window is serving agents, and
  quitting it left the first copy's socket in place.
- The AppImage's dialog named the `.AppImage` file in its command.

## Windows and links

The app's own pages open in the app. Google sign-in uses a Firebase popup
(`signInWithPopup` in skillet-shared), so the Firebase handler and
`accounts.google.com` open in an app window as well. On the dev box the popup
reached Google's account page; a sign-in all the way through has not been tried,
and Google refuses some embedded browsers after the email step. Every other link
opens in the system browser.

The app's origin gets the permissions it asks for (camera, microphone, MIDI,
clipboard). Any other origin gets none.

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
`--mirror` and `--no-mirror` force it. The status reads as disabled on every
platform until the GPU process has reported, so the shell waits for the complete
GPU info before it opens the window; it read too early before, and the mirror
came on on macOS as well. On the dev box the status can also read as enabled for
a moment and then fall back to software once the window exists, so the shell
follows each change Chromium reports. The mirror comes on at once and goes off
only after GPU compositing has held for a second.

Measured on 2026-12-20, stock board on colour bars:

- 48 fps at the 47.89 Hz panel, the same rate as without the mirror
- 1.5 ms of main thread per drawn frame at 915x708 (p99 3 ms)
- 5 ms from render to the draw (median)
- five reloads in one window each held 72 animation frames per 1.5 s with the
  picture lit, so the fault in ADR 0004 did not appear

A live take still records: the preload wraps `setFrameSink`, and while a take
holds the sink each frame goes to the take and to the mirror. A 3 s take with
`r` saved a lit 1074x836 H.264 mp4 through the download, and the window held 48
fps during it.

## Packaging

```
cd scripts/desktop
npm run pack        # out/videoskillet-0.0.0.AppImage
npm run pack:dir    # out/linux-unpacked/videoskillet, quicker to iterate on
```

The package holds the shell and the icon, with no copy of the site. The AppImage
is 124 MB, almost all of it Electron, and opens in 2.2 s. Maximum compression
made it 99 MB but took minutes to open, so the build keeps the default. It ran
on the dev box with Chromium's sandbox on, at 48 fps with the mirror. The
unpacked build stops at Chromium's SUID sandbox check unless `chrome-sandbox` is
owned by root with mode 4755; `--no-sandbox` runs it for a local check.
`package.json` › `build` also names the macOS and Windows targets, which have
not been built.

## Not tried yet

- Windows, where Chromium should composite WebGPU on the GPU as it does on macOS
- a macOS or Windows build, an icon set beyond the 512 px PNG, and signing
- a sign-in all the way through Google's pages
- auto-update for the shell (electron-updater with a GitHub release feed)
- Syphon and Spout
- audio over NDI
