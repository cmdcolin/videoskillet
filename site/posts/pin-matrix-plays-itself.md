---
title: The pin matrix plays itself, and Claude can play it too
date: 2026-12-20
draft: true
summary:
  We taught the lab's pin matrix to watch the picture and play the board on its
  own, knocking the set on every cut. An AI agent can write its own version in a
  few lines.
image: /blog/pin-auto-paris-night-portrait-poster.webp
imageAlt:
  A woman by the Seine at night on an old TV, her picture bent and smeared
  sideways by a punch to the horizontal hold.
look: '#story=pinmatrix&auto=1&vurl=https://myloveydove.com/videoskillet/sources/paris-night-portrait.webm'
---

We taught the [pin matrix](/lab/#story=pinmatrix&auto=1) to play itself! Press
**Play by itself** and we watch your clip for you: on every cut we knock the set
and patch a new routing, and between cuts we ride the camera with however much
the picture moves.
[Try it on the carousel](/lab/#story=pinmatrix&auto=1&vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm),
or drop in your own video.

<figure>
<a href="/lab/#story=pinmatrix&auto=1&vurl=https://myloveydove.com/videoskillet/sources/paris-night-portrait.webm"><video autoplay muted loop playsinline aria-label="A woman by the Seine at night on an old TV. On each cut the picture bursts into snow, bends sideways or tears into bands, then drifts back with ghost trails behind her as she spins." poster="/blog/pin-auto-paris-night-portrait-poster.webp" src="https://myloveydove.com/videoskillet/blog/pin-auto-paris-night-portrait.mp4"></video></a>
<figcaption>Every cut gets a hit: a channel change, a punch to the horizontal hold, a knocked set or a degauss</figcaption>
</figure>

For the hits we knock the same circuits as the app's one-shot presets: a
[degaussing coil](https://en.wikipedia.org/wiki/Degaussing#Monitors) that stains
the glass, a channel change that bursts into snow and rolls back into lock, and
a thump that bends the picture. It looks gloriously broken on footage that was
dull a second ago!

<div class="postPair">
<figure>
<a href="/lab/#story=pinmatrix&auto=1&vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm"><video autoplay muted loop playsinline aria-label="A woman on a night carousel, the picture bending, snowing and tearing on each change of shot, with warm ghosts of the carousel poles drifting across her." poster="/blog/pin-auto-paris-carousel-poster.webp" src="https://myloveydove.com/videoskillet/blog/pin-auto-paris-carousel.mp4"></video></a>
<figcaption>A night carousel</figcaption>
</figure>
<figure>
<a href="/lab/#story=pinmatrix&auto=1&vurl=https://myloveydove.com/videoskillet/sources/jellyfish-genoa.webm"><video autoplay muted loop playsinline aria-label="Jellyfish drifting in deep blue water, trailing soft copies of themselves, with an occasional burst of snow or a bend across the screen." poster="/blog/pin-auto-jellyfish-genoa-poster.webp" src="https://myloveydove.com/videoskillet/blog/pin-auto-jellyfish-genoa.mp4"></video></a>
<figcaption>Jellyfish: fewer cuts, so it changes patch on its own every few seconds</figcaption>
</figure>
</div>

## Let Claude play it

We gave the lab a page API, so an AI agent can watch the same picture and play
the board in your tab. Ask Claude Code to VJ your clip, and it can read
`vfLab.watch()` for the cuts and the motion, knock the set with `vfLab.hit()`
and patch the board with `vfLab.pins`. A script as small as this one does it:

```js
let seen = vfLab.watch().sinceCut
let last = 0
setInterval(() => {
  const w = vfLab.watch()
  if (w.sinceCut < seen && Date.now() - last > 2500) {
    vfLab.hit(['punch', 'channel', 'degauss'][Math.floor(Math.random() * 3)])
    last = Date.now()
  }
  seen = w.sinceCut
  vfLab.pins.depth(0.5 + w.motion * 0.5)
}, 150)
```

<!-- TODO: the agentreel take of Claude writing its own VJ script goes here:
     node scripts/agentreel.mjs --task=scripts/agenttasks/lab-vj.txt --until=quiet
       --base='http://localhost:5199/lab/#story=pinmatrix&vurl=https://myloveydove.com/videoskillet/sources/paris-carousel.webm' -->

The [AI guide](/guide/ai/) lists the whole lab API, and `vfLab.help()` in your
browser's console prints it.

_Footage:
[Gloria Sol in Paris by night](https://commons.wikimedia.org/wiki/File:Gloria_Sol_in_Paris_by_night.webm)
by Fred's Angels (CC BY 3.0) and
[Jellyfish at the Aquarium of Genoa](https://commons.wikimedia.org/wiki/File:Jellyfish_at_the_Aquarium_of_Genoa.ogv)
by Superchilum (CC BY-SA 4.0)._
