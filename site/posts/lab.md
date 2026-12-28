---
title: 'Videoskillet for developers'
date: 2026-12-09
summary:
  We publish the videoskillet engine on npm, so you can put our simulated TV on
  your own page in a few lines of code.
image: /blog/npm-burst.webp
imageAlt:
  The words "npm install videoskillet" in white on dark blue, with thick ridged
  copies of the letters in orange and gold spreading out behind them.
---

We publish the videoskillet engine on npm, so you can put our simulated TV on
your own page. This one is running on the code below. Start it, then click the
picture.

<figure>
<iframe
  title="Live demo: click the picture and coloured copies of the letters spread out from it"
  style="display:block;width:100%;aspect-ratio:4/3;border:0;border-radius:4px;background:#020c26"
  srcdoc="<style>body{margin:0}a{display:grid;box-sizing:border-box;height:100vh;padding-bottom:5vh;place-items:end center;text-decoration:none;background:url(/blog/npm-burst.webp) center/100% 100%}span{padding:.7em 1.2em;border-radius:2em;background:#fff;color:#0e0e11;font:600 1.1rem system-ui,sans-serif}a:hover span,a:focus-visible span{background:#ffd23f}</style><a href='/blog/burst.html'><span>Start the demo</span></a>"></iframe>
<figcaption><a href="/blog/burst.html">Open the demo in its own tab</a></figcaption>
</figure>

```html
<canvas width="960" height="720"></canvas>
<script type="module">
  import { Engine } from 'https://esm.sh/videoskillet@2'

  const canvas = document.querySelector('canvas')
  const engine = await Engine.create(canvas)

  const picture = await fetch('your-picture.jpg')
  engine.setImageSource(await createImageBitmap(await picture.blob()))
  engine.applyControls({ chromaGain: 1.5, noiseIre: 1.5, burstHueHz: 0.7 })

  // Let a hit open the colour burst.
  engine.setModSlots([
    {
      id: 1,
      target: 'burstLoop',
      source: 'hit',
      rateHz: 1,
      depth: 1,
      min: 0,
      max: 1,
    },
  ])
  canvas.onpointerdown = () => engine.audioState.strikeByHand()
</script>
```

Save it as a web page next to a picture of your own, and open it from a local
web server in a browser with WebGPU.

## Use your webcam

Give the engine a video in place of the picture:

```js
const video = document.createElement('video')
video.muted = true
video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true })
await video.play()
engine.setVideoSource(video)
```

## Try other glitches

`applyControls` sets any control in the app, and [this list](/llms-full.txt) has
each one with its range. Add these for a [pulled tape](/blog/tape-glitches/):

```js
engine.applyControls({ looseOn: 1, loosePull: 14, looseUnevenUs: 34 })
```

Every experiment in [the lab](/lab/) is built on this package and has a Code
button that gives you its page to copy.

To install it, run `npm install videoskillet`, or
`deno add jsr:@videoskillet/videoskillet` in Deno.
[Build on the engine](/guide/engine/) covers the rest of the API, including how
to recover when the browser loses the GPU.
