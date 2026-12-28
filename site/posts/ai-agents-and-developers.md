---
title: 'videoskillet for AI agents and developers'
date: 2026-12-09
summary:
  We made videoskillet drivable by AI agents, so you can ask Claude Code for a
  preset. We also publish the engine on npm, so you can put our simulated TV on
  your own page.
image: /blog/agent-ai-card.webp
imageAlt:
  The words "videoskillet + AI" in white type on black, fringed in violet and
  crossed by tape dropouts.
---

We made videoskillet drivable by AI agents, so you can ask Claude Code for a
preset in plain words. We also publish the engine on npm, so you can
[put our simulated TV on your own page](#put-the-tv-on-your-own-page).

## Ask an AI agent for a preset

Tell Claude Code or Claude in Chrome what you want, and it turns the knobs,
checks its work and hands you a link to the preset. In this video Claude Sonnet
rebuilds the Purplady preset from a plain photo, one stage at a time.

<div class="video-frame" style="--video-aspect: 1564 / 552">
<video
  aria-label="Recording of Claude Code in a terminal building a look in videoskillet one stage at a time, with the purple, tape-warped portrait on the left."
  controls muted loop playsinline preload="none"
  poster="/blog/agent-build-poster.webp"
  src="https://myloveydove.com/videoskillet/agent-build.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>

[Open the Purplady preset in the app](/app/#set=capLumaMHz:4.2,demodMHz:3.43,chromaGain:13.62,vir:0.86,lumaMHz:6,noiseIre:9.2,colorUnderMix:0.38,underJitterDeg:1.5,headSwitchNoise:0.15,headSwitchShiftUs:0.3,diffGain:1,diffPhaseDeg:49,tbJitterNs:300,tbWowNs:110,dubGens:3,cfbMix:1,cfbGain:-1.08,cfbDelayUs:2.233,cfbLines:59,cfbKey:0.98,cfbKeyLevel:48,cfbServoUs:0.07,cfbRing:0.89,cfbGenlock:1&mod=&iurlb=https:%2F%2Fthumb.wikimedia.org%2Fwikipedia%2Fcommons%2Fthumb%2Fa%2Fa5%2FMinho_for_Marie_Claire_Magazine_August_Issue_2021_02.png%2F1280px-Minho_for_Marie_Claire_Magazine_August_Issue_2021_02.png%3Futm_source%3Dcommons.wikimedia.org%26utm_campaign%3Dimageinfo%26utm_content%3Dthumbnail&iurl=https:%2F%2Fupload.wikimedia.org%2Fwikipedia%2Fcommons%2Ff%2Ff1%2FJill_St._John_-_Tony_Rome%252C_1967.jpg%3Futm_source%3Dcommons.wikimedia.org%26utm_campaign%3Dimageinfo%26utm_content%3Dthumbnail_unscaled)

You can ask for something new the same way, for example:

> Make this look like a tape that has been rented a hundred times, with smeared
> colour and a tear along the bottom. Take a screenshot after each change, and
> give me a link when it's done.

To try it, run `claude --chrome` with the app open in Chrome, or open the Claude
in Chrome side panel in the app's tab. Press **agent** in the sidebar to copy a
starting prompt that tells the agent how to run the app, paste it in and add
your request to the end.

If you are building your own agent, the [AI guide](/guide/ai/) covers the
JavaScript API it uses to run the app, and [llms.txt](/llms.txt) lists every
control it can set.

## Put the TV on your own page

[The lab](/lab/) is a set of small experiments, each playing one kind of glitch,
such as pulled tape or a cable scrambler. We built every one on the engine's npm
package, and each has a Code button that gives you its page to copy.

To use the package in a project of your own, install it with
`npm install videoskillet`, or `deno add jsr:@videoskillet/videoskillet` in
Deno.

You can also try it with nothing installed. This page shows a picture on our TV,
and moving the mouse across it pulls the tape:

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

[Build on the engine](/guide/engine/) covers the rest of the API, including how
to recover when the browser loses the GPU.
