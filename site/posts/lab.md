---
title: 'Videoskillet for developers'
date: 2026-12-09
summary:
  We publish the videoskillet engine as a package, so you can put your webcam
  through our simulated TV in a few lines of code.
image: /blog/lab-flask.webp
imageAlt:
  An old black television showing a glass Erlenmeyer flask on a rock, with
  magenta and red colour trails smearing off to the right of the liquid and
  yellow-green leaves behind it.
---

We publish our engine on npm as `videoskillet`! Here is your webcam on a TV with
smeary colour trails:

```html
<canvas width="960" height="720"></canvas>
<script type="module">
  import { Engine } from 'https://esm.sh/videoskillet@2'

  const video = document.createElement('video')
  video.muted = true
  video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true })
  await video.play()

  const engine = await Engine.create(document.querySelector('canvas'))
  engine.setVideoSource(video)
  engine.applyControls({
    chromaGain: 1.4,
    colorUnderMix: 1,
    ycDelayNs: 490,
    fbMix: 0.75,
    fbZoom: 1.008,
    fbGain: 1.05,
    fbFocus: 0,
  })
</script>
```

Run `npm install videoskillet` to use it with your own bundler, or import it
from esm.sh as above. Deno users can add the same engine from JSR with
`deno add jsr:@videoskillet/videoskillet`.

See what else it can do in [the lab](/lab/), where every experiment has a Code
button, or read [Build on the engine](/guide/engine/).

Flask photo by
[Voicu Dragoș](https://commons.wikimedia.org/wiki/File:Chemistry_General.jpg),
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), shown through
our effects.
