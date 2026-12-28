---
title: 'Videoskillet for developers'
date: 2026-12-09
summary:
  We publish the videoskillet engine on npm, so you can put our simulated TV on
  your own page in a few lines of code.
image: /blog/code-sample.webp
imageAlt:
  A few lines of JavaScript on a dark blue screen. They import Engine from
  videoskillet, create it on a canvas and give it a webcam.
---

We publish the videoskillet engine on npm, so you can put our simulated TV on
your own page. This one is running on the code below. Start it, then move the
mouse across the picture to pull its tape.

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

## Use your webcam

Give the engine a video in place of the picture:

```js
const video = document.createElement('video')
video.muted = true
video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true })
await video.play()
tv.setVideoSource(video)
```

## Try other glitches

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
