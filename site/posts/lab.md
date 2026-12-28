---
title: 'Videoskillet for developers and AI agents'
date: 2026-12-09
summary:
  We publish the videoskillet engine on npm, so you can put our simulated TV on
  your own page, and we made the app drivable by AI agents, so you can ask
  Claude Code for a look.
image: /blog/code-sample.webp
imageAlt:
  A few lines of JavaScript on a dark blue screen. They import Engine from
  videoskillet, create it on a canvas and give it a webcam.
---

We publish the videoskillet engine on npm, so you can put our simulated TV on
your own page. We also made the app drivable by AI agents, so you can
[ask Claude Code for a look](#ask-an-ai-agent-for-a-look) in plain words.

## Put the TV on your own page

This one is running on the code below. Start it, then move the mouse across the
picture to pull its tape.

<figure>
<iframe
  title="Live demo: move the mouse to the right and the code on the screen splits into strips that slide sideways"
  style="display:block;width:100%;aspect-ratio:4/3;border:0;border-radius:4px;background:#14162a"
  srcdoc="<style>body{margin:0}a{display:grid;box-sizing:border-box;height:100vh;padding-bottom:4vh;place-items:end center;text-decoration:none;background:url(/blog/code-sample.webp) center/100% 100%}span{padding:.6em 1.2em;border-radius:2em;background:#fff;color:#0e0e11;font:600 1.1rem system-ui,sans-serif}a:hover span,a:focus-visible span{background:#ffd866}</style><a href='/blog/pull-the-code.html'><span>Start the demo</span></a>"></iframe>
<figcaption><a href="/blog/pull-the-code.html">Open the demo in its own tab</a></figcaption>
</figure>

```html
<canvas width="960" height="720"></canvas>
<script type="module">
  import { Engine } from 'https://esm.sh/videoskillet@2'

  const canvas = document.querySelector('canvas')
  const tv = await Engine.create(canvas)

  const picture = await fetch('your-picture.jpg')
  tv.setImageSource(await createImageBitmap(await picture.blob()))
  tv.applyControls({ looseOn: 1, loosePull: 14 })

  canvas.onpointermove = event => {
    const across = event.offsetX / canvas.clientWidth
    tv.applyControls({ looseUnevenUs: 34 * across })
  }
</script>
```

Save it as a web page next to a picture of your own, and open it from a local
web server in a browser with WebGPU.

### Use your webcam

Give the engine a video in place of the picture:

```js
const video = document.createElement('video')
video.muted = true
video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true })
await video.play()
tv.setVideoSource(video)
```

### Try other glitches

`applyControls` sets any control in the app, and [this list](/llms-full.txt) has
each one with its range. This one is a worn rental tape:

```js
tv.applyControls({ colorUnderMix: 1, noiseIre: 3, dropoutRate: 8 })
```

Every experiment in [the lab](/lab/) is built on this package and has a Code
button that gives you its page to copy.

To install it, run `npm install videoskillet`, or
`deno add jsr:@videoskillet/videoskillet` in Deno.
[Build on the engine](/guide/engine/) covers the rest of the API, including how
to recover when the browser loses the GPU.

## Ask an AI agent for a look

Tell Claude Code or Claude in Chrome what you want, and it turns the knobs,
checks its work and hands you a link to the look. In this video Claude Sonnet
rebuilds the Purplady demo from scratch.

<div class="video-frame" style="--video-aspect: 1564 / 552">
<video
  aria-label="Recording of Claude Code in a terminal building a look in videoskillet one stage at a time, with the purple, tape-warped portrait on the left."
  controls muted loop playsinline preload="none"
  poster="/blog/agent-build-poster.webp"
  src="https://myloveydove.com/videoskillet/agent-build.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>

[Open the Purplady look in the app](/app/#set=capLumaMHz:4.2,demodMHz:3.43,chromaGain:13.62,vir:0.86,lumaMHz:6,noiseIre:9.2,colorUnderMix:0.38,underJitterDeg:1.5,headSwitchNoise:0.15,headSwitchShiftUs:0.3,diffGain:1,diffPhaseDeg:49,tbJitterNs:300,tbWowNs:110,dubGens:3,cfbMix:1,cfbGain:-1.08,cfbDelayUs:2.233,cfbLines:59,cfbKey:0.98,cfbKeyLevel:48,cfbServoUs:0.07,cfbRing:0.89,cfbGenlock:1&mod=&iurlb=https:%2F%2Fthumb.wikimedia.org%2Fwikipedia%2Fcommons%2Fthumb%2Fa%2Fa5%2FMinho_for_Marie_Claire_Magazine_August_Issue_2021_02.png%2F1280px-Minho_for_Marie_Claire_Magazine_August_Issue_2021_02.png%3Futm_source%3Dcommons.wikimedia.org%26utm_campaign%3Dimageinfo%26utm_content%3Dthumbnail&iurl=https:%2F%2Fupload.wikimedia.org%2Fwikipedia%2Fcommons%2Ff%2Ff1%2FJill_St._John_-_Tony_Rome%252C_1967.jpg%3Futm_source%3Dcommons.wikimedia.org%26utm_campaign%3Dimageinfo%26utm_content%3Dthumbnail_unscaled)

To try it, run `claude --chrome` with the app open in Chrome, or open the Claude
in Chrome side panel in the app's tab. Press **agent** in the sidebar to copy a
starting prompt for the look on screen.

If you are building your own agent, the [AI guide](/guide/ai/) covers the page
API, and [llms.txt](/llms.txt) lists every control an agent can set.
